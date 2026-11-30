'use client';

import { ChangeEvent, FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { Send, StopCircle } from 'lucide-react';
import { Button } from '@/components/Button';
import { useComposerScroll } from '@/hooks/useComposerScroll';
import { cn } from '@/lib/utils';

interface ComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSend: (content: string) => void;
  onStop: () => void;
  disabled: boolean;
  streaming: boolean;
}

export function Composer({ value, onChange, onSend, onStop, disabled, streaming }: ComposerProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const { adjust } = useComposerScroll(textareaRef);
  const [innerHeight, setInnerHeight] = useState(0);

  const handleChange = (e: ChangeEvent<HTMLTextAreaElement>) => {
    onChange(e.target.value);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      const content = value.trim();
      if (content) onSend(content);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const content = value.trim();
    if (content) onSend(content);
  };

  useEffect(() => {
    adjust();
    setInnerHeight(textareaRef?.current?.scrollHeight ?? 0);
  }, [value, adjust]);

  return (
    <form onSubmit={handleSubmit} className="flex w-full items-end gap-2">
      <div className="relative flex-1">
        <textarea
          ref={textareaRef}
          className={cn(
            'w-full min-h-[44px] resize-none rounded-xl border border-border bg-surface px-4 py-2.5 text-text placeholder:text-text-muted focus-visible:ring-2 focus-visible:ring-accent transition-colors',
            disabled ? 'opacity-60 pointer-events-none' : '',
          )}
          placeholder={streaming ? 'Generating…' : 'Type a message (Shift+Enter for newline)'}
          value={value}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          disabled={disabled || streaming}
          spellCheck={true}
          autoComplete="off"
          autoCorrect="off"
        />
      </div>
      <div className="flex items-end gap-1.5">
        {!streaming ? (
          <Button
            type="submit"
            variant="primary"
            size="md"
            disabled={disabled || !value.trim()}
            aria-label="Send message"
          >
            <Send className="w-4 h-4 shrink-0" />
          </Button>
        ) : (
          <Button
            type="button"
            variant="danger"
            size="md"
            onClick={onStop}
            aria-label="Stop generating"
          >
            <StopCircle className="w-4 h-4 shrink-0" />
          </Button>
        )}
      </div>
    </form>
  );
}
