import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    let readable = error.message || 'Erro inesperado na aplicação.';
    try {
      const parsed = JSON.parse(error.message);
      if (parsed && typeof parsed.error === 'string') {
        readable = `Permissão ou sincronização Firestore (${parsed.operationType || 'op'}): ${parsed.error}`;
      }
    } catch {
      // keep raw message
    }
    return { hasError: true, message: readable };
  }

  componentDidCatch(error: Error) {
    console.error('ARENA OS ErrorBoundary:', error);
  }

  handleReset = () => {
    this.setState({ hasError: false, message: '' });
    window.location.href = '/';
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0D0D0F] text-[#F4EFE6] flex items-center justify-center p-6">
          <div className="w-full max-w-lg bg-[#171619] border border-[#2A282D] rounded-2xl p-8 space-y-6">
            <div className="flex items-center gap-3 text-[#E11D48]">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h1 className="font-editorial text-xl font-bold text-[#F4EFE6]">
                Falha de Sincronização
              </h1>
            </div>
            <p className="text-sm text-[#8E8985] leading-relaxed break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={this.handleReset}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#FF4D2A] text-[#0D0D0F] font-semibold text-sm hover:brightness-110 transition whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-4 h-4 shrink-0" />
              <span>Recarregar Arena</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
