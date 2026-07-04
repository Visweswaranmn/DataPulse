import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertOctagon, RefreshCw, Home } from 'lucide-react';

interface Props {
  children:  ReactNode;
  /** Optional custom fallback. Receives the error and a reset callback. */
  fallback?: (error: Error, reset: () => void) => ReactNode;
}

interface State {
  error: Error | null;
}

/**
 * Top-level error boundary — catches render/lifecycle errors anywhere below it
 * so a single component throwing doesn't white-screen the whole app.
 * Provides recover (reset), reload, and go-home actions.
 */
class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Surface to the console in dev; a real deployment would forward this to
    // Sentry/LogRocket here via a monitoring hook.
    // eslint-disable-next-line no-console
    console.error('[ErrorBoundary] Uncaught render error:', error, info.componentStack);
  }

  private reset = () => this.setState({ error: null });

  render() {
    const { error } = this.state;
    const { children, fallback } = this.props;

    if (!error) return children;
    if (fallback) return fallback(error, this.reset);

    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] px-6">
        <div className="card shadow-lift max-w-md w-full p-8 text-center">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-red-50 mb-5">
            <AlertOctagon className="w-7 h-7 text-red-600" strokeWidth={1.75} />
          </div>
          <h1 className="text-gray-900 font-semibold text-xl mb-1.5">Something broke</h1>
          <p className="text-gray-500 text-sm leading-relaxed mb-2">
            An unexpected error stopped this page from rendering. Your data is safe — try
            recovering, or reload the app.
          </p>
          {import.meta.env.DEV && (
            <pre className="text-left text-[11px] text-red-500 bg-red-50 border border-red-100 rounded-lg p-3 mb-4 overflow-auto max-h-32">
              {error.message}
            </pre>
          )}
          <div className="flex items-center justify-center gap-2.5 mt-6">
            <button onClick={this.reset} className="btn btn-sm btn-primary">
              <RefreshCw className="w-4 h-4" /> Try again
            </button>
            <button onClick={() => window.location.reload()} className="btn btn-sm btn-secondary">
              Reload
            </button>
            <button onClick={() => { window.location.href = '/dashboard'; }} className="btn btn-sm btn-ghost">
              <Home className="w-4 h-4" /> Home
            </button>
          </div>
        </div>
      </div>
    );
  }
}

export default ErrorBoundary;
