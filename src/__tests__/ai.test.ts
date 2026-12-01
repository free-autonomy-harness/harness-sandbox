import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { streamChat, createAbortController } from '@/services/ai';
import type { Message } from '@/types';

const createMessage = (role: Message['role'], content: string): Message => ({
  id: 'msg-1',
  role,
  content,
  timestamp: Date.now(),
  status: 'done',
});

const createSSEResponse = (chunks: string[]): Response => {
  const encoder = new TextEncoder();
  const body = chunks
    .map(
      (chunk) =>
        `data: ${JSON.stringify({ choices: [{ delta: { content: chunk } }] })}\n\n`,
    )
    .concat('data: [DONE]\n\n')
    .join('');
  return new Response(encoder.encode(body), {
    headers: { 'Content-Type': 'text/event-stream' },
  });
};

describe('ai.ts streamChat', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('streams tokens from SSE response', async () => {
    const onChunk = vi.fn();
    const onEnd = vi.fn();
    const onError = vi.fn();

    (fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
      createSSEResponse(['Hello ', 'world', '!']),
    );

    await streamChat(
      [createMessage('user', 'Hi')],
      { onChunk, onEnd, onError },
    );

    expect(onChunk).toHaveBeenCalledWith('Hello ');
    expect(onChunk).toHaveBeenCalledWith('world');
    expect(onChunk).toHaveBeenCalledWith('!');
    expect(onEnd).toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
  });

  it('handles non-JSON SSE data lines gracefully', async () => {
    const onChunk = vi.fn();
    const onEnd = vi.fn();
    const onError = vi.fn();

    const encoder = new TextEncoder();
    const body = 'data: not-json\n\ndata: {"choices":[{"delta":{"content":"ok"}}]}\n\n';
    (fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
      new Response(encoder.encode(body), {
        headers: { 'Content-Type': 'text/event-stream' },
      }),
    );

    await streamChat(
      [createMessage('user', 'Hi')],
      { onChunk, onEnd, onError },
    );

    expect(onChunk).toHaveBeenCalledWith('ok');
    expect(onEnd).toHaveBeenCalled();
  });

  it('handles HTTP error responses', async () => {
    const onChunk = vi.fn();
    const onEnd = vi.fn();
    const onError = vi.fn();

    (fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
      new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    await streamChat(
      [createMessage('user', 'Hi')],
      { onChunk, onEnd, onError },
    );

    expect(onError).toHaveBeenCalledWith(
      'Invalid API key. Configure the API key on the server and retry.',
    );
    expect(onEnd).not.toHaveBeenCalled();
  });

  it('handles rate limiting with retry', async () => {
    const onChunk = vi.fn();
    const onEnd = vi.fn();
    const onError = vi.fn();

    const encoder = new TextEncoder();
    const successBody = encoder.encode(
      'data: {"choices":[{"delta":{"content":"done"}}]}\n\ndata: [DONE]\n\n',
    );

    (fetch as ReturnType<typeof vi.fn>)
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: 'Rate limited' }), {
          status: 429,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(successBody, {
          headers: { 'Content-Type': 'text/event-stream' },
        }),
      );

    const sleepSpy = vi.spyOn(globalThis, 'setTimeout');
    await streamChat(
      [createMessage('user', 'Hi')],
      { onChunk, onEnd, onError, maxRetries: 2 },
    );

    expect(fetch).toHaveBeenCalledTimes(2);
    expect(onChunk).toHaveBeenCalledWith('done');
    expect(onEnd).toHaveBeenCalled();
    sleepSpy.mockRestore();
  });

  it('handles abort signal', async () => {
    const controller = createAbortController();
    const onChunk = vi.fn();
    const onEnd = vi.fn();
    const onError = vi.fn();

    (fetch as ReturnType<typeof vi.fn>).mockImplementationOnce(() => {
      if (controller.signal.aborted) {
        return Promise.reject(new DOMException('Aborted', 'AbortError'));
      }
      return Promise.resolve(new Response(null, { status: 200 }));
    });

    controller.abort();

    await streamChat(
      [createMessage('user', 'Hi')],
      { onChunk, onEnd, onError, signal: controller.signal },
    );

    expect(onError).not.toHaveBeenCalled();
    expect(onEnd).not.toHaveBeenCalled();
  });

  it('createAbortController returns AbortController', () => {
    const controller = createAbortController();
    expect(controller).toBeInstanceOf(AbortController);
    expect(typeof controller.abort).toBe('function');
    expect(controller.signal).toBeDefined();
  });
});
