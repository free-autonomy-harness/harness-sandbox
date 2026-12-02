import { beforeEach, describe, expect, it, vi } from 'vitest';
import handler from '../../api/chat';
import { DEFAULT_MODEL } from '@/constants';

const keyName = ['NVIDIA', 'API', 'KEY'].join('_');
const validMessages = [{ role: 'user', content: 'Hello' }];

function request(body: unknown): Request {
  return new Request('http://localhost/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

function upstreamStream(parts: string[]): Response {
  const encoder = new TextEncoder();
  return new Response(new ReadableStream<Uint8Array>({
    start(controller) {
      for (const part of parts) controller.enqueue(encoder.encode(part));
      controller.close();
    },
  }), {
    status: 200,
    headers: { 'Content-Type': 'text/event-stream' },
  });
}

async function errorMessage(response: Response): Promise<string> {
  const body: unknown = await response.json();
  if (typeof body === 'object' && body !== null && 'error' in body) {
    const error = body.error;
    if (typeof error === 'object' && error !== null && 'message' in error) {
      return String(error.message);
    }
  }
  throw new Error('Missing error response');
}

describe('serverless chat handler', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubEnv(keyName, 'test-server-key');
  });

  it('rejects non-POST methods', async () => {
    const response = await handler(new Request('http://localhost/api/chat'));
    expect(response.status).toBe(405);
    expect(response.headers.get('allow')).toBe('POST');
  });

  it('rejects malformed JSON and non-object bodies', async () => {
    const malformed = await handler(new Request('http://localhost/api/chat', { method: 'POST', body: '{' }));
    expect(malformed.status).toBe(400);
    expect(await errorMessage(malformed)).toBe('Invalid JSON body');
    const array = await handler(request([]));
    expect(array.status).toBe(400);
    expect(await errorMessage(array)).toBe('Invalid request body');
  });

  it.each([
    undefined,
    [],
    [null],
    [{ role: 'invalid', content: 'Hello' }],
    [{ role: 'user', content: 42 }],
    Array.from({ length: 101 }, () => ({ role: 'user', content: 'Hello' })),
    [{ role: 'user', content: 'x'.repeat(100_001) }],
  ])('validates messages', async (messages) => {
    const response = await handler(request({ messages }));
    expect(response.status).toBe(400);
    expect(await errorMessage(response)).toContain('messages');
  });

  it.each(['', ' ', 'x'.repeat(201), 42])('validates model %s', async (model) => {
    const response = await handler(request({ messages: validMessages, model }));
    expect(response.status).toBe(400);
    expect(await errorMessage(response)).toContain('model');
  });

  it.each([-0.1, 2.1, Number.NaN, '0.7'])('validates temperature %s', async (temperature) => {
    const response = await handler(request({ messages: validMessages, temperature }));
    expect(response.status).toBe(400);
    expect(await errorMessage(response)).toContain('temperature');
  });

  it('returns a configuration error without calling upstream', async () => {
    vi.stubEnv(keyName, '');
    const response = await handler(request({ messages: validMessages }));
    expect(response.status).toBe(503);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('normalizes provider SSE into token events and uses the default model', async () => {
    fetchMock.mockResolvedValue(upstreamStream([
      ': keep-alive\r\n\r\n',
      'data: not-json\n\n',
      'data: {"choices":[{"delta":{"content":"Hello "}}]}\n\n',
      'data: {"choices":[{"delta":{"content":"world"}}]}\n\n',
      'data: [DONE]\n\n',
      'data: {"choices":[{"delta":{"content":"ignored"}}]}\n\n',
    ]));
    const response = await handler(request({ messages: validMessages }));
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/event-stream');
    expect(response.headers.get('cache-control')).toContain('no-transform');
    const text = await response.text();
    expect(text).toContain('data: {"token":"Hello "}');
    expect(text).toContain('data: {"token":"world"}');
    expect(text).not.toContain('ignored');
    expect(text.match(/data: \[DONE\]/g)).toHaveLength(1);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://integrate.api.nvidia.com/v1/chat/completions');
    expect(new Headers(init.headers).get('authorization')).toBe('Bearer test-server-key');
    expect(JSON.parse(String(init.body))).toEqual({
      model: DEFAULT_MODEL,
      temperature: 0.7,
      stream: true,
      messages: validMessages,
    });
  });

  it('supports model aliases, custom base URLs and trailing event buffers', async () => {
    vi.stubEnv('UPSTREAM_API_URL', 'https://provider.example/v1/');
    fetchMock.mockResolvedValue(upstreamStream(['data: {"token":"ok"}']));
    const response = await handler(request({
      messages: validMessages,
      model: 'nemotron-3-ultra',
      temperature: 1.2,
    }));
    expect(await response.text()).toBe('data: {"token":"ok"}\n\ndata: [DONE]\n\n');
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://provider.example/v1/chat/completions');
    expect(JSON.parse(String(init.body)).model).toBe(DEFAULT_MODEL);
  });

  it('supports legacy text choices and custom models', async () => {
    fetchMock.mockResolvedValue(upstreamStream(['data: {"choices":[{"text":"legacy"}]}\n\n']));
    const response = await handler(request({ messages: validMessages, model: 'another-model' }));
    expect(await response.text()).toContain('data: {"token":"legacy"}');
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body)).model).toBe('another-model');
  });

  it('forwards provider stream errors as SSE and closes once', async () => {
    fetchMock.mockResolvedValue(upstreamStream([
      'data: {"error":{"message":"Provider overloaded"}}\n\n',
      'data: {"token":"ignored"}\n\n',
    ]));
    const response = await handler(request({ messages: validMessages }));
    const text = await response.text();
    expect(text).toContain('Provider overloaded');
    expect(text).not.toContain('ignored');
    expect(text.match(/data: \[DONE\]/g)).toHaveLength(1);
  });

  it('returns provider HTTP error messages and fallbacks', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ error: 'Quota exceeded' }), { status: 429 }));
    const detailed = await handler(request({ messages: validMessages }));
    expect(detailed.status).toBe(429);
    expect(await errorMessage(detailed)).toBe('Quota exceeded');

    fetchMock.mockResolvedValueOnce(new Response('not-json', { status: 502 }));
    const fallback = await handler(request({ messages: validMessages }));
    expect(fallback.status).toBe(502);
    expect(await errorMessage(fallback)).toBe('AI provider request failed (502)');
  });

  it('handles network failures and empty upstream bodies', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('offline'));
    const network = await handler(request({ messages: validMessages }));
    expect(network.status).toBe(502);
    expect(await errorMessage(network)).toBe('Unable to reach the AI provider');

    fetchMock.mockResolvedValueOnce(new Response(null, { status: 200 }));
    const empty = await handler(request({ messages: validMessages }));
    expect(empty.status).toBe(502);
    expect(await errorMessage(empty)).toBe('AI provider returned an empty stream');
  });
});
