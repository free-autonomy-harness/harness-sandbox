import { ChevronDown } from 'lucide-react';

interface ScrollToBottomProps {
  visible: boolean;
  onClick: () => void;
}

export function ScrollToBottom({ visible, onClick }: ScrollToBottomProps) {
  if (!visible) return null;
  return (
    <button
      type="button"
      className="absolute bottom-4 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2 rounded-full border border-border bg-surface-elev px-3 py-2 text-xs text-text shadow-md transition-colors hover:bg-surface"
      onClick={onClick}
      aria-label="Scroll to bottom"
    >
      <span className="hidden sm:inline">Scroll to bottom</span>
      <ChevronDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
    </button>
  );
}
