import { useCallback, useEffect, useRef, useState } from 'react';

export function useAutoScroll(
  ref: React.RefObject<HTMLElement>,
  enabled: boolean,
  onBottomReached?: () => void,
) {
  const [userScrolled, setUserScrolled] = useState(false);
  const isAtBottomRef = useRef(true);

  const scrollToBottom = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
    setUserScrolled(false);
    isAtBottomRef.current = true;
    onBottomReached?.();
  }, [ref, onBottomReached]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onScroll = () => {
      const { scrollTop, scrollHeight, clientHeight } = el;
      const atBottom = scrollHeight - scrollTop - clientHeight < 2;
      if (atBottom) {
        setUserScrolled(false);
        isAtBottomRef.current = true;
      } else if (isAtBottomRef.current) {
        setUserScrolled(true);
        isAtBottomRef.current = false;
      }
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    if (enabled) scrollToBottom();
    return () => el.removeEventListener('scroll', onScroll);
  }, [ref, enabled, scrollToBottom]);

  return { userScrolled, scrollToBottom, isAtBottom: isAtBottomRef.current };
}

export function useKeyboardShortcuts(
  handlers: {
    onNewChat?: () => void;
    onStop?: () => void;
    onFocusComposer?: () => void;
  },
  enabled = true,
) {
  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      const isMeta = e.metaKey || e.ctrlKey;
      if ((e.key === 'k' || e.key === 'K') && isMeta && !e.shiftKey && !e.altKey) {
        e.preventDefault();
        handlers.onNewChat?.();
        return;
      }
      if (e.key === 'Escape' && handlers.onStop) {
        e.preventDefault();
        handlers.onStop?.();
        return;
      }
      if ((e.key === '/' || e.key === '?') && (isMeta || e.shiftKey) && handlers.onFocusComposer) {
        e.preventDefault();
        handlers.onFocusComposer?.();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [enabled, handlers]);
}

export function useMediaQuery(query: string): boolean {
  const [value, setValue] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(query);
    setValue(mq.matches);
    const handler = (e: MediaQueryListEvent) => setValue(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, [query]);
  return value;
}
