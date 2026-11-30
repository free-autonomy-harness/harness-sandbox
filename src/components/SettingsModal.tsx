'use client';

import { useEffect, useRef, useState } from 'react';
import { Sun, Moon, Monitor, Smartphone, Info, SlidersHorizontal } from 'lucide-react';
import { Button } from '@/components/Button';
import { cn } from '@/lib/utils';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  theme: 'light' | 'dark' | 'system';
  onThemeChange: (theme: 'light' | 'dark' | 'system') => void;
  systemPrompt: string;
  onSystemPromptChange: (value: string) => void;
  temperature: number;
  onTemperatureChange: (value: number) => void;
}

export function SettingsModal({
  open,
  onClose,
  theme,
  onThemeChange,
  systemPrompt,
  onSystemPromptChange,
  temperature,
  onTemperatureChange,
}: SettingsModalProps) {
  if (!open) return null;

  const backdropRef = useRef<HTMLDivElement>(null);

  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') onClose();
  };

  useEffect(() => {
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleBackdropClick = (e: React.MouseEvent) => {
    if (e.target === backdropRef.current) onClose();
  };

  return (
    <div
      ref={backdropRef}
      onClick={handleBackdropClick}
      className="fixed inset-0 z-50 flex items-center justify-center"
      aria-modal="true"
      role="dialog"
      aria-labelledby="settings-title"
    >
      <div className="fixed inset-0 bg-black/40 backdrop-blur-sm" />
      <div className="relative flex w-full max-w-md flex-col rounded-2xl border border-border bg-surface-elev shadow-lg p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 id="settings-title" className="text-base font-semibold text-text">
            Settings
          </h3>
          <Button variant="ghost" size="sm" onClick={onClose} aria-label="Close settings">
            <Smartphone className="w-4 h-4" />{" "}
          </Button>
        </div>

        <div className="space-y-5">
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm text-text-secondary">Theme</span>
            </div>
            <div className="flex gap-2">
              {(['system', 'light', 'dark'] as const).map((value) => {
                const label = value === 'system' ? 'System' : value === 'light' ? 'Light' : 'Dark';
                const icon = value === 'system' ? <Monitor className="w-4 h-4" /> : value === 'light' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />;
                return (
                  <Button
                    key={value}
                    variant="ghost"
                    size="sm"
                    onClick={() => onThemeChange(value)}
                    className={cn(
                      'flex-1 flex items-center justify-between px-2',
                      theme === value ? 'bg-accent text-white border-accent' : '',
                    )}
                  >
                    <span className="flex items-center gap-2">
                      {icon}
                      <span className="hidden sm:inline">{label}</span>
                    </span>
                  </Button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="flex items-center gap-2 mb-2 text-sm font-medium text-text-secondary">
              <Info className="w-3.5 h-3.5" /> API configuration
            </label>
            <p className="text-xs text-text-muted">
              The API key is kept server-side (your proxy/route handler) and is never stored in this
              client. Configure it on the server and point the client at your proxy via VITE_API_URL.
            </p>
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-text-secondary">
              System prompt
            </label>
            <textarea
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text placeholder:text-text-muted focus-visible:ring-2 focus-visible:ring-accent"
              rows={4}
              placeholder="e.g. You are a concise, helpful coding assistant."
              value={systemPrompt}
              onChange={(e) => onSystemPromptChange(e.target.value)}
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-text-secondary">
              Temperature
            </label>
            <div className="flex items-center gap-3">
              <input
                type="range"
                min="0"
                max="1"
                step="0.1"
                value={temperature}
                onChange={(e) => onTemperatureChange(parseFloat(e.target.value))}
                className="flex-1 h-1 bg-surface rounded-lg accent-accent appearance-none cursor-pointer"
              />
              <span className="text-xs text-text-muted w-12">{temperature.toFixed(1)}</span>
            </div>
          </div>
        </div>

        <div className="mt-6 flex justify-end">
          <Button variant="primary" onClick={onClose}>
            Done
          </Button>
        </div>
      </div>
    </div>
  );
}
