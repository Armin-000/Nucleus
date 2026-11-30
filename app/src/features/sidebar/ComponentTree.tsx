import { useEffect, useRef, type CSSProperties } from 'react';
import { displayLabel } from './labels';
import type { ComponentNode } from '../../engine/ModelComponentRegistry';
import type { ViewerController } from '../../engine/ViewerController';
import { useViewerStore } from '../../state/viewerStore';
function matches(node: ComponentNode, query: string): boolean { return displayLabel(node.label).toLowerCase().includes(query) || node.label.toLowerCase().includes(query) || node.children.some(child => matches(child, query)); }
function TreeItem({ node, controller, query, depth = 0 }: { node: ComponentNode; controller: ViewerController; query: string; depth?: number }) {
  const { expandedIds, selectedId, hidden, variants, toggleExpanded, toggleVisibility } = useViewerStore();
  const expanded = !!query || expandedIds.includes(node.id);
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => { if (selectedId === node.id) row.current?.scrollIntoView({ block: 'nearest', behavior: 'auto' }); }, [selectedId, node.id]);
  const registry = controller.loaded.registry;
  const inactive = controller.groups.some(group => group.options.some(option => option.id !== variants[group.id] && registry.getBranchIds(option.id).includes(node.id)));
  const branchHidden = Object.entries(hidden).some(([id, isHidden]) => isHidden && registry.getBranchIds(id).includes(node.id));
  const ownHidden = !!hidden[node.id];
  const ancestorHidden = Object.entries(hidden).some(([id, isHidden]) => id !== node.id && isHidden && registry.getBranchIds(id).includes(node.id));
  return <li><div ref={row} style={{ '--tree-depth': Math.min(depth, 4) } as CSSProperties} className={`tree-row ${selectedId === node.id ? 'selected' : ''} ${inactive || branchHidden ? 'inactive' : ''} ${depth === 0 ? 'tree-root' : ''}`}>
    {node.children.length ? <button className="icon chevron" aria-label={`${expanded ? 'Collapse' : 'Expand'} ${node.label}`} aria-expanded={expanded} disabled={!!query} onClick={() => toggleExpanded(node.id)}><svg viewBox="0 0 24 24" style={{ transform: expanded ? 'rotate(90deg)' : undefined }}><path d="m9 6 6 6-6 6"/></svg></button> : <span className="tree-indent"/>}
    <button className="tree-label" disabled={inactive || branchHidden} title={node.label} aria-pressed={selectedId === node.id} onClick={() => controller.select(node.id)}><span className="tree-label-text">{displayLabel(node.label)}</span>{node.documents?.length ? <span className="doc-count" title={`${node.documents.length} documents`}>{node.documents.length}</span> : null}</button>
    <button className="icon eye" disabled={inactive || ancestorHidden} aria-label={`${ownHidden ? 'Show' : 'Hide'} ${node.label}`} aria-pressed={!ownHidden && !inactive} onClick={() => toggleVisibility(node.id, registry)}><svg viewBox="0 0 24 24">{ownHidden || inactive ? <><path d="m3 3 18 18M10 10a3 3 0 0 0 4 4M2 12s4-7 10-7c6 0 10 7 10 7a18 18 0 0 1-3 3M5 8a18 18 0 0 0-3 4s4 7 10 7c2 0 4-.7 5-1.5"/></> : <><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></>}</svg></button>
  </div>{expanded && node.children.length > 0 && <ul className="tree-children">{node.children.filter(child => !query || matches(child, query) || displayLabel(node.label).toLowerCase().includes(query)).map(child => <TreeItem key={child.id} node={child} controller={controller} query={query} depth={depth + 1}/>)}</ul>}</li>;
}
export function ComponentTree({ controller, query }: { controller: ViewerController; query: string }) {
  const term = query.trim().toLowerCase();
  const nodes = controller.loaded.registry.hierarchy.nodes.filter(node => !term || matches(node, term));
  return nodes.length ? <ul className="tree">{nodes.map(node => <TreeItem key={node.id} node={node} controller={controller} query={term}/>)}</ul> : <p className="empty-tree">No matching components.</p>;
}
