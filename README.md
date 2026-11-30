# AI Chat — sandbox

Web-based AI chat interface with real-time token-by-token streaming, built on the NVIDIA model
family (`nvidia/nemotron-3.5-super-vl-120b-a12b`). Minimalist dark/light workspace UI, responsive
sidebar/drawer, Markdown + syntax-highlighted code blocks, multi-chat with `localStorage` persistence,
and abort/retry control.

## Stack

- React 18 + TypeScript (strict), Vite
- Tailwind CSS, lucide-react
- react-markdown + remark-gfm + rehype-highlight
- Native `fetch` + `ReadableStream` (SSE) with `AbortController`

## Architecture (decoupled)

- `src/services/ai.ts` — AI streaming client (AbortController, SSE parsing)
- `src/store/chatStore.ts` — Context + reducer state + `localStorage` persistence (schema versioned)
- `src/services/markdown.ts` — Markdown rendering engine
- `src/components/` — presentational UI
- `src/hooks/` — auto-scroll, keyboard shortcuts, media queries

No auth, billing, database, or heavy UI frameworks.

## Security

API keys are **never** in the repo or client bundle. The key lives server-side in your API proxy
(route handler). The client calls your proxy (default same-origin `/api/chat`, overridable via
`VITE_API_URL`) which forwards to the NVIDIA-compatible chat endpoint with `NVIDIA_API_KEY`.

## Setup

```bash
npm install
npm run dev     # http://localhost:5173
npm run build   # static output -> dist/
npm run typecheck
```

### Environment

Copy `.env.example` to `.env` (local only, never commit):

```
VITE_API_URL=                      # your API proxy base (default: same-origin /api/chat)
VITE_DEFAULT_MODEL=nvidia/nemotron-3.5-super-vl-120b-a12b
```

Server-side (your proxy), set `NVIDIA_API_KEY` — never `VITE_*_API_KEY`, never in client code.

## Persistence

Chats and preferences are saved to `localStorage` under `nim_chat_v1` with schema versioning and
quota-error handling, so history survives reloads.
