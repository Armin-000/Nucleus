import type { ApiModel } from '../model-api/contracts';
import type { ModelComponentRegistry } from './ModelComponentRegistry';

export interface VariantOption { id: string; label: string }
export interface VariantGroup { id: string; label: string; options: VariantOption[]; defaultId: string }

/** A GLB slot is a presentation convention, not a component identity.
 * All option membership and visibility actions use Laravel component UUIDs. */
export function discoverVariantGroups(model: ApiModel, registry: ModelComponentRegistry): VariantGroup[] {
  const groups: VariantGroup[] = [];
  for (const component of model.components) {
    if (component.primitiveIndex !== null) continue;
    const object = registry.getObject(component.componentId);
    if (!object) continue;
    const explicit = object.userData.variantGroup;
    const slot = /^(.*?)_Slot$/i.exec(component.nodeName);
    if (explicit !== true && typeof explicit !== 'string' && !slot) continue;
    const children = model.components.filter(child => child.parentId === component.componentId && child.primitiveIndex === null);
    if (children.length < 2) continue;
    const options = children.map(child => ({ id: child.componentId, label: child.name }));
    const requested = object.userData.defaultVariant;
    const defaultId = children.find(child => child.componentId === requested || child.nodeName === requested)?.componentId ?? options[0].id;
    groups.push({ id: component.componentId, label: typeof explicit === 'string' ? explicit : slot?.[1] || component.name, options, defaultId });
  }
  return groups;
}
