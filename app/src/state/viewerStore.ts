import { create } from 'zustand';
import type { ComponentNode, ModelComponentRegistry } from '../engine/ModelComponentRegistry';
import type { VariantGroup } from '../engine/ModelVariants';
import type { ModelColorId } from '../engine/ModelColors';
export type Theme = 'light' | 'dark';
type ViewerState = {
  color: ModelColorId; setColor: (color: ModelColorId) => void;
  theme: Theme; gridVisible: boolean; exploded: boolean; setGridVisible: (visible: boolean) => void; setExploded: (exploded: boolean) => void; selectedId: string | null; expandedIds: string[];
  hidden: Record<string, boolean>; variants: Record<string, string>;
  initialize: (registry: ModelComponentRegistry, groups: VariantGroup[]) => void;
  setTheme: (theme: Theme) => void; select: (id: string | null, registry?: ModelComponentRegistry) => void;
  setExpandedIds: (ids: string[]) => void;
  toggleExpanded: (id: string) => void; toggleVisibility: (id: string, registry: ModelComponentRegistry) => void;
  chooseVariant: (group: VariantGroup, optionId: string, registry: ModelComponentRegistry) => void;
};
export const useViewerStore = create<ViewerState>((set) => ({
  color: 'black', setColor: color => set({ color }),
  theme: 'light', gridVisible: true, exploded: false, setGridVisible: gridVisible => set({ gridVisible }), setExploded: exploded => set({ exploded }), selectedId: null, expandedIds: [], hidden: {}, variants: {},
  initialize: (registry, groups) => set({ color: 'black', selectedId: null, exploded: false, hidden: {}, expandedIds: registry.hierarchy.nodes.map(node => node.id), variants: Object.fromEntries(groups.map(group => [group.id, group.defaultId])) }),
  setTheme: theme => set({ theme }),
  select: (id, registry) => set(state => {
    const ancestors: string[] = [];
    if (id && registry) {
      function visit(nodes: ComponentNode[], path: string[]): boolean {
        for (const node of nodes) {
          if (node.id === id) { ancestors.push(...path); return true; }
          if (visit(node.children, [...path, node.id])) return true;
        }
        return false;
      }
      visit(registry.hierarchy.nodes, []);
    }
    return { selectedId: id, expandedIds: [...new Set([...state.expandedIds, ...ancestors])] };
  }),
  setExpandedIds: expandedIds => set({ expandedIds }),
  toggleExpanded: id => set(state => ({ expandedIds: state.expandedIds.includes(id) ? state.expandedIds.filter(item => item !== id) : [...state.expandedIds, id] })),
  toggleVisibility: (id, registry) => set(state => {
    const hidden = { ...state.hidden };
    const next = !hidden[id];
    for (const member of registry.getBranchIds(id)) hidden[member] = next;
    return { hidden, selectedId: next && state.selectedId && registry.getBranchIds(id).includes(state.selectedId) ? null : state.selectedId };
  }),
  chooseVariant: (group, optionId, registry) => set(state => {
    if (!group.options.some(option => option.id === optionId)) return state;
    const hidden = { ...state.hidden, [group.id]: false };
    for (const id of registry.getBranchIds(optionId)) hidden[id] = false;
    return { variants: { ...state.variants, [group.id]: optionId }, hidden, selectedId: null };
  }),
}));
