import React, { Component, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
  fallback?: React.ComponentType<{ error: Error; reset: () => void }>;
}

interface ErrorBoundaryState {
  error: Error | null;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  handleReset = () => {
    this.setState({ error: null });
  };

  render() {
    if (this.state.error) {
      const Fallback = this.props.fallback;
      if (Fallback) return <Fallback error={this.state.error} reset={this.handleReset} />;
      return (
        <main role="alert" aria-live="assertive" className="flex min-h-dvh flex-col items-center justify-center bg-bg p-6 text-center text-text">
          <h1 className="mb-2 text-xl font-semibold text-error">Something went wrong</h1>
          <p className="mb-5 max-w-lg text-sm text-text-secondary">{this.state.error.message}</p>
          <button
            type="button"
            onClick={this.handleReset}
            className="rounded-lg bg-accent-fill px-4 py-2 text-sm text-white hover:bg-accent-fill-hover focus-visible:ring-2 focus-visible:ring-accent"
          >
            Try again
          </button>
        </main>
      );
    }
    return this.props.children;
  }
}
