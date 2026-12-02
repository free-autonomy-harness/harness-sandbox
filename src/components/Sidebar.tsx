import { useState, type FormEvent } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import { Button } from '@/components/Button';
import { Modal } from '@/components/Modal';
import { cn } from '@/lib/utils';
import type { Chat } from '@/types';

interface SidebarProps {
  chats: Chat[];
  activeChatId: string | null;
  sidebarOpen: boolean;
  onNewChat: () => void;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
  onRename: (id: string, title: string) => void;
  onOpenSettings: () => void;
  onToggle: () => void;
}

function RenameDialog({ chat, onSave, onClose }: {
  chat: Chat;
  onSave: (id: string, title: string) => void;
  onClose: () => void;
}) {
  const [value, setValue] = useState(chat.title);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (value.trim()) onSave(chat.id, value.trim());
  };
  return (
    <Modal onClose={onClose} labelledBy="rename-title">
      <form onSubmit={submit}>
        <h2 id="rename-title" className="mb-4 text-base font-semibold">Rename chat</h2>
        <label htmlFor="chat-title" className="sr-only">Chat title</label>
        <input
          id="chat-title"
          className="mb-4 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text focus-visible:ring-2 focus-visible:ring-accent"
          value={value}
          onChange={(event) => setValue(event.target.value)}
        />
        <div className="flex justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" size="sm" disabled={!value.trim()}>Save</Button>
        </div>
      </form>
    </Modal>
  );
}

function DeleteConfirm({ chat, onConfirm, onClose }: {
  chat: Chat;
  onConfirm: (id: string) => void;
  onClose: () => void;
}) {
  return (
    <Modal onClose={onClose} labelledBy="delete-title">
      <h2 id="delete-title" className="mb-3 text-base font-semibold">Delete this chat?</h2>
      <p className="mb-5 text-sm text-text-secondary">“{chat.title}” will be permanently removed.</p>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={onClose}>Cancel</Button>
        <Button variant="danger" size="sm" onClick={() => onConfirm(chat.id)}>Delete</Button>
      </div>
    </Modal>
  );
}

export function Sidebar({
  chats,
  activeChatId,
  sidebarOpen,
  onNewChat,
  onSelect,
  onDelete,
  onRename,
  onOpenSettings,
  onToggle,
}: SidebarProps) {
  const [renaming, setRenaming] = useState<Chat | null>(null);
  const [deleting, setDeleting] = useState<Chat | null>(null);

  const saveRename = (id: string, title: string) => {
    onRename(id, title);
    setRenaming(null);
  };
  const confirmDelete = (id: string) => {
    onDelete(id);
    setDeleting(null);
  };

  return (
    <>
      {sidebarOpen && (
        <div className="fixed inset-0 z-30 bg-black/60 backdrop-blur-sm md:hidden" onClick={onToggle} aria-hidden="true" />
      )}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 w-[min(20rem,85vw)] flex-col border-r border-border bg-surface shadow-lg',
          'md:relative md:z-auto md:h-full md:w-72 md:shrink-0 md:shadow-none',
          sidebarOpen ? 'flex' : 'hidden',
        )}
        aria-label="Chat history"
      >
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-border px-3">
          <h2 className="px-1 text-sm font-semibold">Chats</h2>
          <div className="flex gap-1">
            <Button variant="ghost" size="sm" onClick={onNewChat} aria-label="New chat in sidebar">
              <Plus className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Button variant="ghost" size="sm" onClick={onToggle} aria-label="Close chat history">
              <X className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3">
          {chats.length === 0 ? (
            <p className="py-8 text-center text-xs text-text-muted">No conversations yet</p>
          ) : (
            <ul className="space-y-1">
              {chats.map((chat) => {
                const active = chat.id === activeChatId;
                return (
                  <li key={chat.id} className={cn('group flex items-center rounded-lg', active ? 'bg-accent-fill text-white' : 'text-text-secondary hover:bg-surface-elev')}>
                    <button
                      type="button"
                      onClick={() => onSelect(chat.id)}
                      className="min-w-0 flex-1 truncate rounded-lg px-3 py-2.5 text-left text-sm"
                      aria-current={active ? 'page' : undefined}
                      title={chat.title}
                    >
                      {chat.title}
                    </button>
                    <div className="flex pr-1 md:opacity-0 md:transition-opacity md:group-focus-within:opacity-100 md:group-hover:opacity-100">
                      <Button
                        variant="ghost"
                        size="sm"
                        className={cn('min-h-8 border-transparent px-2', active ? 'text-white hover:bg-white/10 hover:text-white' : '')}
                        onClick={() => setRenaming(chat)}
                        aria-label={`Rename ${chat.title}`}
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className={cn('min-h-8 border-transparent px-2', active ? 'text-white hover:bg-white/10 hover:text-white' : '')}
                        onClick={() => setDeleting(chat)}
                        aria-label={`Delete ${chat.title}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <div className="shrink-0 border-t border-border p-3">
          <Button variant="ghost" size="sm" className="w-full justify-start" onClick={onOpenSettings}>
            Settings
          </Button>
        </div>
      </aside>

      {renaming && <RenameDialog chat={renaming} onSave={saveRename} onClose={() => setRenaming(null)} />}
      {deleting && <DeleteConfirm chat={deleting} onConfirm={confirmDelete} onClose={() => setDeleting(null)} />}
    </>
  );
}
