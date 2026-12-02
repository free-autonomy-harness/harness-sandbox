import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAbortController, streamChat, type ChatOptions } from '@/services/ai';
import type { Message } from '@/types';

const message: Message = {
  id: 'user-1',
  role: 'user',
  content: 'Hello',
  timestamp: 1,
  status: 'done',
};

function callbacks() {
  return { onChunk: vi.fn(), onEnd: vi.fn(), onError: vi.fn() };
}

function sseResponse(parts: string[]): Response {
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const part of parts) controller.enqueue(encoder.encode(part));
      controller.close();
    },
  });
  return new Response(body, { headers: { 'Content-Type': 'text/event-stream; charset=utf-8' } });
}

function tokenEvent(token: string): string {
  return `data: ${JSON.stringify({ token })}\n\n`;
}

function providerEvent(token: string): string {
  return `data: ${JSON.stringify({ choices: [{ delta: { content: token } }] })}\n\n`;
}

describe('streamChat', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('streams normalized tokens and sends model settings', async () => {
    fetchMock.mockResolvedValue(sseResponse([tokenEvent('Hello '), tokenEvent('world'), 'data: [DONE]\n\n']));
    const hooks = callbacks();

    await streamChat([message], { ...hooks, model: 'custom-model', temperature: 0.2, systemPrompt: ' Be concise. ' });

    expect(hooks.onChunk.mock.calls.map(([token]) => token).join('')).toBe('Hello world');
    expect(hooks.onEnd).toHaveBeenCalledTimes(1);
    expect(hooks.onError).not.toHaveBeenCalled();
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/chat');
    expect(init.headers).toMatchObject({ Accept: 'text/event-stream' });
    expect(JSON.parse(String(init.body))).toEqual({
      model: 'custom-model',
      temperature: 0.2,
      stream: true,
      messages: [
        { role: 'system', content: 'Be concise.' },
        { role: 'user', content: 'Hello' },
      ],
    });
  });

  it('handles split UTF-8 frames, CRLF, provider deltas and trailing data', async () => {
    const first = providerEvent('A').replace(/\n/g, '\r\n');
    fetchMock.mockResolvedValue(sseResponse([
      ': keep-alive\r\n\r\n',
      first.slice(0, 12),
      first.slice(12),
      'data: not-json\n\n',
      tokenEvent('B').replace(/\n\n$/, ''),
    ]));
    const hooks = callbacks();

    await streamChat([message], hooks);

    expect(hooks.onChunk.mock.calls.map(([token]) => token).join('')).toBe('AB');
    expect(hooks.onEnd).toHaveBeenCalledOnce();
  });

  it('supports multiline JSON data and ignores empty tokens', async () => {
    fetchMock.mockResolvedValue(sseResponse([
      'data: {"token":\ndata: "ok"}\n\n',
      tokenEvent(''),
    ]));
    const hooks = callbacks();
    await streamChat([message], hooks);
    expect(hooks.onChunk).toHaveBeenCalledOnce();
    expect(hooks.onChunk).toHaveBeenCalledWith('ok');
    expect(hooks.onEnd).toHaveBeenCalledOnce();
  });

  it('uses an optional API base without a trailing slash', async () => {
    vi.stubEnv('VITE_API_URL', 'https://chat.example/');
    fetchMock.mockResolvedValue(sseResponse(['data: [DONE]\n\n']));
    const hooks = callbacks();
    await streamChat([message], hooks);
    expect(fetchMock.mock.calls[0]?.[0]).toBe('https://chat.example/api/chat');
  });

  it('reports an SSE error frame without ending successfully', async () => {
    fetchMock.mockResolvedValue(sseResponse([
      'data: {"error":{"message":"Provider failed"}}\n\n',
    ]));
    const hooks = callbacks();
    await streamChat([message], hooks);
    expect(hooks.onError).toHaveBeenCalledWith('Provider failed');
    expect(hooks.onEnd).not.toHaveBeenCalled();
  });

  it('rejects empty and non-SSE successful responses', async () => {
    const emptyHooks = callbacks();
    fetchMock.mockResolvedValueOnce(new Response(null, {
      status: 200,
      headers: { 'Content-Type': 'text/event-stream' },
    }));
    await streamChat([message], emptyHooks);
    expect(emptyHooks.onError).toHaveBeenCalledWith('The server returned an empty stream.');

    const typeHooks = callbacks();
    fetchMock.mockResolvedValueOnce(new Response('{}', {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }));
    await streamChat([message], typeHooks);
    expect(typeHooks.onError).toHaveBeenCalledWith('The server did not return an event stream.');
  });

  it.each([401, 503])('explains provider configuration for HTTP %i', async (status) => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ error: 'secret details' }), {
      status,
      statusText: 'Unavailable',
      headers: { 'Content-Type': 'application/json' },
    }));
    const hooks = callbacks();
    await streamChat([message], hooks);
    expect(hooks.onError).toHaveBeenCalledWith(
      'The AI service is not configured. Configure the server API key and retry.',
    );
  });

  it('returns an upstream error message for non-retryable responses', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ error: { message: 'Bad prompt' } }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    }));
    const hooks = callbacks();
    await streamChat([message], hooks);
    expect(hooks.onError).toHaveBeenCalledWith('Bad prompt');
  });

  it('falls back to status text for malformed error bodies', async () => {
    fetchMock.mockResolvedValue(new Response('not-json', { status: 418, statusText: 'Teapot' }));
    const hooks = callbacks();
    await streamChat([message], hooks);
    expect(hooks.onError).toHaveBeenCalledWith('Teapot');
  });

  it('uses a status fallback and normalizes negative retry counts', async () => {
    fetchMock.mockResolvedValue(new Response('null', { status: 400 }));
    const hooks = callbacks();
    await streamChat([message], { ...hooks, maxRetries: -4 });
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(hooks.onError).toHaveBeenCalledWith('Request failed (400)');
  });

  it('retries a 500 with exponential backoff and then succeeds', async () => {
    vi.useFakeTimers();
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify({ message: 'later' }), { status: 500 }))
      .mockResolvedValueOnce(sseResponse([tokenEvent('ok')]));
    const hooks = callbacks();
    const pending = streamChat([message], { ...hooks, maxRetries: 1 });
    await vi.advanceTimersByTimeAsync(1000);
    await pending;
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(hooks.onChunk).toHaveBeenCalledWith('ok');
  });

  it('retries network failures and reports the final error', async () => {
    vi.useFakeTimers();
    fetchMock.mockRejectedValue(new TypeError('offline'));
    const hooks = callbacks();
    const pending = streamChat([message], { ...hooks, maxRetries: 1 });
    await vi.advanceTimersByTimeAsync(1000);
    await pending;
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(hooks.onError).toHaveBeenCalledWith('offline');
  });

  it('retries a 408 and exhausts a 429 with a specific message', async () => {
    vi.useFakeTimers();
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ error: 'slow' }), { status: 408 }));
    const timeoutHooks = callbacks();
    const timeoutPending = streamChat([message], { ...timeoutHooks, maxRetries: 0 });
    await timeoutPending;
    expect(timeoutHooks.onError).toHaveBeenCalledWith('slow');

    fetchMock.mockReset();
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ error: 'limited' }), { status: 429 }));
    const rateHooks = callbacks();
    const ratePending = streamChat([message], { ...rateHooks, maxRetries: 1 });
    await vi.advanceTimersByTimeAsync(1000);
    await ratePending;
    expect(rateHooks.onError).toHaveBeenCalledWith('Rate limit exceeded. Please try again later.');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('does not retry or report an already-aborted request', async () => {
    const controller = createAbortController();
    controller.abort();
    const hooks = callbacks();
    await streamChat([message], { ...hooks, signal: controller.signal });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(hooks.onError).not.toHaveBeenCalled();
  });

  it('stops waiting for a retry when aborted', async () => {
    vi.useFakeTimers();
    fetchMock.mockRejectedValue(new Error('offline'));
    const controller = createAbortController();
    const hooks = callbacks();
    const pending = streamChat([message], { ...hooks, signal: controller.signal, maxRetries: 3 });
    await vi.advanceTimersByTimeAsync(0);
    controller.abort();
    await pending;
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(hooks.onError).not.toHaveBeenCalled();
  });

  it('does not retry a stream that fails after a successful response', async () => {
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.error(new Error('connection lost'));
      },
    });
    fetchMock.mockResolvedValue(new Response(body, {
      headers: { 'Content-Type': 'text/event-stream' },
    }));
    const hooks = callbacks();
    await streamChat([message], hooks);
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(hooks.onError).toHaveBeenCalledWith('connection lost');
  });

  it('handles non-Error rejections', async () => {
    fetchMock.mockRejectedValue('unknown');
    const hooks = callbacks();
    await streamChat([message], { ...hooks, maxRetries: 0 });
    expect(hooks.onError).toHaveBeenCalledWith('Network error. Check your connection and retry.');
  });

  it('creates independent abort controllers', () => {
    const first = createAbortController();
    const second = createAbortController();
    first.abort();
    expect(first.signal.aborted).toBe(true);
    expect(second.signal.aborted).toBe(false);
  });
});
