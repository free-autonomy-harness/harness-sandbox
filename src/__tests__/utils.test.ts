import { describe, expect, it, vi } from 'vitest';
import { cn, copyText, createId } from '@/lib/utils';

describe('cn', () => {
  it('merges conditional and conflicting classes', () => {
    expect(cn('px-2', 'text-sm', false && 'hidden', 'px-4')).toBe('text-sm px-4');
    expect(cn('a', null, undefined, false, 0, '')).toBe('a');
    expect(cn()).toBe('');
  });
});

describe('createId', () => {
  it('uses a native UUID when available', () => {
    const uuid = '00000000-0000-4000-8000-000000000000';
    vi.spyOn(crypto, 'randomUUID').mockReturnValue(uuid);
    expect(createId()).toBe(uuid);
  });

  it('falls back to a unique local identifier', () => {
    vi.stubGlobal('crypto', undefined);
    expect(createId()).not.toBe(createId());
  });
});

describe('copyText', () => {
  it('uses the async clipboard API', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    await copyText('hello');
    expect(writeText).toHaveBeenCalledWith('hello');
  });

  it('uses the selection fallback when the clipboard is unavailable', async () => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
    const execCommand = vi.fn().mockReturnValue(true);
    Object.defineProperty(document, 'execCommand', { configurable: true, value: execCommand });
    await copyText('fallback');
    expect(execCommand).toHaveBeenCalledWith('copy');
    expect(document.querySelector('textarea')).toBeNull();
  });

  it('throws when copying is unsupported', async () => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
    Object.defineProperty(document, 'execCommand', { configurable: true, value: vi.fn().mockReturnValue(false) });
    await expect(copyText('no')).rejects.toThrow('Copying is not supported');
  });
});
