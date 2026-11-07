# DevStation — AI Product Engineering Workbench

DevStation is a guided product-engineering workspace for turning an early idea into a structured, reviewable software plan and a runnable product workflow.

It is designed to help a builder think through the product before jumping into code.

## Product workflow

The interface organizes work into a staged engineering pipeline, including:

1. Problem understanding and product blueprint
2. Product analysis and constraints
3. Architecture and technical decisions
4. Technology selection
5. User experience and interface planning
6. Code planning and implementation
7. Integration planning
8. Debugging and quality review
9. Security and testing
10. Deployment and presentation preparation

Generated content is a working draft. Review technical decisions, test code, and verify the actual product before presenting or deploying it.

## Local AI mode

DevStation can use a local Ollama instance during local development. The configured model is:

- `qwen2.5-coder:7b`

The local proxy forwards requests from the browser to Ollama and provides a same-origin-friendly development endpoint.

### Requirements

- Node.js compatible with the current Vite toolchain
- npm
- Ollama installed and running
- The `qwen2.5-coder:7b` model downloaded

### Start the workstation

In one terminal:

```bash
ollama pull qwen2.5-coder:7b
ollama serve
```

In a second terminal, from this repository:

```bash
node local-ai-proxy/server.mjs
```

On Windows, you can also start the proxy with:

```text
local-ai-proxy/start-proxy.bat
```

Then install dependencies and start DevStation:

```bash
npm ci
npm run dev
```

The development proxy in `vite.config.js` forwards `/api/ollama` to the local Ollama generate endpoint.

## Build and checks

```bash
npm run check
npm run build
npm run preview
```

The `check` script runs linting and a production build. The GitHub Actions workflow runs these checks before publishing the static site.

## Deployment model and limitations

The GitHub Pages deployment is a static web application. It does not host an Ollama model or provide a public AI backend.

Local AI features require the user to run Ollama and the local proxy on the same workstation. Opening the public Pages URL on another device does not give that device access to your computer's local Ollama service.

Do not expose the local proxy to the public internet or put API keys in frontend source files. The proxy is intended for local workstation use.

## Repository structure

- `src/App.jsx` — main DevStation interface and workflow
- `src/services/ollama.js` — local AI request and response handling
- `local-ai-proxy/server.mjs` — local Ollama proxy
- `public/devstation-showcase/` — static showcase page
- `public/showcase/` — supporting showcase assets/pages
- `vite.config.js` — Vite base path and local development proxy
- `.github/workflows/deploy.yml` — GitHub Pages build and deployment

## Live site

https://1mmfazilprofessional-tech.github.io/professional-web-demo/

## Author

Mohamed Fazil — B.Tech Computer Science Engineering student and aspiring software developer.
