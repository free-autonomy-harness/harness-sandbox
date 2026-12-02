import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Composer } from '@/components/Composer';

function props(overrides: Partial<Parameters<typeof Composer>[0]> = {}) {
  return {
    value: '  Hello  ',
    onChange: vi.fn(),
    onSend: vi.fn(),
    onStop: vi.fn(),
    disabled: false,
    streaming: false,
    ...overrides,
  };
}

describe('Composer', () => {
  it('submits trimmed text with the button and Enter', () => {
    const onSend = vi.fn();
    const properties = props({ onSend });
    const { rerender } = render(<Composer {...properties} />);
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
    expect(onSend).toHaveBeenCalledWith('Hello');
    onSend.mockClear();
    rerender(<Composer {...properties} />);
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Message' }), { key: 'Enter' });
    expect(onSend).toHaveBeenCalledWith('Hello');
  });

  it('forwards edits and supports Shift+Enter and IME composition', () => {
    const properties = props({ value: 'draft' });
    render(<Composer {...properties} />);
    const textarea = screen.getByRole('textbox', { name: 'Message' });
    fireEvent.change(textarea, { target: { value: 'next' } });
    expect(properties.onChange).toHaveBeenCalledWith('next');
    fireEvent.keyDown(textarea, { key: 'Enter', shiftKey: true });
    fireEvent.keyDown(textarea, { key: 'Enter', isComposing: true });
    expect(properties.onSend).not.toHaveBeenCalled();
  });

  it('does not submit blank or disabled content', () => {
    const blank = props({ value: '  ' });
    const { rerender } = render(<Composer {...blank} />);
    expect(screen.getByRole('button', { name: 'Send message' })).toBeDisabled();
    fireEvent.submit(screen.getByRole('form', { name: 'Message composer' }));
    expect(blank.onSend).not.toHaveBeenCalled();
    rerender(<Composer {...props({ value: 'Hello', disabled: true, onSend: blank.onSend })} />);
    expect(screen.getByRole('textbox')).toBeDisabled();
    fireEvent.submit(screen.getByRole('form'));
    expect(blank.onSend).not.toHaveBeenCalled();
  });

  it('shows a stop control while streaming', () => {
    const properties = props({ streaming: true });
    render(<Composer {...properties} />);
    expect(screen.getByRole('textbox')).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Send message' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Stop generating' }));
    expect(properties.onStop).toHaveBeenCalledOnce();
  });

  it('adjusts textarea height on input', () => {
    const properties = props();
    render(<Composer {...properties} />);
    const textarea = screen.getByRole('textbox');
    Object.defineProperty(textarea, 'scrollHeight', { configurable: true, value: 80 });
    fireEvent.input(textarea);
    expect(textarea.style.height).toBe('80px');
  });
});
