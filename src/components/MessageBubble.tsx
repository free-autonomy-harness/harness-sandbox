import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Check, Copy, Pencil, RotateCw } from 'lucide-react';
import { Button } from '@/components/Button';
import { MarkdownRenderer } from '@/services/markdown';
import { cn } from '@/lib/utils';
import type { Message } from '@/types';

interface MessageActionsProps {
  message: Message;
  onCopy: (id: string, content: string) => Promise<void>;
  onRegenerate: (messageId: string) => void;
  onEdit: () => void;
}

function MessageActions({ message, onCopy, onRegenerate, onEdit }: MessageActionsProps) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current);
  }, []);

  const copy = async () => {
    try {
      await onCopy(message.id, message.content);
      setCopied(true);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="mt-1 flex gap-1 md:opacity-0 md:transition-opacity md:group-focus-within:opacity-100 md:group-hover:opacity-100">
      {message.role === 'assistant' && (
        <>
          <Button variant="ghost" size="sm" onClick={() => void copy()} aria-label={copied ? 'Response copied' : 'Copy response'} disabled={!message.content}>
            {copied ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
          </Button>
          <Button variant="ghost" size="sm" onClick={() => onRegenerate(message.id)} aria-label="Regenerate response" disabled={message.status === 'streaming'}>
            <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        </>
      )}
      {message.role === 'user' && (
        <Button variant="ghost" size="sm" onClick={onEdit} aria-label="Edit message">
          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
        </Button>
      )}
      <span className="sr-only" aria-live="polite">{copied ? 'Response copied to clipboard' : ''}</span>
    </div>
  );
}

interface MessageBubbleProps {
  message: Message;
  onCopy: (id: string, content: string) => Promise<void>;
  onRegenerate: (messageId: string) => void;
  onEdit: (id: string, content: string) => void;
}

export function MessageBubble({ message, onCopy, onRegenerate, onEdit }: MessageBubbleProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(message.content);
  const isUser = message.role === 'user';
  const streaming = message.status === 'streaming';

  const saveEdit = (event: FormEvent) => {
    event.preventDefault();
    if (!draft.trim()) return;
    onEdit(message.id, draft.trim());
    setEditing(false);
  };

  return (
    <article
      className={cn('group mb-5 flex w-full', isUser ? 'justify-end' : 'justify-start')}
      aria-label={`${message.role} message`}
    >
      <div className={cn('flex min-w-0 max-w-full flex-col', isUser ? 'max-w-[85%] items-end sm:max-w-[75%]' : 'w-full items-start')}>
        <div className={cn(
          'min-w-0 rounded-xl px-4 py-3 text-sm leading-relaxed shadow-sm',
          isUser
            ? 'rounded-tr-none border border-accent-fill bg-accent-fill text-white'
            : 'w-full rounded-tl-none border border-border bg-surface text-text',
          message.status === 'error' ? 'border-error' : '',
        )}>
          {editing ? (
            <form onSubmit={saveEdit}>
              <label htmlFor={`edit-${message.id}`} className="sr-only">Edit message content</label>
              <textarea
                id={`edit-${message.id}`}
                className="mb-2 min-h-24 w-full resize-y rounded-lg border border-border bg-surface p-2 text-text"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
              />
              <div className="flex justify-end gap-2">
                <Button variant="ghost" size="sm" onClick={() => { setEditing(false); setDraft(message.content); }}>Cancel</Button>
                <Button type="submit" variant="primary" size="sm" disabled={!draft.trim()}>Save and regenerate</Button>
              </div>
            </form>
          ) : (
            <>
              {isUser ? <p className="whitespace-pre-wrap">{message.content}</p> : <MarkdownRenderer content={message.content} />}
              {streaming && (
                <span className="ml-1 inline-block animate-pulse text-accent" aria-label="Generating response">▋</span>
              )}
            </>
          )}
        </div>
        {!editing && (
          <MessageActions
            message={message}
            onCopy={onCopy}
            onRegenerate={onRegenerate}
            onEdit={() => { setDraft(message.content); setEditing(true); }}
          />
        )}
        {message.status === 'error' && <p className="mt-1 text-xs text-error">Response interrupted. You can retry below.</p>}
      </div>
    </article>
  );
}
