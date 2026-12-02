import { Sparkles } from 'lucide-react';

const starters = [
  'Explain quantum computing in simple terms',
  'Write a Python script to scrape a website',
  'Summarize the key trends in AI for 2025',
  'Help me draft a professional email',
];

export function EmptyState({ onSelectStarter }: { onSelectStarter: (label: string) => void }) {
  return (
    <div className="mx-auto flex min-h-full w-full max-w-2xl flex-col items-center justify-center p-4 text-center sm:p-6">
      <div className="mb-4 inline-flex h-14 w-14 items-center justify-center rounded-full bg-accent-bg text-accent">
        <Sparkles className="h-7 w-7" aria-hidden="true" />
      </div>
      <h2 className="mb-2 text-xl font-semibold text-text">Start a new conversation</h2>
      <p className="mb-8 max-w-md text-text-secondary">
        Ask anything — get streaming answers, code, and analysis in real time.
      </p>
      <div className="grid w-full gap-3 sm:grid-cols-2">
        {starters.map((label) => (
          <button
            key={label}
            type="button"
            onClick={() => onSelectStarter(label)}
            className="flex min-h-14 items-center justify-between gap-2 rounded-xl border border-border bg-surface px-4 py-3 text-left text-sm text-text transition-colors hover:bg-surface-elev focus-visible:ring-2 focus-visible:ring-accent"
          >
            <span>{label}</span>
            <Sparkles className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
          </button>
        ))}
      </div>
    </div>
  );
}
