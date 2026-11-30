import { useState } from 'react';
import type { ViewerController } from '../../engine/ViewerController';
import type { ComponentNode } from '../../engine/ModelComponentRegistry';
import { useViewerStore } from '../../state/viewerStore';
import { ComponentTree } from './ComponentTree';
import { ColorSelector } from './ColorSelector';
import { displayLabel, optionLabel } from './labels';

function branchIds(nodes: ComponentNode[]): string[] {
  return nodes.flatMap(node => node.children.length ? [node.id, ...branchIds(node.children)] : []);
}

export function ModelSidebar({ controller, open }: { controller: ViewerController; open: boolean }) {
  const variants = useViewerStore(state => state.variants);
  const chooseVariant = useViewerStore(state => state.chooseVariant);
  const setExpandedIds = useViewerStore(state => state.setExpandedIds);
  const [query, setQuery] = useState('');
  const { model, registry } = controller.loaded;
  const searching = Boolean(query.trim());
  return <aside id="model-sidebar" className={`sidebar ${open ? 'sidebar-open' : ''}`} aria-label="Model components" inert={!open}>
    <div className="sidebar-content">
      {(model.description || controller.groups.length > 0 || controller.colors.available) && <section className="sidebar-section configuration" aria-label="Configuration">
        <h2>Configuration</h2>
        {model.description && <p className="model-description">{model.description}</p>}
        {controller.colors.available && <ColorSelector/>}
        {controller.groups.map(group => <fieldset className="variant-group" key={group.id}>
          <legend>{displayLabel(group.label)}</legend>
          <div className="variant-options">{group.options.map(option => <button key={option.id} title={option.label} aria-pressed={variants[group.id] === option.id} className={variants[group.id] === option.id ? 'active' : ''} onClick={() => chooseVariant(group, option.id, registry)}>{optionLabel(option.label, group.label)}</button>)}</div>
        </fieldset>)}
      </section>}
      <section className="hierarchy" aria-label="Components">
        <div className="hierarchy-header">
          <div className="section-heading"><h2>Components <span className="count">{registry.hierarchy.componentCount}</span></h2>
            <div className="tree-actions">
              <button className="icon" title="Expand all" aria-label="Expand all components" disabled={searching} onClick={() => setExpandedIds(branchIds(registry.hierarchy.nodes))}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 6 5 5 5-5M7 13l5 5 5-5"/></svg></button>
              <button className="icon" title="Collapse all" aria-label="Collapse all components" disabled={searching} onClick={() => setExpandedIds([])}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 11 5-5 5 5M7 18l5-5 5 5"/></svg></button>
            </div>
          </div>
          <label className="search-field"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m16 16 4 4"/></svg><input aria-label="Search components" placeholder="Search components" value={query} onChange={event => setQuery(event.target.value)}/>{query && <button className="icon" aria-label="Clear search" onClick={() => setQuery('')}>×</button>}</label>
        </div>
        <div className="tree-scroll"><ComponentTree controller={controller} query={query}/></div>
      </section>
    </div>
  </aside>;
}
