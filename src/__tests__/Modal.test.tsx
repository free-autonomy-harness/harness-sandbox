import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Modal } from '@/components/Modal';

describe('Modal', () => {
  it('focuses the first control, traps Tab and restores focus', () => {
    const outside = document.createElement('button');
    document.body.appendChild(outside);
    outside.focus();
    const { unmount } = render(
      <Modal onClose={vi.fn()} label="Example">
        <input aria-label="First" />
        <button>Last</button>
      </Modal>,
    );
    const first = screen.getByLabelText('First');
    const last = screen.getByText('Last');
    expect(first).toHaveFocus();
    last.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(first).toHaveFocus();
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(last).toHaveFocus();
    unmount();
    expect(outside).toHaveFocus();
    outside.remove();
  });

  it('closes on Escape using the latest handler', () => {
    const firstClose = vi.fn();
    const nextClose = vi.fn();
    const { rerender } = render(<Modal onClose={firstClose} label="Example"><button>Inside</button></Modal>);
    rerender(<Modal onClose={nextClose} label="Example"><button>Inside</button></Modal>);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(firstClose).not.toHaveBeenCalled();
    expect(nextClose).toHaveBeenCalledOnce();
  });

  it('closes from the backdrop only', () => {
    const onClose = vi.fn();
    const { container } = render(<Modal onClose={onClose} label="Example"><button>Inside</button></Modal>);
    fireEvent.click(screen.getByText('Inside'));
    expect(onClose).not.toHaveBeenCalled();
    const backdrop = container.querySelector('.absolute.inset-0');
    expect(backdrop).not.toBeNull();
    fireEvent.click(backdrop as Element);
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('keeps focus on a dialog with no focusable children', () => {
    render(<Modal onClose={vi.fn()} labelledBy="title"><h2 id="title">Information</h2></Modal>);
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveFocus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(dialog).toHaveFocus();
    fireEvent.keyDown(document, { key: 'ArrowDown' });
    expect(dialog).toHaveFocus();
  });
});
