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
