import type { Message, Role } from '@/types';

export interface ChatOptions {
  model?: string;
  temperature?: number;
  systemPrompt?: string;
  onChunk: (content: string) => void;
  onEnd: () => void;
  onError: (message: string) => void;
  signal?: AbortSignal;
  maxRetries?: number;
}

const DEFAULT_MODEL = 'nvidia/nemotron-3-ultra-550b-a55b';
const DEFAULT_MAX_RETRIES = 3;

function apiBase(): string {
  const env = (import.meta as { env?: { VITE_API_URL?: string } }).env;
  const base = env?.VITE_API_URL;
  if (typeof base === 'string' && base.length > 0) {
    return base.replace(/\/+$/, '');
  }
  return '';
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function streamChat(
  messages: Message[],
  opts: ChatOptions,
): Promise<void> {
  const {
    model = DEFAULT_MODEL,
    temperature = 0.7,
    systemPrompt = '',
    onChunk,
    onEnd,
    onError,
    signal,
    maxRetries = DEFAULT_MAX_RETRIES,
  } = opts;

  const url = `${apiBase()}/api/chat`;

  const payload = {
    model,
    temperature,
    stream: true,
    messages: [
      ...(systemPrompt ? [{ role: 'system' as Role, content: systemPrompt }] : []),
      ...messages.map((m) => ({ role: m.role, content: m.content })),
    ],
  };

  let localController: AbortController | undefined;
  const ctrlSignal = signal ?? (localController = new AbortController()).signal;

  let lastError: unknown = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: ctrlSignal,
      });

      if (!res.ok) {
        let msg = `Request failed (${res.status})`;
        try {
          const json = await res.json();
          msg = json?.error?.message ?? json?.error ?? res.statusText;
        } catch {
          msg = res.statusText;
        }
        if (res.status === 401) {
          onError('Invalid API key. Configure the API key on the server and retry.');
          return;
        } else if (res.status === 429) {
          if (attempt < maxRetries) {
            await sleep(Math.min(1000 * 2 ** attempt, 30000));
            continue;
          }
          onError('Rate limit exceeded. Please try again later.');
          return;
        } else if (res.status >= 500 && attempt < maxRetries) {
          await sleep(Math.min(1000 * 2 ** attempt, 30000));
          continue;
        } else {
          onError(msg);
          return;
        }
      }

      if (!res.body) {
        onError('No response body received.');
        return;
      }

      const stream = res.body.pipeThrough(new TextDecoderStream());
      const reader = stream.getReader();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += value;
        let idx;
        while ((idx = buffer.indexOf('\n\n')) !== -1) {
          const block = buffer.slice(0, idx);
          buffer = buffer.slice(idx + 2);
          parseSseBlock(block, onChunk);
        }
      }

      if (buffer.trim()) {
        parseSseBlock(buffer, onChunk);
      }

      onEnd();
      return;
    } catch (err: any) {
      lastError = err;
      if (err?.name === 'AbortError') {
        return;
      }
      if (attempt < maxRetries) {
        await sleep(Math.min(1000 * 2 ** attempt, 30000));
        continue;
      }
      onError(err?.message ?? 'Network error. Check your connection and retry.');
      return;
    }
  }

  onError(lastError instanceof Error ? lastError.message : 'Request failed after retries.');
}

function parseSseBlock(block: string, onChunk: (content: string) => void): void {
  let data = '';
  for (const line of block.split('\n')) {
    if (line.startsWith('data: ')) {
      data += line.slice(6);
    }
  }
  if (!data || data === '[DONE]') return;
  try {
    const obj = JSON.parse(data);
    const delta = obj?.choices?.[0]?.delta?.content;
    if (typeof delta === 'string' && delta.length > 0) {
      onChunk(delta);
    }
  } catch {
    // Ignore non-JSON SSE data lines.
  }
}

export function createAbortController(): AbortController {
  return new AbortController();
}
