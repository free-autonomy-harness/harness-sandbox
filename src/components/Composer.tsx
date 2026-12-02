import { useEffect, useRef, type ChangeEvent, type FormEvent, type KeyboardEvent } from 'react';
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

  useEffect(() => {
    adjust();
  }, [value, adjust]);

  const submit = () => {
    const content = value.trim();
    if (content && !disabled && !streaming) onSend(content);
  };

  const handleChange = (event: ChangeEvent<HTMLTextAreaElement>) => {
    onChange(event.target.value);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    submit();
  };

  return (
    <form onSubmit={handleSubmit} className="mx-auto flex w-full max-w-4xl items-end gap-2" aria-label="Message composer">
      <div className="relative flex-1">
        <label htmlFor="message-input" className="sr-only">Message</label>
        <textarea
          id="message-input"
          ref={textareaRef}
          className={cn(
            'max-h-36 min-h-11 w-full resize-none rounded-xl border border-border bg-surface px-4 py-2.5 text-base text-text placeholder:text-text-muted focus-visible:ring-2 focus-visible:ring-accent md:text-sm',
            disabled ? 'opacity-60' : '',
          )}
          placeholder={streaming ? 'Generating…' : 'Type a message'}
          value={value}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          disabled={disabled || streaming}
          aria-describedby="composer-hint"
          rows={1}
          spellCheck
          autoComplete="off"
          autoCorrect="off"
        />
        <span id="composer-hint" className="sr-only">Press Enter to send. Use Shift and Enter for a new line.</span>
      </div>
      {streaming ? (
        <Button type="button" variant="danger" onClick={onStop} aria-label="Stop generating">
          <StopCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
        </Button>
      ) : (
        <Button
          type="submit"
          variant="primary"
          disabled={disabled || !value.trim()}
          aria-label="Send message"
        >
          <Send className="h-4 w-4 shrink-0" aria-hidden="true" />
        </Button>
      )}
    </form>
  );
}
