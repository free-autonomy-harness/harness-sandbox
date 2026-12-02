import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MarkdownRenderer } from '@/services/markdown';

describe('MarkdownRenderer', () => {
  it('renders text, emphasis, lists and safe external links', () => {
    const { container } = render(
      <MarkdownRenderer content={'**bold**\n\n- one\n- two\n\n[link](https://example.com)'} />,
    );
    expect(container.querySelector('strong')).toHaveTextContent('bold');
    expect(container.querySelectorAll('li')).toHaveLength(2);
    const link = screen.getByRole('link', { name: 'link' });
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noreferrer noopener');
  });

  it('renders GFM tables and strikethrough', () => {
    const { container } = render(
      <MarkdownRenderer content={'~~old~~\n\n| Name | Value |\n| --- | --- |\n| A | 1 |'} />,
    );
    expect(container.querySelector('del')).toHaveTextContent('old');
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Data table' })).toBeInTheDocument();
  });

  it('renders block and inline code distinctly', () => {
    const { container } = render(
      <MarkdownRenderer content={'Use `npm test`.\n\n```ts\nconst x = 1;\n```'} />,
    );
    expect(screen.getByText('npm test')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy code' })).toBeInTheDocument();
    expect(container.querySelectorAll('pre')).toHaveLength(1);
  });

  it('renders inline and display LaTeX', () => {
    const { container } = render(<MarkdownRenderer content={'Euler: $e^{i\\pi}+1=0$\n\n$$\nx^2 + y^2\n$$'} />);
    expect(container.querySelectorAll('.katex').length).toBeGreaterThan(0);
    expect(container.querySelector('.katex-display')).toBeInTheDocument();
  });

  it('does not inject raw HTML and handles malformed math gracefully', () => {
    const { container } = render(
      <MarkdownRenderer content={'<img src=x onerror="alert(1)">\n\n$\\invalidcommand{$'} />,
    );
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('.katex-error, .katex')).not.toBeNull();
  });

  it('renders empty content without crashing', () => {
    const { container } = render(<MarkdownRenderer content="" />);
    expect(container.querySelector('.markdown')).toBeEmptyDOMElement();
  });
});
