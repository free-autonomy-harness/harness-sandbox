'use client';

import { useCallback, useState } from 'react';
import { Copy, Check } from 'lucide-react';
import { cn } from '@/lib/utils';

interface CodeBlockProps {
  className?: string;
  children?: React.ReactNode;
  inline?: boolean;
}

export function CodeBlock({ className = '', children, inline }: CodeBlockProps) {
  const [copied, setCopied] = useState(false);
  const language = inline
    ? undefined
    : (className.match(/\blanguage-([\w#-]+)/)?.[1] || 'plaintext');

  const handleCopy = useCallback(async () => {
    const text = typeof children === 'string' ? children : String(children ?? '');
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  }, [children]);

  if (inline) {
    return (
      <code
        className={cn(
          'rounded-md border border-border bg-surface px-1.5 py-0.5 text-sm font-mono',
          className,
        )}
      >
        {children}
      </code>
    );
  }

  return (
    <div className={cn('relative overflow-hidden rounded-lg border border-border bg-surface', className)}>
      <div className="absolute inset-y-0 right-0 flex items-center gap-1 px-3 py-1.5 z-10">
        <button
          type="button"
          onClick={handleCopy}
          aria-label={copied ? 'Copied!' : 'Copy code'}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-2.5 py-1.5 text-xs text-text-secondary hover:bg-accent-hover hover:text-white transition-colors',
            copied ? 'bg-accent text-white border-accent' : '',
          )}
        >
          {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          <span className="sr-only">{copied ? 'Copied!' : 'Copy code'}</span>
        </button>
      </div>
      <pre className="p-4 overflow-x-auto font-mono text-sm leading-relaxed text-balance">
        <code className={cn('block !whitespace-pre !wrap', className)}>{children}</code>
      </pre>
      {copied && (
        <span className="absolute left-2 top-2 z-20 inline-flex items-center gap-1.5 rounded-md bg-success px-2 py-1 text-xs text-success-bg">
          <Check className="w-3 h-3" /> Copied!
        </span>
      )}
    </div>
  );
}
