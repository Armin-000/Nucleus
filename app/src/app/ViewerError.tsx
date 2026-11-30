import { Component, type ReactNode } from 'react';
export function ViewerError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return <div className="startup" role="alert"><div className="startup-card"><span className="eyebrow">Nucleus / 3D viewer</span><h1>Viewer could not start</h1><p>{message}</p><p className="muted">Check the browser console for details. Verify graphics acceleration or the Laravel API, depending on the error.</p><div className="error-actions"><button className="primary" onClick={onRetry}>Try again</button><button className="primary" onClick={async () => { try { await globalThis.caches?.delete("nucleus-glb-v1"); } finally { onRetry(); } }}>Clear model cache</button></div></div></div>;
}
export class ViewerErrorBoundary extends Component<{ children: ReactNode; onError: (message: string) => void }, { message: string | null }> {
  state = { message: null as string | null };
  static getDerivedStateFromError(error: Error) { return { message: error.message }; }
  componentDidCatch(error: Error) { this.props.onError(error.message); }
  render() { return this.state.message ? null : this.props.children; }
}
