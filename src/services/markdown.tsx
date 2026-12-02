import type { ComponentPropsWithoutRef, ReactNode } from 'react';
import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeHighlight from 'rehype-highlight';
import rehypeKatex from 'rehype-katex';
import { CodeBlock } from '@/components/CodeBlock';

function Pre({ children }: { children?: ReactNode }) {
  return <>{children}</>;
}

type MarkdownCodeProps = ComponentPropsWithoutRef<'code'> & { inline?: boolean };

function MarkdownCode({ className = '', children, inline, ...props }: MarkdownCodeProps) {
  const isInline = inline ?? (!className.includes('language-') && !String(children).includes('\n'));
  return (
    <CodeBlock className={className} inline={isInline} {...props}>
      {children}
    </CodeBlock>
  );
}

export const markdownComponents: Components = {
  pre: Pre as Components['pre'],
  code: MarkdownCode as Components['code'],
  a: ({ children, ...props }) => <a {...props} target="_blank" rel="noreferrer noopener">{children}</a>,
  table: ({ children, ...props }) => (
    <div className="overflow-x-auto" role="region" aria-label="Data table" tabIndex={0}>
      <table {...props}>{children}</table>
    </div>
  ),
};

export function MarkdownRenderer({ content }: { content: string }) {
  return (
    <div className="markdown">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[
          [rehypeKatex, { throwOnError: false, strict: 'ignore' }],
          [rehypeHighlight, { ignoreMissing: true }],
        ]}
        components={markdownComponents}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
