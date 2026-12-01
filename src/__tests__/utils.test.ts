import { describe, it, expect } from 'vitest';
import { cn } from '@/lib/utils';

describe('cn utility', () => {
  it('merges classes correctly', () => {
    expect(cn('a', 'b')).toBe('a b');
    expect(cn('a', null, undefined, false, 0, '')).toBe('a');
    expect(cn()).toBe('');
  });
});
