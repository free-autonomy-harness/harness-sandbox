import { Monitor, Moon, SlidersHorizontal, Sun, X } from 'lucide-react';
import { Button } from '@/components/Button';
import { Modal } from '@/components/Modal';
import { cn } from '@/lib/utils';
import type { Theme } from '@/types';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  theme: Theme;
  onThemeChange: (theme: Theme) => void;
  systemPrompt: string;
  onSystemPromptChange: (value: string) => void;
  temperature: number;
  onTemperatureChange: (value: number) => void;
  model: string;
  onModelChange: (value: string) => void;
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
  model,
  onModelChange,
}: SettingsModalProps) {
  if (!open) return null;

  return (
    <Modal onClose={onClose} labelledBy="settings-title">
      <div className="mb-5 flex items-center justify-between">
        <h2 id="settings-title" className="flex items-center gap-2 text-base font-semibold">
          <SlidersHorizontal className="h-4 w-4" aria-hidden="true" /> Settings
        </h2>
        <Button variant="ghost" size="sm" onClick={onClose} aria-label="Close settings">
          <X className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>

      <div className="space-y-5">
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-text-secondary">Theme</legend>
          <div className="flex gap-2">
            {(['system', 'light', 'dark'] as const).map((value) => {
              const label = value.charAt(0).toUpperCase() + value.slice(1);
              const Icon = value === 'system' ? Monitor : value === 'light' ? Sun : Moon;
              return (
                <Button
                  key={value}
                  variant="ghost"
                  size="sm"
                  aria-pressed={theme === value}
                  onClick={() => onThemeChange(value)}
                  className={cn('flex-1', theme === value ? 'border-accent bg-accent-bg text-accent' : '')}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span>{label}</span>
                </Button>
              );
            })}
          </div>
        </fieldset>

        <div>
          <label htmlFor="model-name" className="mb-2 block text-sm font-medium text-text-secondary">
            Model
          </label>
          <input
            id="model-name"
            className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text focus-visible:ring-2 focus-visible:ring-accent"
            value={model}
            onChange={(event) => onModelChange(event.target.value)}
            autoComplete="off"
            spellCheck={false}
          />
          <p className="mt-1 text-xs text-text-muted">The model name is forwarded to the server-side provider.</p>
        </div>

        <div>
          <label htmlFor="system-prompt" className="mb-2 block text-sm font-medium text-text-secondary">
            System prompt
          </label>
          <textarea
            id="system-prompt"
            className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text placeholder:text-text-muted focus-visible:ring-2 focus-visible:ring-accent"
            rows={4}
            placeholder="You are a concise, helpful assistant."
            value={systemPrompt}
            onChange={(event) => onSystemPromptChange(event.target.value)}
          />
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <label htmlFor="temperature" className="text-sm font-medium text-text-secondary">Temperature</label>
            <output htmlFor="temperature" className="text-xs text-text-muted">{temperature.toFixed(1)}</output>
          </div>
          <input
            id="temperature"
            type="range"
            min="0"
            max="2"
            step="0.1"
            value={temperature}
            onChange={(event) => onTemperatureChange(Number(event.target.value))}
            className="h-2 w-full cursor-pointer accent-accent-fill"
          />
        </div>

        <p className="rounded-lg bg-surface p-3 text-xs text-text-secondary">
          Provider credentials stay on the server. This browser only calls the same-origin chat endpoint.
        </p>
      </div>

      <div className="mt-6 flex justify-end">
        <Button variant="primary" onClick={onClose}>Done</Button>
      </div>
    </Modal>
  );
}
