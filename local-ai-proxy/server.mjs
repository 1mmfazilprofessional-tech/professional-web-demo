import http from 'node:http'

const PORT = Number(process.env.PORT || 8787)
const OLLAMA_URL = process.env.OLLAMA_URL || 'http://127.0.0.1:11434/api/generate'
const OLLAMA_TAGS_URL = OLLAMA_URL.replace(/\/api\/generate\/?$/, '/api/tags')

const MAX_BODY_BYTES = 256_000
const REQUEST_TIMEOUT_MS = 660_000
const HEALTH_TIMEOUT_MS = 3_000
const ALLOWED_MODEL = 'llama3.1:8b'

const allowedOrigins = new Set([
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'https://1mmfazilprofessional-tech.github.io',
])

function corsHeaders(origin) {
  if (!origin || !allowedOrigins.has(origin)) return { Vary: 'Origin' }
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Private-Network': 'true',
    'Vary': 'Origin',
  }
}

function sendJson(res, status, body, origin) {
  if (res.destroyed || res.writableEnded) return
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...corsHeaders(origin),
  })
  res.end(JSON.stringify(body))
}

async function checkOllama() {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), HEALTH_TIMEOUT_MS)
  try {
    const response = await fetch(OLLAMA_TAGS_URL, { signal: controller.signal, cache: 'no-store' })
    if (!response.ok) return { ok: false, detail: `Ollama returned HTTP ${response.status}` }
    const data = await response.json()
    const models = Array.isArray(data.models) ? data.models.map(model => model.name) : []
    const installed = models.some(name => name === ALLOWED_MODEL || name.startsWith(ALLOWED_MODEL + ':'))
    return installed
      ? { ok: true, model: ALLOWED_MODEL }
      : { ok: false, detail: `Required model ${ALLOWED_MODEL} is not installed.`, models }
  } catch (error) {
    return { ok: false, detail: error?.name === 'AbortError' ? 'Ollama health check timed out.' : 'Ollama is not reachable.' }
  } finally {
    clearTimeout(timer)
  }
}

const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin

  if (req.method === 'OPTIONS') {
    if (origin && !allowedOrigins.has(origin)) {
      res.writeHead(403, { 'Vary': 'Origin' })
      res.end()
      return
    }
    res.writeHead(204, corsHeaders(origin))
    res.end()
    return
  }

  if (req.method === 'GET' && req.url === '/health') {
    const health = await checkOllama()
    sendJson(res, health.ok ? 200 : 503, {
      ok: health.ok,
      service: 'devstation-local-ai-proxy',
      engine: 'ollama',
      model: health.model || ALLOWED_MODEL,
      detail: health.detail || 'Ollama and the required model are available.',
    }, origin)
    return
  }

  if (req.method !== 'POST' || req.url !== '/api/ollama') {
    sendJson(res, 404, { error: 'Not found' }, origin)
    return
  }

  if (origin && !allowedOrigins.has(origin)) {
    sendJson(res, 403, { error: 'Origin not allowed.' }, origin)
    return
  }

  let raw = ''
  let rejected = false
  req.setEncoding('utf8')

  req.on('data', chunk => {
    if (rejected) return
    raw += chunk
    if (Buffer.byteLength(raw, 'utf8') > MAX_BODY_BYTES) {
      rejected = true
      sendJson(res, 413, { error: 'Request body is too large.' }, origin)
      req.destroy()
    }
  })

  req.on('end', async () => {
    if (rejected || res.destroyed) return

    let payload
    try {
      payload = JSON.parse(raw || '{}')
    } catch {
      sendJson(res, 400, { error: 'Request body must be valid JSON.' }, origin)
      return
    }

    if (payload.model !== ALLOWED_MODEL || typeof payload.prompt !== 'string' || !payload.prompt.trim()) {
      sendJson(res, 400, { error: `A non-empty prompt and model ${ALLOWED_MODEL} are required.` }, origin)
      return
    }
    if (payload.prompt.length > 40_000) {
      sendJson(res, 413, { error: 'Prompt is too long. Shorten it and try again.' }, origin)
      return
    }

    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
    res.on('close', () => {
      if (!res.writableEnded) controller.abort()
    })

    try {
      const response = await fetch(OLLAMA_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: ALLOWED_MODEL,
          prompt: payload.prompt,
          stream: false,
          keep_alive: '30m',
          options: {
            temperature: 0.35,
            num_ctx: 4096,
            num_predict: 2200,
          },
        }),
        signal: controller.signal,
      })

      const responseText = await response.text()
      if (!res.destroyed && !res.writableEnded) {
        res.writeHead(response.status, {
          'Content-Type': response.headers.get('content-type') || 'application/json',
          'Cache-Control': 'no-store',
          ...corsHeaders(origin),
        })
        res.end(responseText)
      }
    } catch (error) {
      if (!res.destroyed && !res.writableEnded) {
        sendJson(res, error?.name === 'AbortError' ? 504 : 502, {
          error: error?.name === 'AbortError'
            ? 'The local AI request timed out or was cancelled.'
            : 'Cannot reach local Ollama.',
          detail: error instanceof Error ? error.message : String(error),
        }, origin)
      }
    } finally {
      clearTimeout(timer)
    }
  })
})

server.listen(PORT, '127.0.0.1', () => {
  console.log(`DevStation Ollama proxy listening on http://127.0.0.1:${PORT}`)
  console.log(`Forwarding requests to ${OLLAMA_URL}`)
  console.log(`Generation timeout: ${Math.round(REQUEST_TIMEOUT_MS / 60_000)} minutes`)
})
