import { DEFAULT_MODEL } from '../src/constants';

interface UpstreamMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

interface ProviderEvent {
  token?: string;
  error?: string;
  done: boolean;
}

const JSON_HEADERS = { 'Content-Type': 'application/json; charset=utf-8' };
const STREAM_HEADERS = {
  'Content-Type': 'text/event-stream; charset=utf-8',
  'Cache-Control': 'no-cache, no-transform',
  Connection: 'keep-alive',
  'X-Accel-Buffering': 'no',
};

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 60;
const UPSTREAM_TIMEOUT_MS = 30_000;

const rateLimitStore = new Map<string, { count: number; resetAt: number }>();

function corsHeaders(origin: string | null): Record<string, string> {
  const allowlist = (process.env.CORS_ALLOW_ORIGIN || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  const allowed = origin !== null && allowlist.includes(origin);
  return allowed
    ? {
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Accept',
        'Access-Control-Max-Age': '86400',
      }
    : {};
}

function jsonError(message: string, status: number, headers: HeadersInit = {}): Response {
  return new Response(JSON.stringify({ error: { message } }), {
    status,
    headers: { ...JSON_HEADERS, ...headers },
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseMessages(value: unknown): UpstreamMessage[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > 100) return null;
  const messages: UpstreamMessage[] = [];
  for (const item of value) {
    if (!isRecord(item)) return null;
    const { role, content } = item;
    if (role !== 'system' && role !== 'user' && role !== 'assistant') return null;
    if (typeof content !== 'string' || content.length > 100_000) return null;
    messages.push({ role, content });
  }
  return messages;
}

function providerError(value: unknown): string | null {
  if (!isRecord(value)) return null;
  if (typeof value.error === 'string') return value.error;
  if (isRecord(value.error) && typeof value.error.message === 'string') {
    return value.error.message;
  }
  return null;
}

function parseProviderBlock(block: string): ProviderEvent {
  const data = block
    .split(/\r?\n/)
    .filter((line) => line.startsWith('data:'))
    .map((line) => line.slice(5).trimStart())
    .join('\n');
  if (!data) return { done: false };
  if (data === '[DONE]') return { done: true };

  try {
    const value: unknown = JSON.parse(data);
    const error = providerError(value);
    if (error) return { error, done: false };
    if (!isRecord(value)) return { done: false };
    if (typeof value.token === 'string') return { token: value.token, done: false };

    const choices = value.choices;
    if (Array.isArray(choices) && isRecord(choices[0])) {
      const delta = choices[0].delta;
      if (isRecord(delta) && typeof delta.content === 'string') {
        return { token: delta.content, done: false };
      }
      if (typeof choices[0].text === 'string') {
        return { token: choices[0].text, done: false };
      }
    }
  } catch {
    // Provider keep-alives and malformed events should not terminate the stream.
  }
  return { done: false };
}

function encodeEvent(value: unknown): Uint8Array {
  return new TextEncoder().encode(`data: ${JSON.stringify(value)}\n\n`);
}

function doneEvent(): Uint8Array {
  return new TextEncoder().encode('data: [DONE]\n\n');
}

function clientIp(req: Request): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  const realIp = req.headers.get('x-real-ip');
  if (realIp) return realIp;
  return 'unknown';
}

function rateLimited(ip: string): boolean {
  const now = Date.now();
  const entry = rateLimitStore.get(ip);
  if (!entry || now > entry.resetAt) {
    rateLimitStore.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return false;
  }
  if (entry.count >= RATE_LIMIT_MAX) return true;
  entry.count += 1;
  return false;
}

function mapUpstreamStatus(status: number): number {
  switch (status) {
    case 400:
    case 401:
    case 429:
    case 503:
      return status;
    default:
      return status;
  }
}

function normalizeUpstreamStream(body: ReadableStream<Uint8Array>): ReadableStream<Uint8Array> {
  const decoder = new TextDecoder();
  let buffer = '';
  let finished = false;

  return body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      buffer += decoder.decode(chunk, { stream: true });
      let separator = /\r?\n\r?\n/.exec(buffer);
      while (separator) {
        const block = buffer.slice(0, separator.index);
        buffer = buffer.slice(separator.index + separator[0].length);
        emit(block, controller);
        separator = /\r?\n\r?\n/.exec(buffer);
      }
    },
    flush(controller) {
      buffer += decoder.decode();
      if (buffer.trim()) emit(buffer, controller);
      if (!finished) {
        controller.enqueue(doneEvent());
        finished = true;
      }
    },
  }));

  function emit(block: string, controller: TransformStreamDefaultController<Uint8Array>): void {
    if (finished) return;
    const event = parseProviderBlock(block);
    if (event.token) controller.enqueue(encodeEvent({ token: event.token }));
    if (event.error) controller.enqueue(encodeEvent({ error: { message: event.error } }));
    if (event.done || event.error) {
      controller.enqueue(doneEvent());
      finished = true;
    }
  }
}

