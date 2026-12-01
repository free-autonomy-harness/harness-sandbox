'use client';

import React, { Component, ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
  fallback?: React.ComponentType<{ error: Error; reset: () => void }>;
}

interface ErrorBoundaryState {
  error: Error | null;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  handleReset = () => {
    this.setState({ error: null });
  };

  render() {
    if (this.state.error) {
      const { fallback } = this.props;
      if (fallback) {
        return React.createElement(fallback, {
          error: this.state.error,
          reset: this.handleReset,
        });
      }
      return (
        <div role="alert" aria-live="polite" className="flex flex-col items-center justify-center p-4 text-center">
          <h3 className="text-base font-semibold text-error mb-2">
            Что-то пошло не так
          </h3>
          <p className="text-sm text-text-secondary mb-4">
            {this.state.error.message}
          </p>
          <button
            type="button"
            onClick={this.handleReset}
            className="px-4 py-2 rounded-lg border border-border bg-surface text-sm text-accent hover:bg-accent-hover hover:text-white transition-colors"
          >
            Попробовать снова
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
