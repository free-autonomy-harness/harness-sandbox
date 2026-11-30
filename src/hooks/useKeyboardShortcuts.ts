import { useEffect } from 'react';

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
