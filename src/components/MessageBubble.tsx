'use client';

import { useCallback, useState } from 'react';
import { Trash2, Pencil, Copy, RotateCw } from 'lucide-react';
import { Button } from '@/components/Button';
import { MarkdownRenderer } from '@/services/markdown';
import { cn } from '@/lib/utils';

interface MessageActionsProps {
  message: any; // { id, role, content }
  chatId: string;
  onCopy: (id: string, content: string) => void;
  onRegenerate: (chatId: string) => void;
  onEdit: (id: string, content: string) => void;
  onDelete?: () => void;
}

export function MessageActions({ message, chatId, onCopy, onRegenerate, onEdit }: MessageActionsProps) {
  const isAssistant = message.role === 'assistant';
  const isUser = message.role === 'user';

  return (
    <div className="flex gap-1">
      {isAssistant && (
        <>
          <Button variant="ghost" size="sm" onClick={() => onCopy(message.id, message.content)} aria-label="Copy response">
            <Copy className="w-3.5 h-3.5" />
          </Button>
          <Button variant="ghost" size="sm" onClick={() => onRegenerate(chatId)} aria-label="Regenerate response">
            <RotateCw className="w-3.5 h-3.5" />
          </Button>
        </>
      )}
      {isUser && (
        <Button variant="ghost" size="sm" onClick={() => onEdit(message.id, message.content)} aria-label="Edit message">
          <Pencil className="w-3.5 h-3.5" />
        </Button>
      )}
    </div>
  );
}

interface MessageBubbleProps {
  message: any;
  chatId: string;
  onCopy: (id: string, content: string) => void;
  onRegenerate: (chatId: string) => void;
  onEdit: (id: string, content: string) => void;
}

export function MessageBubble({
  message,
  chatId,
  onCopy,
  onRegenerate,
  onEdit,
}: MessageBubbleProps) {
  const [open, setOpen] = useState(false);
  const isAssistant = message.role === 'assistant';
  const isUser = message.role === 'user';
  const streaming = message.status === 'streaming';

  const toggle = useCallback(() => setOpen((o) => !o), []);

  const align = isUser ? 'flex-end' : 'flex-start';
  const bubble = isUser
    ? 'bg-accent text-white border-accent'
    : 'bg-surface border border-border text-text';

  return (
    <div className={cn('flex w-full mb-6', isUser ? 'justify-end' : 'justify-start')}>
      <div className={cn('max-w-[840px] w-full flex flex-col', isUser ? 'items-end' : 'items-start')}>
        <div
          className={cn(
            'relative rounded-xl px-4 py-3 text-sm leading-relaxed shadow-sm min-w-[120px]',
            isUser ? 'rounded-tl-none' : 'rounded-tr-none',
            bubble,
          )}
        >
          {isAssistant ? (
            <MarkdownRenderer content={message.content} />
          ) : (
            message.content
          )}
          {streaming && (
            <span className="ml-1 inline animate-pulse text-accent">▋</span>
          )}
        </div>
        <div
          className={cn(
            'absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity flex gap-1',
            'group',
          )}
        >
          <MessageActions
            message={message}
            chatId={chatId}
            onCopy={onCopy}
            onRegenerate={onRegenerate}
            onEdit={onEdit}
          />
        </div>
      </div>
    </div>
  );
}
