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
  const handleClick = useCallback(() => {
    onClick();
  }, [onClick]);

  if (!visible) return null;

  return (
    <div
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
