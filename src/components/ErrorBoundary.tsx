import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected UI error occurred.',
    };
  }

  componentDidCatch(error: Error): void {
    console.error('BriefReady ErrorBoundary caught error:', error);
  }

  handleRecover = () => {
    try {
      localStorage.removeItem('briefready_round3_state_v1');
      localStorage.removeItem('briefready_round2_state_v1');
    } catch {
      // ignore storage errors
    }
    if (window.location.hash) {
      window.location.hash = '';
    }
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white rounded-2xl border border-rose-200 shadow-sm p-6 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6 text-rose-600" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900">Something went wrong</h1>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                BriefReady caught an unexpected error so the page doesn&apos;t hang. Your saved
                state can be safely cleared to recover.
              </p>
              <p className="mt-2 font-mono text-[11px] text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-2 break-words">
                {this.state.message}
              </p>
            </div>
            <button
              type="button"
              onClick={this.handleRecover}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl bg-ink-900 hover:bg-slate-800 text-white"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              Reset Local Draft &amp; Reload
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
