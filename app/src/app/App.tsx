import { useCallback, useEffect, useState } from 'react';
import type { ViewerController } from '../engine/ViewerController';
import { useViewerStore } from '../state/viewerStore';
import { ViewerCanvas } from './ViewerCanvas';
import { LoadingScreen } from './LoadingScreen';
import { ViewerError, ViewerErrorBoundary } from './ViewerError';
import { ModelSidebar } from '../features/sidebar/ModelSidebar';
import { ComponentDetailsDialog } from '../features/details/ComponentDetailsDialog';
import { ViewerHeader, ViewerToolbar } from '../features/toolbar/ViewerToolbar';
export function App() {
  const [controller, setController] = useState<ViewerController | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [sidebar, setSidebar] = useState(() => window.matchMedia('(min-width: 761px)').matches);
  const theme = useViewerStore(state => state.theme);
  const onReady = useCallback((next: ViewerController) => setController(next), []);
  const onError = useCallback((message: string) => { setError(message); setController(null); }, []);
  useEffect(() => {
    if (controller || error) return;
    const timer = window.setTimeout(() => onError("The viewer did not start in time. Check WebGL 2 support and Laravel availability."), 90_000);
    return () => window.clearTimeout(timer);
  }, [controller, error, onError, attempt]);
  const retry = () => { setError(null); setController(null); setAttempt(value => value + 1); };
  return <main className="viewer-shell" data-theme={theme}>
    {controller && !error && <ViewerHeader controller={controller} sidebarOpen={sidebar} onToggleSidebar={() => setSidebar(value => !value)}/>}
    <div className="viewer-workspace">
    {controller && !error && <ModelSidebar controller={controller} open={sidebar}/>}
    {controller && !error && sidebar && <button className="sidebar-backdrop" aria-label="Close components" onClick={() => setSidebar(false)} tabIndex={-1}/>}
    <div className="viewport">
      {!error && <ViewerErrorBoundary key={attempt} onError={onError}><div className="canvas"><ViewerCanvas onReady={onReady} onError={onError}/></div></ViewerErrorBoundary>}
      {controller && !error && <><ViewerToolbar controller={controller}/><ComponentDetailsDialog controller={controller}/></>}
    </div>
    </div>
    {error ? <ViewerError message={error} onRetry={retry}/> : !controller ? <LoadingScreen/> : null}
  </main>;
}
