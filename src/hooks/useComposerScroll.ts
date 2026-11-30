import { useCallback, useEffect, useRef } from 'react';

export function useComposerScroll(ref: React.RefObject<HTMLTextAreaElement>, maxRows = 6) {
  const measureRef = useRef<HTMLTextAreaElement | null>(null);

  const adjust = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const measure = measureRef.current ?? el;
    measure.style.height = 'auto';
    measure.style.height = `${Math.min(el.scrollHeight, maxRows * 24 + 12)}px`;
    el.style.height = measure.style.height;
  }, [ref, maxRows]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    adjust();
    el.addEventListener('input', adjust);
    return () => el.removeEventListener('input', adjust);
  }, [ref, adjust]);

  return { adjust, measureRef };
}
