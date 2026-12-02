import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Button } from '@/components/Button';
import { EmptyState } from '@/components/EmptyState';
import { ScrollToBottom } from '@/components/ScrollToBottom';

describe('Button', () => {
  it('defaults to a non-submit button and applies variants', () => {
    render(<Button variant="danger" size="lg">Delete</Button>);
    const button = screen.getByRole('button', { name: 'Delete' });
    expect(button).toHaveAttribute('type', 'button');
    expect(button).toHaveClass('min-h-11', 'text-error');
  });

  it('handles clicks and supports submit and disabled states', () => {
    const onClick = vi.fn();
    const { rerender } = render(<Button onClick={onClick}>Action</Button>);
    fireEvent.click(screen.getByText('Action'));
    expect(onClick).toHaveBeenCalledOnce();
    rerender(<Button disabled onClick={onClick}>Action</Button>);
    expect(screen.getByText('Action')).toBeDisabled();
    fireEvent.click(screen.getByText('Action'));
    expect(onClick).toHaveBeenCalledOnce();
    rerender(<Button type="submit" variant="success" size="sm">Action</Button>);
    expect(screen.getByText('Action')).toHaveAttribute('type', 'submit');
  });
});

describe('EmptyState', () => {
  it('renders all starters and forwards the selected prompt', () => {
    const onSelectStarter = vi.fn();
    render(<EmptyState onSelectStarter={onSelectStarter} />);
    expect(screen.getByText('Start a new conversation')).toBeInTheDocument();
    expect(screen.getAllByRole('button')).toHaveLength(4);
    fireEvent.click(screen.getByRole('button', { name: /Explain quantum computing/ }));
    expect(onSelectStarter).toHaveBeenCalledWith('Explain quantum computing in simple terms');
  });
});

describe('ScrollToBottom', () => {
  it('renders nothing while hidden', () => {
    const { container } = render(<ScrollToBottom visible={false} onClick={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('is a keyboard-accessible native button', () => {
    const onClick = vi.fn();
    render(<ScrollToBottom visible onClick={onClick} />);
    const button = screen.getByRole('button', { name: 'Scroll to bottom' });
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledOnce();
  });
});
