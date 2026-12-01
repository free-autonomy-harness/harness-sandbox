import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import React from 'react';
import { MarkdownRenderer } from '@/services/markdown';

afterEach(() => {
  cleanup();
});

describe('MarkdownRenderer', () => {
  it('renders plain text', () => {
    const { getByText } = render(
      React.createElement(MarkdownRenderer, { content: 'Hello world' }),
    );
    expect(getByText('Hello world')).toBeInTheDocument();
  });

  it('renders bold text', () => {
    const { container } = render(
      React.createElement(MarkdownRenderer, { content: '**bold**' }),
    );
    expect(container.querySelector('strong')).toBeInTheDocument();
  });

  it('renders code blocks', () => {
    const { container } = render(
      React.createElement(MarkdownRenderer, { content: '```js\nconst x = 1;\n```' }),
    );
    expect(container.querySelector('code')).toBeInTheDocument();
  });

  it('renders links', () => {
    const { container } = render(
      React.createElement(MarkdownRenderer, { content: '[link](https://example.com)' }),
    );
    const link = container.querySelector('a');
    expect(link).toBeInTheDocument();
    expect(link).toHaveAttribute('href', 'https://example.com');
  });

  it('handles empty content', () => {
    const { container } = render(
      React.createElement(MarkdownRenderer, { content: '' }),
    );
    expect(container).toBeInTheDocument();
  });
});
