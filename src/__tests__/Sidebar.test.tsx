import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Sidebar } from '@/components/Sidebar';
import type { Chat } from '@/types';

const chats: Chat[] = [
  { id: 'one', title: 'First', createdAt: 1, updatedAt: 1, messages: [] },
  { id: 'two', title: 'Second', createdAt: 2, updatedAt: 2, messages: [] },
];

function props(overrides: Partial<Parameters<typeof Sidebar>[0]> = {}) {
  return {
    chats,
    activeChatId: 'one',
    sidebarOpen: true,
    onNewChat: vi.fn(),
    onSelect: vi.fn(),
    onDelete: vi.fn(),
    onRename: vi.fn(),
    onOpenSettings: vi.fn(),
    onToggle: vi.fn(),
    ...overrides,
  };
}

describe('Sidebar', () => {
  it('selects chats and invokes header and settings actions', () => {
    const properties = props();
    render(<Sidebar {...properties} />);
    expect(screen.getByRole('button', { name: 'First' })).toHaveAttribute('aria-current', 'page');
    fireEvent.click(screen.getByRole('button', { name: 'Second' }));
    expect(properties.onSelect).toHaveBeenCalledWith('two');
    fireEvent.click(screen.getByRole('button', { name: 'New chat in sidebar' }));
    expect(properties.onNewChat).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: 'Close chat history' }));
    expect(properties.onToggle).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    expect(properties.onOpenSettings).toHaveBeenCalledOnce();
  });

  it('shows an empty state and hides the closed sidebar', () => {
    render(<Sidebar {...props({ chats: [], sidebarOpen: false })} />);
    expect(screen.getByText('No conversations yet')).toBeInTheDocument();
    expect(screen.getByRole('complementary', { hidden: true })).toHaveClass('hidden');
  });

  it('renames a chat and supports cancel and blank validation', () => {
    const properties = props();
    render(<Sidebar {...properties} />);
    fireEvent.click(screen.getByRole('button', { name: 'Rename First' }));
    const input = screen.getByLabelText('Chat title');
    fireEvent.change(input, { target: { value: 'Renamed chat' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(properties.onRename).toHaveBeenCalledWith('one', 'Renamed chat');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Rename First' }));
    fireEvent.change(screen.getByLabelText('Chat title'), { target: { value: ' ' } });
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('requires confirmation before deleting', () => {
    const properties = props();
    render(<Sidebar {...properties} />);
    fireEvent.click(screen.getByRole('button', { name: 'Delete First' }));
    expect(screen.getByText(/will be permanently removed/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(properties.onDelete).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Delete First' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(properties.onDelete).toHaveBeenCalledWith('one');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('closes from the mobile backdrop', () => {
    const properties = props();
    const { container } = render(<Sidebar {...properties} />);
    const backdrop = container.querySelector('.fixed.inset-0.z-30');
    fireEvent.click(backdrop as Element);
    expect(properties.onToggle).toHaveBeenCalledOnce();
  });
});
