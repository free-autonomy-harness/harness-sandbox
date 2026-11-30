'use client';

import { useCallback, useEffect, useRef } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ScrollToBottomProps {
  visible: boolean;
  onClick: () => void;
  reducedMotion?: boolean;
}

export function ScrollToBottom({ visible, onClick, reducedMotion }: ScrollToBottomProps) {
  const ref = useRef<HTMLDivElement>(null);
  const animFrame = useRef<number>(0);
  const duration = reducedMotion ? 0 : 220;

  const handleClick = useCallback(() => {
    onClick();
  }, [onClick]);

  useEffect(() => {
    const el = ref.current;
    if (!visible || !el) return;
    const start = el.scrollTop;
    const end = el.scrollHeight;
    const startTime = performance.now();
    const ease = (t: number) => t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t;
    const frame = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      el.scrollTop = start + (end - start) * ease(t);
      if (t < 1) {
        animFrame.current = requestAnimationFrame(frame);
      }
    };
    animFrame.current = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(animFrame.current);
  }, [visible, reducedMotion, duration]);

  if (!visible) return null;

  return (
    <div
      ref={ref}
      className={cn(
        'fixed bottom-24 right-4 z-50 flex items-center gap-2 rounded-full border border-border bg-surface-elev px-3 py-2 text-xs shadow-md transition-opacity',
        'hover:bg-accent hover:text-white hover:border-accent',
      )}
      onClick={handleClick}
      role="button"
      tabIndex={0}
      aria-label="Scroll to bottom"
    >
      <span className="hidden md:inline">Scroll to bottom</span>
      <ChevronDown className="w-3.5 h-3.5 shrink-0" />
    </div>
  );
}
