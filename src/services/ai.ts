import type { Message, Role } from '@/types';

export interface ChatOptions {
  model?: string;
  temperature?: number;
  systemPrompt?: string;
  onChunk: (content: string) => void;
  onEnd: () => void;
  onError: (message: string) => void;
  signal?: AbortSignal;
}

const DEFAULT_MODEL = 'nvidia/nemotron-3.5-super-vl-120b-a12b';

function apiBase(): string {
  const env = (import.meta as { env?: { VITE_API_URL?: string } }).env;
  const base = env?.VITE_API_URL;
  if (typeof base === 'string' && base.length > 0) {
    return base.replace(/\/+$/, '');
  }
  return '';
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
      } else if (res.status === 429) {
        onError('Rate limit exceeded. Please try again later.');
      } else {
        onError(msg);
      }
      return;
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
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      // Stream aborted by the user (Stop). Preserve partial output; not an error.
      return;
    }
    onError(err?.message ?? 'Network error. Check your connection and retry.');
  } finally {
    localController = undefined;
  }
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
