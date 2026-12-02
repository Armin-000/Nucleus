import {
  UUID_PATTERN,
  SLUG_PATTERN,
  type ApiComponent,
  type ApiDocument,
  type ApiModel,
  type ApiModelSummary,
  type ApiVariantGroup,
} from "./contracts.ts";

type JsonObject = Record<string, unknown>;

function record(input: unknown, path: string): JsonObject {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new Error(`${path} must be an object.`);
  }
  return input as JsonObject;
}

function string(input: unknown, path: string): string {
  if (typeof input !== "string" || !input.trim()) throw new Error(`${path} must be a nonempty string.`);
  return input;
}

function uuid(input: unknown, path: string): string {
  const value = string(input, path);
  if (!UUID_PATTERN.test(value)) throw new Error(`${path} must be a valid UUID.`);
  return value.toLowerCase();
}

function nullableString(input: unknown, path: string): string | null {
  return input === null || input === undefined ? null : string(input, path);
}

function nonnegativeInteger(input: unknown, path: string): number {
  if (typeof input !== "number" || !Number.isSafeInteger(input) || input < 0) {
    throw new Error(`${path} must be a nonnegative integer.`);
  }
  return input as number;
}

function url(input: unknown, baseUrl: string, path: string): string {
  const raw = string(input, path);
  let resolved: URL;
  try { resolved = new URL(raw, baseUrl); }
  catch { throw new Error(`${path} contains an invalid URL.`); }
  if (!['http:', 'https:'].includes(resolved.protocol)) throw new Error(`${path} must be an HTTP(S) URL.`);
  return resolved.href;
}

function parseDocument(input: unknown, baseUrl: string, path: string): ApiDocument {
  const item = record(input, path);
  return {
    id: uuid(item.id, `${path}.id`),
    name: string(item.name, `${path}.name`),
    url: url(item.url, baseUrl, `${path}.url`),
    mimeType: string(item.mimeType, `${path}.mimeType`),
  };
}

function parseComponent(input: unknown, baseUrl: string, path: string): Omit<ApiComponent, "depth"> {
  const item = record(input, path);
  if (!Array.isArray(item.documents)) throw new Error(`${path}.documents must be an array.`);
  const componentId = uuid(item.componentId, `${path}.componentId`);
  return {
    componentId,
    parentId: item.parentId == null ? null : uuid(item.parentId, `${path}.parentId`),
    nodeIndex: nonnegativeInteger(item.nodeIndex, `${path}.nodeIndex`),
    primitiveIndex: item.primitiveIndex == null ? null : nonnegativeInteger(item.primitiveIndex, `${path}.primitiveIndex`),
    nodeName: string(item.nodeName, `${path}.nodeName`),
    name: string(item.name, `${path}.name`),
    description: nullableString(item.description, `${path}.description`),
    documents: item.documents.map((doc, i) => parseDocument(doc, baseUrl, `${path}.documents[${i}]`)),
  };
}

function parseSummary(input: unknown, baseUrl: string, path: string): ApiModelSummary {
  const item = record(input, path);
  const slug = string(item.slug, `${path}.slug`);
  if (!SLUG_PATTERN.test(slug)) throw new Error(`${path}.slug must be a valid lowercase slug.`);
  return {
    id: uuid(item.id, `${path}.id`),
    slug,
    name: string(item.name, `${path}.name`),
    description: nullableString(item.description, `${path}.description`),
    fileUrl: url(item.fileUrl, baseUrl, `${path}.fileUrl`),
    updatedAt: nullableString(item.updatedAt, `${path}.updatedAt`),
  };
}

/** Laravel JsonResource envelopes resources in { data: ... }. */
function unwrap(input: unknown): unknown {
  const obj = record(input, "response");
  if (!("data" in obj)) throw new Error("Laravel response is missing 'data'.");
  return obj.data;
}

