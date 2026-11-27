import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { firebaseConfig } from '../firebase/config';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
  isQuotaExceeded: boolean;
  isDailyReadQuota: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    errorMessage: '',
    isQuotaExceeded: false,
    isDailyReadQuota: false,
  };

  public static getDerivedStateFromError(error: Error): State {
    const msg = error.message || 'An unexpected error occurred.';
    const isQuotaExceeded = msg.toLowerCase().includes('quota exceeded');
    const isDailyReadQuota = msg.includes(
      "Quota exceeded for quota metric 'Free daily read units per project (free tier database)'"
    );
    return {
      hasError: true,
      errorMessage: msg,
      isQuotaExceeded,
      isDailyReadQuota,
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught application error:', error, errorInfo);
  }

  private handleReset = () => {
    this.setState({
      hasError: false,
      errorMessage: '',
      isQuotaExceeded: false,
      isDailyReadQuota: false,
    });
    window.location.reload();
  };

  public render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    let parsedError = this.state.errorMessage;
    try {
      const json = JSON.parse(this.state.errorMessage);
      if (json && typeof json.error === 'string') {
        parsedError = `${json.operationType ? `[${json.operationType}] ` : ''}${json.error}`;
      }
    } catch {
      // keep raw message
    }

    const upgradeUrl = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/firestore/databases/${firebaseConfig.firestoreDatabaseId}/data?openUpgradeDialog=true`;

    return (
      <div className="min-h-screen bg-[#F7F8FA] bg-editorial-grid flex items-center justify-center p-6">
        <div className="max-w-lg w-full bg-white border border-slate-200/90 rounded-2xl p-8 shadow-sm">
          <div className="flex items-center gap-3 text-red-600 mb-4">
            <div className="w-9 h-9 rounded-xl bg-red-50 border border-red-100 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-4 h-4 shrink-0" />
            </div>
            <h1 className="text-lg font-semibold text-slate-900">
              {this.state.isQuotaExceeded ? 'Firestore Quota Reached' : 'Application Error'}
            </h1>
          </div>

          <p className="text-sm text-slate-600 leading-relaxed mb-4">
            {this.state.isQuotaExceeded
              ? 'Your Firestore free-tier daily quota has been exceeded. Quota resets tomorrow, or you can review plan details in the Firebase Console.'
              : 'Something interrupted the database connection or request.'}
          </p>

          <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3.5 mb-6 text-xs font-mono text-slate-700 break-words">
            {parsedError}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={this.handleReset}
              className="h-10 inline-flex items-center gap-2 px-5 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-4 h-4" />
              Reload Application
            </button>

            {this.state.isDailyReadQuota && (
              <a
                href={upgradeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="h-10 inline-flex items-center px-4 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors whitespace-nowrap shrink-0"
              >
                Open Firebase Console
              </a>
            )}
          </div>
        </div>
      </div>
    );
  }
}
