import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CodeBlock } from '@/components/CodeBlock';

function clipboard(writeText = vi.fn().mockResolvedValue(undefined)) {
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
  return writeText;
}

describe('CodeBlock', () => {
  it('renders inline code without a copy control', () => {
    render(<CodeBlock inline>const x = 1</CodeBlock>);
    expect(screen.getByText('const x = 1')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('copies nested highlighted code and resets feedback', async () => {
    vi.useFakeTimers();
    const writeText = clipboard();
    render(
      <CodeBlock className="language-ts">
        <span>const </span><span>answer = 42;</span>
      </CodeBlock>,
    );
    expect(screen.getByText('ts')).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Copy code' }));
      await Promise.resolve();
    });
    expect(writeText).toHaveBeenCalledWith('const answer = 42;');
    expect(screen.getByRole('button', { name: 'Code copied' })).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(1500));
    expect(screen.getByRole('button', { name: 'Copy code' })).toBeInTheDocument();
  });

  it('handles repeated copies and clipboard failures', async () => {
    const writeText = clipboard();
    const { unmount } = render(<CodeBlock>one</CodeBlock>);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Copy code' }));
      await Promise.resolve();
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Code copied' }));
      await Promise.resolve();
    });
    expect(writeText).toHaveBeenCalledTimes(2);
    unmount();

    writeText.mockRejectedValueOnce(new Error('denied'));
    render(<CodeBlock>two</CodeBlock>);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Copy code' }));
      await Promise.resolve();
    });
    expect(screen.queryByRole('button', { name: 'Code copied' })).not.toBeInTheDocument();
  });

  it('uses plaintext when no language is supplied', () => {
    render(<CodeBlock>plain</CodeBlock>);
    expect(screen.getByText('plaintext')).toBeInTheDocument();
  });
});
