'use client';

import { useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';

interface StarterChipProps {
  label: string;
  onSelect: (label: string) => void;
}

export function EmptyState({ onSelectStarter }: { onSelectStarter: (label: string) => void }) {
  const starters = [
    'Explain quantum computing in simple terms',
    'Write a Python script to scrape a website',
    'Summarize the key trends in AI for 2025',
    'Help me draft a professional email',
  ];

  return (
    <div className="flex flex-col items-center justify-center h-full text-center p-6">
      <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-accent-bg text-accent mb-4">
        <Sparkles className="w-7 h-7" />
      </div>
      <h2 className="text-xl font-semibold text-text mb-2">Start a new conversation</h2>
      <p className="text-text-secondary max-w-xs mb-8">
        Ask anything — get streaming answers, code, and analysis in real time.
      </p>
      <div className="flex flex-col sm:flex-row gap-3 w-full max-w-xs">
        {starters.map((label) => (
          <button
            key={label}
            type="button"
            onClick={() => onSelectStarter(label)}
            className={cn(
              'w-full sm:w-auto flex items-center justify-between gap-2 rounded-xl border border-border bg-surface px-4 py-3 text-left text-sm text-text hover:bg-surface-elev focus-visible:ring-2 focus-visible:ring-accent transition-colors',
            )}
          >
            <span className="truncate">{label}</span>
            <Sparkles className="w-4 h-4 shrink-0 opacity-50" />
          </button>
        ))}
      </div>
    </div>
  );
}