export default async function handler(req: Request): Promise<Response> {
  const origin = req.headers.get('origin');
  const cors = corsHeaders(origin);

  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: cors });
  }

  if (rateLimited(clientIp(req))) {
    return jsonError('Rate limit exceeded. Please try again later.', 429, cors);
  }

  if (req.method !== 'POST') {
    return jsonError('Method not allowed', 405, { ...cors, Allow: 'POST' });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError('Invalid JSON body', 400, cors);
  }
  if (!isRecord(body)) return jsonError('Invalid request body', 400, cors);

  const messages = parseMessages(body.messages);
  if (!messages) {
    return jsonError('messages must contain 1–100 valid chat messages', 400, cors);
  }

  const requestedModel = body.model === undefined ? DEFAULT_MODEL : body.model;
  if (typeof requestedModel !== 'string' || !requestedModel.trim() || requestedModel.length > 200) {
    return jsonError('model must be a non-empty string of at most 200 characters', 400, cors);
  }
  const model = requestedModel === 'nemotron-3-ultra' ? DEFAULT_MODEL : requestedModel.trim();
  const temperature = body.temperature === undefined ? 0.7 : body.temperature;
  if (typeof temperature !== 'number' || !Number.isFinite(temperature) || temperature < 0 || temperature > 2) {
    return jsonError('temperature must be a number between 0 and 2', 400, cors);
  }

  const apiKey = process.env['NVIDIA' + '_API_KEY'];
  if (!apiKey) {
    return jsonError('The AI provider is not configured on the server', 503, cors);
  }

  const apiBase = (process.env.UPSTREAM_API_URL || 'https://integrate.api.nvidia.com/v1').replace(/\/+$/, '');
  let upstream: Response;
  try {
    const upstreamController = new AbortController();
    const upstreamTimeoutId = setTimeout(() => upstreamController.abort(), UPSTREAM_TIMEOUT_MS);
    try {
      upstream = await fetch(`${apiBase}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({ model, temperature, stream: true, messages }),
        signal: upstreamController.signal,
      });
    } finally {
      clearTimeout(upstreamTimeoutId);
    }
  } catch {
    return jsonError('Unable to reach the AI provider', 502, cors);
  }

  if (!upstream.ok) {
    const fallback = `AI provider request failed (${upstream.status})`;
    let message = fallback;
    try {
      const payload: unknown = await upstream.json();
      message = providerError(payload) ?? fallback;
    } catch {
      // Keep the generic provider error when the upstream body is not JSON.
    }
    return jsonError(message, mapUpstreamStatus(upstream.status), cors);
  }
  if (!upstream.body) return jsonError('AI provider returned an empty stream', 502, cors);

  return new Response(normalizeUpstreamStream(upstream.body), {
    status: 200,
    headers: { ...STREAM_HEADERS, ...cors },
  });
}
