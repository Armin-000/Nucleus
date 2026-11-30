import { displayLabel } from '../sidebar/labels';
import { useEffect } from 'react';
import type { ViewerController } from '../../engine/ViewerController';
import { useViewerStore } from '../../state/viewerStore';
export function ComponentDetailsDialog({ controller }: { controller: ViewerController }) {
  const id = useViewerStore(state => state.selectedId);
  const registry = controller.loaded.registry;
  const node = id ? registry.getNode(id) : null;
  useEffect(() => {
    if (!id) return;
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') controller.select(null); };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [controller, id]);
  if (!node) return null;
  return <section className="details" aria-labelledby="component-title"><div className="section-heading"><div><h2 id="component-title">{displayLabel(node.label)}</h2></div><button className="icon" aria-label="Close details" onClick={() => controller.select(null)}>&#215;</button></div>{node.description && <p>{node.description}</p>}{!node.description && !node.documents?.length && <p>No additional information published.</p>}{!!node.documents?.length && <div className="documents"><h3>Documents</h3>{node.documents.map(doc => <a key={doc.url} href={doc.url} target="_blank" rel="noopener noreferrer"><span>{doc.label}</span><small>{doc.mimeType === 'application/pdf' ? 'PDF' : 'Open file'} &#8599;</small></a>)}</div>}</section>;
}
