import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MessageBubble } from '@/components/MessageBubble';
import type { Message } from '@/types';

function props(overrides: Partial<Message> = {}) {
  return {
    message: {
      id: 'assistant-1',
      role: 'assistant' as const,
      content: '**Answer**',
      timestamp: 1,
      status: 'done' as const,
      ...overrides,
    },
    onCopy: vi.fn().mockResolvedValue(undefined),
    onRegenerate: vi.fn(),
    onEdit: vi.fn(),
  };
}

describe('MessageBubble', () => {
  it('renders assistant Markdown, copies and regenerates', async () => {
    const properties = props();
    const { container } = render(<MessageBubble {...properties} />);
    expect(container.querySelector('strong')).toHaveTextContent('Answer');
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Copy response' }));
      await Promise.resolve();
    });
    expect(properties.onCopy).toHaveBeenCalledWith('assistant-1', '**Answer**');
    expect(screen.getByRole('button', { name: 'Response copied' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Regenerate response' }));
    expect(properties.onRegenerate).toHaveBeenCalledWith('assistant-1');
  });

  it('handles failed response copies and resets successful feedback', async () => {
    vi.useFakeTimers();
    const properties = props();
    render(<MessageBubble {...properties} />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Copy response' }));
      await Promise.resolve();
    });
    act(() => vi.advanceTimersByTime(1500));
    expect(screen.getByRole('button', { name: 'Copy response' })).toBeInTheDocument();

    properties.onCopy.mockRejectedValueOnce(new Error('denied'));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Copy response' }));
      await Promise.resolve();
    });
    expect(screen.getByRole('button', { name: 'Copy response' })).toBeInTheDocument();
  });

  it('shows streaming and error states', () => {
    const streaming = props({ status: 'streaming', content: 'Partial' });
    const { rerender } = render(<MessageBubble {...streaming} />);
    expect(screen.getByLabelText('Generating response')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Regenerate response' })).toBeDisabled();
    rerender(<MessageBubble {...props({ status: 'error' })} />);
    expect(screen.getByText(/Response interrupted/)).toBeInTheDocument();
  });

  it('disables response copy while empty', () => {
    render(<MessageBubble {...props({ content: '', status: 'streaming' })} />);
    expect(screen.getByRole('button', { name: 'Copy response' })).toBeDisabled();
  });

  it('edits a user message and regenerates its branch', () => {
    const properties = props({ id: 'user-1', role: 'user', content: 'Original' });
    render(<MessageBubble {...properties} />);
    fireEvent.click(screen.getByRole('button', { name: 'Edit message' }));
    const editor = screen.getByLabelText('Edit message content');
    fireEvent.change(editor, { target: { value: 'Edited question' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save and regenerate' }));
    expect(properties.onEdit).toHaveBeenCalledWith('user-1', 'Edited question');
    expect(screen.queryByLabelText('Edit message content')).not.toBeInTheDocument();
  });

  it('cancels editing and validates empty drafts', () => {
    const properties = props({ id: 'user-1', role: 'user', content: 'Original' });
    render(<MessageBubble {...properties} />);
    fireEvent.click(screen.getByRole('button', { name: 'Edit message' }));
    fireEvent.change(screen.getByLabelText('Edit message content'), { target: { value: ' ' } });
    expect(screen.getByRole('button', { name: 'Save and regenerate' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.click(screen.getByRole('button', { name: 'Edit message' }));
    expect(screen.getByLabelText('Edit message content')).toHaveValue('Original');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(properties.onEdit).not.toHaveBeenCalled();
  });
});
