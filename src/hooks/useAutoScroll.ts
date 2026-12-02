import { useCallback, useEffect, useRef, useState } from 'react';

export function useAutoScroll(
  ref: React.RefObject<HTMLElement>,
  streaming: boolean,
  content: unknown,
  resetKey?: unknown,
) {
  const [userScrolled, setUserScrolled] = useState(false);
  const isAtBottomRef = useRef(true);

  const scrollToBottom = useCallback(() => {
    const element = ref.current;
    if (!element) return;
    element.scrollTop = element.scrollHeight;
    isAtBottomRef.current = true;
    setUserScrolled(false);
  }, [ref]);

  useEffect(() => {
    isAtBottomRef.current = true;
    setUserScrolled(false);
    scrollToBottom();
  }, [ref, resetKey, scrollToBottom]);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const onScroll = () => {
      const atBottom = element.scrollHeight - element.scrollTop - element.clientHeight < 2;
      isAtBottomRef.current = atBottom;
      setUserScrolled(!atBottom);
    };
    element.addEventListener('scroll', onScroll, { passive: true });
    return () => element.removeEventListener('scroll', onScroll);
  }, [ref]);

  useEffect(() => {
    if (streaming && isAtBottomRef.current) scrollToBottom();
  }, [ref, streaming, content, scrollToBottom]);

  return { userScrolled, scrollToBottom, isAtBottom: isAtBottomRef.current };
}
