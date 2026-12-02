import type { ApiModel } from '../model-api/contracts';
import type { ModelComponentRegistry } from './ModelComponentRegistry';

export interface VariantOption { id: string; label: string }
export interface VariantGroup { id: string; label: string; options: VariantOption[]; defaultId: string }

/** Laravel defines variants; the GLB registry resolves their geometry by UUID. */
export function discoverVariantGroups(model: ApiModel, registry: ModelComponentRegistry): VariantGroup[] {
  return model.variants.map(group => {
    const ids = [group.slotComponentId, ...group.options.map(option => option.componentId)];
    for (const id of ids) {
      if (!registry.getObject(id)) throw new Error(`Variant component '${id}' is missing from the GLB registry.`);
    }
    const initial = group.options.find(option => option.isDefault);
    if (!initial) throw new Error(`Variant slot '${group.slotComponentId}' has no default.`);
    return {
      id: group.slotComponentId,
      label: group.slotName.replace(/_Slot$/i, '') || group.slotName,
      options: group.options.map(option => ({ id: option.componentId, label: option.label })),
      defaultId: initial.componentId,
    };
  });
}
