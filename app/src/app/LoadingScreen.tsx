export function LoadingScreen() {
  return <div className="startup" role="status"><div className="startup-card"><span className="eyebrow">Nucleus / 3D viewer</span><div className="spinner" aria-hidden="true"/><h1>Loading model</h1><p className="muted">Connecting to the model service.</p></div></div>;
}
