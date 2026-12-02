import { useEffect, useRef } from 'react';

interface ShortcutHandlers {
  onNewChat?: () => void;
  onStop?: () => void;
  onFocusComposer?: () => void;
}

export function useKeyboardShortcuts(handlers: ShortcutHandlers, enabled = true) {
  const handlersRef = useRef(handlers);
  useEffect(() => {
    handlersRef.current = handlers;
  }, [handlers]);

  useEffect(() => {
    if (!enabled) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target;
      const editing = target instanceof HTMLElement
        && (target.matches('input, textarea, select') || target.isContentEditable);
      const command = event.metaKey || event.ctrlKey;

      if (command && event.key.toLowerCase() === 'k' && !event.shiftKey && !event.altKey) {
        event.preventDefault();
        handlersRef.current.onNewChat?.();
      } else if (event.key === 'Escape' && handlersRef.current.onStop) {
        event.preventDefault();
        handlersRef.current.onStop();
      } else if (event.key === '/' && !editing && !command && !event.altKey) {
        event.preventDefault();
        handlersRef.current.onFocusComposer?.();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [enabled]);
}
