'use client';

import { useCallback, useState } from 'react';
import { Plus, Trash2, Pencil, Check, X, ChevronRight } from 'lucide-react';
import { Button } from '@/components/Button';
import { cn } from '@/lib/utils';

interface SidebarProps {
  chats: any[];
  activeChatId: string | null;
  sidebarOpen: boolean;
  onNewChat: () => void;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
  onRename: (id: string, title: string) => void;
  onOpenSettings: () => void;
  onToggle: () => void;
}

interface RenameDialogProps {
  open: boolean;
  chatId: string;
  currentTitle: string;
  onSave: (id: string, title: string) => void;
  onClose: () => void;
}

function RenameDialog({ open, chatId, currentTitle, onSave, onClose }: RenameDialogProps) {
  const [value, setValue] = useState(currentTitle);
  const [confirm, setConfirm] = useState(false);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center" role="dialog" aria-modal="true" aria-label="Rename chat">
      <div className="fixed inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-md rounded-2xl border border-border bg-surface-elev shadow-lg p-6">
        <h3 className="mb-3 text-base font-semibold text-text">Rename chat</h3>
        <input
          autoFocus
          className="w-full mb-4 rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text focus-visible:ring-2 focus-visible:ring-accent"
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
        <div className="flex justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" size="sm" disabled={!value.trim()} onClick={() => onSave(chatId, value.trim())}>
            Save
          </Button>
        </div>
      </div>
    </div>
  );
}

interface DeleteConfirmProps {
  open: boolean;
  chatId: string;
  onConfirm: (id: string) => void;
  onClose: () => void;
}

function DeleteConfirm({ open, chatId, onConfirm, onClose }: DeleteConfirmProps) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center" role="dialog" aria-modal="true" aria-label="Delete chat">
      <div className="fixed inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-md rounded-2xl border border-border bg-surface-elev shadow-lg p-6">
        <h3 className="mb-3 text-base font-semibold text-text">Delete this chat?</h3>
        <p className="mb-5 text-sm text-text-secondary">This cannot be undone.</p>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="danger" size="sm" onClick={() => onConfirm(chatId)}>
            Delete
          </Button>
        </div>
      </div>
    </div>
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
  const [renaming, setRenaming] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);

  const handleDelete = useCallback(
    (id: string) => {
      if (window.confirm('Delete this chat? This cannot be undone.')) {
        onDelete(id);
      }
    },
    [onDelete],
  );

  return (
    <aside
      className={cn(
        'fixed inset-y-0 left-0 z-40 flex flex-col border-r border-border bg-surface shadow-sm transition-transform duration-300',
        sidebarOpen ? 'translate-x-0' : '-translate-x-full',
        'md:relative md:translate-x-0 md:w-72 md:shadow-none md:border-r md:border-b md:border-t md:border-l-0 md:rounded-none',
      )}
      aria-label="Chat history"
    >
      <div className="flex items-center justify-between h-14 px-4 border-b border-border bg-surface">
        <h2 className="text-sm font-semibold text-text">Chats</h2>
        <Button variant="ghost" size="sm" onClick={onNewChat} aria-label="New chat">
          <Plus className="w-4 h-4" />
        </Button>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-1">
        {chats.length === 0 ? (
          <div className="text-xs text-text-muted text-center py-8">No conversations yet</div>
        ) : (
          chats.map((chat) => {
            const active = chat.id === activeChatId;
            const renamingThis = renaming === chat.id;
            return (
              <div key={chat.id} className="relative group">
                {!renamingThis ? (
                  <button
                    type="button"
                    onClick={() => onSelect(chat.id)}
                    className={cn(
                      'w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors',
                      active
                        ? 'bg-accent text-white'
                        : 'text-text-secondary hover:bg-surface hover:text-text',
                    )}
                  >
                    <div className="flex-1 truncate">{chat.title}</div>
                    <ChevronRight className="w-3 h-3 shrink-0 opacity-0 group-hover:opacity-100" />
                  </button>
                ) : null}

                {renamingThis && (
                  <div className="flex gap-2">
                    <input
                      autoFocus
                      defaultValue={chat.title}
                      className="flex-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text focus-visible:ring-2 focus-visible:ring-accent"
                    />
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setRenaming(null)}
                      aria-label="Cancel rename"
                    >
                      <X className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                )}

                <div className="absolute inset-0 flex items-end justify-end pr-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      setRenaming(chat.id);
                    }}
                    aria-label="Rename"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDelete(chat.id);
                    }}
                    aria-label="Delete"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className="h-10 border-t border-border bg-surface flex items-center justify-center px-4 text-xs text-text-secondary">
        Settings
      </div>
    </aside>
  );
}
