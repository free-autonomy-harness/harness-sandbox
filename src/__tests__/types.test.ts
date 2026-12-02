import { describe, expect, it } from 'vitest';
import { DEFAULT_MODEL } from '@/constants';
import { STORAGE_KEY, STORAGE_VERSION, type Message } from '@/types';

describe('shared contracts', () => {
  it('uses versioned local history', () => {
    expect(STORAGE_VERSION).toBe(1);
    expect(STORAGE_KEY).toBe('nim_chat_v1');
  });

  it('exposes the default provider model and message statuses', () => {
    const message: Message = {
      id: '1',
      role: 'assistant',
      content: 'ok',
      timestamp: 1,
      status: 'done',
    };
    expect(DEFAULT_MODEL).toContain('nemotron-3-ultra');
    expect(message.status).toBe('done');
  });
});