/** Variant membership and defaults are owned by Laravel, not inferred from GLB names. */
function parseVariants(input: unknown, components: ApiComponent[]): ApiVariantGroup[] {
  // Accept a single group as well as a list; normalize the public shape internally.
  const groups = Array.isArray(input) ? input : [record(input, "data.variants")];
  const byId = new Map(components.map(component => [component.componentId, component]));
  const slots = new Set<string>();
  return groups.map((raw, index) => {
    const path = `data.variants[${index}]`;
    const group = record(raw, path);
    const slotComponentId = uuid(group.slotComponentId, `${path}.slotComponentId`);
    const slot = byId.get(slotComponentId);
    if (!slot || slot.primitiveIndex !== null) throw new Error(`${path} must reference a GLB node component as its slot.`);
    if (slots.has(slotComponentId)) throw new Error(`${path} contains a duplicate variant slot UUID.`);
    slots.add(slotComponentId);
    const slotName = string(group.slotName, `${path}.slotName`);
    if (!Array.isArray(group.options) || group.options.length === 0) {
      throw new Error(`${path}.options must be a nonempty array.`);
    }
    const ids = new Set<string>();
    const options = group.options.map((rawOption, i) => {
      const optionPath = `${path}.options[${i}]`;
      const option = record(rawOption, optionPath);
      const componentId = uuid(option.componentId, `${optionPath}.componentId`);
      const component = byId.get(componentId);
      if (!component || component.parentId !== slotComponentId || component.primitiveIndex !== null) {
        throw new Error(`${optionPath} must reference a direct node child of its slot.`);
      }
      if (ids.has(componentId)) throw new Error(`${optionPath} contains a duplicate variant option UUID.`);
      ids.add(componentId);
      if (typeof option.isDefault !== "boolean") throw new Error(`${optionPath}.isDefault must be a boolean.`);
      return { componentId, label: string(option.label, `${optionPath}.label`), isDefault: option.isDefault };
    });
    if (options.filter(option => option.isDefault).length !== 1) {
      throw new Error(`${path} must contain exactly one default variant option.`);
    }
    return { slotComponentId, slotName, options };
  });
}

export function parseModel(input: unknown, baseUrl: string): ApiModel {
  const data = record(unwrap(input), "data");
  if (!Array.isArray(data.components)) throw new Error("Model details must contain a components array.");
  const parsed = data.components.map((item, i) => parseComponent(item, baseUrl, `components[${i}]`));
  if (!parsed.length) throw new Error("Backend model has no components.");
  const byId = new Map<string, (typeof parsed)[number]>();
  for (const component of parsed) {
    if (byId.has(component.componentId)) throw new Error(`Duplicate component UUID '${component.componentId}'.`);
    byId.set(component.componentId, component);
  }
  const depths = new Map<string, number>();
  const visiting = new Set<string>();
  function depthOf(component: (typeof parsed)[number]): number {
    const id = component.componentId;
    const cached = depths.get(id);
    if (cached !== undefined) return cached;
    if (visiting.has(id)) throw new Error(`Circular component hierarchy at '${id}'.`);
    visiting.add(id);
    let depth = 0;
    if (component.parentId === null) {
      if (component.primitiveIndex !== null) throw new Error(`Primitive '${id}' cannot be a root.`);
    } else {
      const parent = byId.get(component.parentId);
      if (!parent) throw new Error(`Missing parent '${component.parentId}' for '${id}'.`);
      if (component.primitiveIndex !== null && (parent.nodeIndex !== component.nodeIndex || parent.primitiveIndex !== null)) {
        throw new Error(`Primitive '${id}' must belong to its node component.`);
      }
      depth = depthOf(parent) + 1;
    }
    visiting.delete(id);
    depths.set(id, depth);
    return depth;
  }
  const components: ApiComponent[] = parsed.map((component) => ({ ...component, depth: depthOf(component) }));
  const nonPrimitiveNodes = components.filter((item) => item.primitiveIndex === null);
  if (new Set(nonPrimitiveNodes.map((item) => item.nodeIndex)).size !== nonPrimitiveNodes.length) {
    throw new Error("Duplicate GLB node indices in backend data.");
  }
  return { ...parseSummary(data, baseUrl, "data"), components, variants: parseVariants(data.variants, components) };
}
