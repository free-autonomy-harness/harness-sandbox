import { DEFAULT_MODEL } from '@/constants';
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

const DEFAULT_MAX_RETRIES = 3;
const MAX_RETRY_DELAY = 30_000;
const STREAM_TIMEOUT_MS = 30_000;

function apiBase(): string {
  const base = import.meta.env.VITE_API_URL;
  return typeof base === 'string' && base.length > 0 ? base.replace(/\/+$/, '') : '';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function abortError(): DOMException {
  return new DOMException('The request was aborted.', 'AbortError');
}

function isAbort(error: unknown, signal?: AbortSignal): boolean {
  return signal?.aborted === true || (isRecord(error) && error.name === 'AbortError');
}

function waitForRetry(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return Promise.reject(abortError());

  return new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      reject(abortError());
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function combineSignals(...signals: (AbortSignal | undefined)[]): AbortController {
  const controller = new AbortController();
  const abort = () => controller.abort();
  for (const signal of signals) {
    if (signal?.aborted) {
      controller.abort();
      break;
    }
    signal?.addEventListener('abort', abort, { once: true });
  }
  return controller;
}

function responseError(payload: unknown, fallback: string): string {
  if (typeof payload === 'string' && payload.trim()) return payload;
  if (!isRecord(payload)) return fallback;
  if (typeof payload.error === 'string' && payload.error.trim()) return payload.error;
  if (isRecord(payload.error) && typeof payload.error.message === 'string') {
    return payload.error.message;
  }
  if (typeof payload.message === 'string') return payload.message;
  return fallback;
}

async function readHttpError(response: Response): Promise<string> {
  const fallback = response.statusText || `Request failed (${response.status})`;
  try {
    const payload: unknown = await response.json();
    return responseError(payload, fallback);
  } catch {
    return fallback;
  }
}

interface SseEvent {
  token?: string;
  error?: string;
  done: boolean;
}

function parseSseBlock(block: string): SseEvent {
  const dataLines: string[] = [];
  for (const line of block.split(/\r?\n/)) {
    if (line.startsWith('data:')) dataLines.push(line.slice(5).trimStart());
  }
  const data = dataLines.join('\n');
  if (!data) return { done: false };
  if (data === '[DONE]') return { done: true };

  try {
    const value: unknown = JSON.parse(data);
    if (!isRecord(value)) return { done: false };
    if (typeof value.token === 'string') return { token: value.token, done: false };
    const serverError = responseError(value, '');
    if (serverError) return { error: serverError, done: false };

    const choices = value.choices;
    if (Array.isArray(choices) && isRecord(choices[0])) {
      const delta = choices[0].delta;
      if (isRecord(delta) && typeof delta.content === 'string') {
        return { token: delta.content, done: false };
      }
    }
  } catch {
    // Comments, keep-alives and non-JSON data are valid SSE and can be ignored.
  }
  return { done: false };
}

function retryDelay(attempt: number): number {
  return Math.min(1000 * 2 ** attempt, MAX_RETRY_DELAY);
}

export async function streamChat(messages: Message[], opts: ChatOptions): Promise<void> {
  const {
    model = DEFAULT_MODEL,
    temperature = 0.7,
    systemPrompt = '',
    onChunk,
    onEnd,
    onError,
    signal,
  } = opts;
  const maxRetries = Math.max(0, opts.maxRetries ?? DEFAULT_MAX_RETRIES);
  const payload = {
    model,
    temperature,
    stream: true,
    messages: [
      ...(systemPrompt.trim()
        ? [{ role: 'system' as Role, content: systemPrompt.trim() }]
        : []),
      ...messages.map((message) => ({ role: message.role, content: message.content })),
    ],
  };

  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    let responseStarted = false;
    let timedOut = false;
    let timeoutId!: ReturnType<typeof setTimeout>;
    try {
      if (signal?.aborted) return;
      const timeoutController = new AbortController();
      timeoutId = setTimeout(() => {
        timedOut = true;
        timeoutController.abort();
      }, STREAM_TIMEOUT_MS);
      const effectiveSignal = combineSignals(signal, timeoutController.signal);
      const response = await fetch(`${apiBase()}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
        body: JSON.stringify(payload),
        signal: effectiveSignal.signal,
      });
      clearTimeout(timeoutId);

      if (!response.ok) {
        const message = await readHttpError(response);
        const retryable = response.status === 408 || response.status === 429
          || (response.status >= 500 && response.status !== 503);
        if (retryable && attempt < maxRetries) {
          await waitForRetry(retryDelay(attempt), signal);
          continue;
        }
        if (response.status === 401 || response.status === 503) {
          onError('The AI service is not configured. Configure the server API key and retry.');
        } else if (response.status === 429) {
          onError('Rate limit exceeded. Please try again later.');
        } else {
          onError(message);
        }
        return;
      }

      responseStarted = true;
      if (!response.body) {
        onError('The server returned an empty stream.');
        return;
      }
      const contentType = response.headers.get('content-type') ?? '';
      if (!contentType.toLowerCase().includes('text/event-stream')) {
        onError('The server did not return an event stream.');
        return;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let streamFailed = false;

      const consumeBlock = (block: string): boolean => {
        const event = parseSseBlock(block);
        if (event.token) onChunk(event.token);
        if (event.error) {
          streamFailed = true;
          onError(event.error);
        }
        return event.done || streamFailed;
      };

      try {
        while (!streamFailed) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let separator = /\r?\n\r?\n/.exec(buffer);
          while (separator) {
            const block = buffer.slice(0, separator.index);
            buffer = buffer.slice(separator.index + separator[0].length);
            if (consumeBlock(block)) {
              await reader.cancel().catch(() => undefined);
              if (!streamFailed) onEnd();
              return;
            }
            separator = /\r?\n\r?\n/.exec(buffer);
          }
        }
        buffer += decoder.decode();
        if (!streamFailed && buffer.trim()) consumeBlock(buffer);
      } finally {
        reader.releaseLock();
      }

      if (!streamFailed) onEnd();
      return;
    } catch (error: unknown) {
      clearTimeout(timeoutId);
      if (timedOut) {
        onError('The request timed out. Please try again.');
        return;
      }
      if (isAbort(error, signal)) return;
      if (!responseStarted && attempt < maxRetries) {
        try {
          await waitForRetry(retryDelay(attempt), signal);
          continue;
        } catch (retryError: unknown) {
          if (isAbort(retryError, signal)) return;
        }
      }
      const message = error instanceof Error && error.message
        ? error.message
        : 'Network error. Check your connection and retry.';
      onError(message);
      return;
    }
  }
}

export function createAbortController(): AbortController {
  return new AbortController();
}
