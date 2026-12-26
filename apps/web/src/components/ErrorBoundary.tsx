import { AlertTriangle, RotateCcw } from 'lucide-react';
import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  readonly children: ReactNode;
}

interface ErrorBoundaryState {
  readonly hasError: boolean;
  readonly referenceId: string | null;
}

function generateErrorReferenceId(): string {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
    return `ERR-${globalThis.crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  }
  const timestampPart = Date.now().toString(36).toUpperCase();
  const randomPart = Math.floor(Math.random() * 0xffff)
    .toString(16)
    .padStart(4, '0')
    .toUpperCase();
  return `ERR-${timestampPart}-${randomPart}`;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  override state: ErrorBoundaryState = {
    hasError: false,
    referenceId: null,
  };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return {
      hasError: true,
      referenceId: generateErrorReferenceId(),
    };
  }

  override componentDidCatch(_error: Error, _errorInfo: ErrorInfo): void {
    // Deliberately avoid rendering or leaking componentStack / potential PHI in the UI.
    // Server-side structured logging will capture referenceId once error telemetry is wired.
    console.error('[VitalCare] Unhandled UI boundary error', {
      referenceId: this.state.referenceId,
    });
  }

  private readonly handleReload = (): void => {
    window.location.reload();
  };

  private readonly handleReset = (): void => {
    this.setState({ hasError: false, referenceId: null });
  };

  override render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <div className="op-card w-full max-w-md border-rose-200">
          <div className="op-card-header bg-rose-50">
            <div className="flex items-center gap-2 text-rose-800">
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <h1 className="text-sm font-semibold">Workbench Display Error</h1>
            </div>
            <span className="op-badge-rose tabular-nums">{this.state.referenceId}</span>
          </div>
          <div className="op-card-body space-y-4">
            <p className="text-sm text-slate-700">
              An unexpected error interrupted this screen. No patient or billing data was stored in the browser.
            </p>
            <div className="rounded border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
              <span className="font-medium text-slate-800">Error Reference ID:</span>{' '}
              <code className="tabular-nums font-mono text-slate-900">{this.state.referenceId}</code>
            </div>
            <p className="text-xs text-slate-500">
              Share this reference ID with the clinic administrator if the issue repeats.
            </p>
            <div className="flex items-center gap-2 pt-1">
              <button type="button" onClick={this.handleReload} className="op-btn-primary">
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Reload Workbench
              </button>
              <button type="button" onClick={this.handleReset} className="op-btn-secondary">
                Try Again
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }
}
