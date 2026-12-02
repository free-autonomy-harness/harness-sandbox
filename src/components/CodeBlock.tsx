import {
  isValidElement,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Check, Copy } from 'lucide-react';
import { cn, copyText } from '@/lib/utils';

interface CodeBlockProps {
  className?: string;
  children?: ReactNode;
  inline?: boolean;
}

function textContent(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textContent).join('');
  if (isValidElement<{ children?: ReactNode }>(node)) return textContent(node.props.children);
  return '';
}

export function CodeBlock({ className = '', children, inline = false }: CodeBlockProps) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const language = inline ? undefined : className.match(/\blanguage-([\w#-]+)/)?.[1] || 'plaintext';

  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current);
  }, []);

  const handleCopy = useCallback(async () => {
    try {
      await copyText(textContent(children));
      setCopied(true);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  }, [children]);

  if (inline) {
    return (
      <code className={cn('rounded-md border border-border bg-surface-elev px-1.5 py-0.5 font-mono text-sm', className)}>
        {children}
      </code>
    );
  }

  return (
    <div className="relative overflow-hidden rounded-lg border border-border bg-surface-elev">
      <div className="flex h-9 items-center justify-between border-b border-border px-3 text-xs text-text-secondary">
        <span>{language}</span>
        <button
          type="button"
          onClick={() => void handleCopy()}
          aria-label={copied ? 'Code copied' : 'Copy code'}
          className={cn(
            'inline-flex min-h-7 items-center gap-1.5 rounded-md border border-border bg-surface px-2 py-1 text-xs text-text-secondary transition-colors hover:bg-accent-fill hover:text-white focus-visible:ring-2 focus-visible:ring-accent',
            copied ? 'border-success bg-success-bg text-success' : '',
          )}
        >
          {copied ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre className="overflow-x-auto p-4 font-mono text-sm leading-relaxed" tabIndex={0}>
        <code className={cn('block whitespace-pre', className)}>{children}</code>
      </pre>
      <span className="sr-only" aria-live="polite">{copied ? 'Code copied to clipboard' : ''}</span>
    </div>
  );
}
