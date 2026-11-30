import type * as THREE from "three";
import type { ApiComponent, ApiModel } from "../model-api/contracts";

/** Runtime identity is the backend component UUID, never THREE.Object3D.uuid or Blender name. */
export type ComponentDocument = {
  label: string;
  /** Original MIME type from the Laravel document resource. */
  mimeType: string;
  url: string;
};
export type ComponentNode = {
  id: string;
  label: string;
  description?: string;
  children: ComponentNode[];
  documents?: ComponentDocument[];
};
export type ModelCategory = {
  key: string;
  title: string;
};
export type ModelHierarchy = {
  nodes: ComponentNode[];
  categories: ModelCategory[];
  componentCount: number;
};

/** GLTFLoader.parser.associations is authoritative for glTF node/primitive indices. */
export interface GltfAssociation {
  nodes?: number;
  meshes?: number;
  primitives?: number;
}
export interface GltfAssociations {
  get(object: THREE.Object3D): GltfAssociation | undefined;
}

function documentsFor(component: ApiComponent): ComponentDocument[] {
  return component.documents.map((doc) => ({
    label: doc.name,
    mimeType: doc.mimeType,
    url: doc.url,
  }));
}

/** The API defines hierarchy and labels; the GLB provides geometry and animations. */
export class ModelComponentRegistry {
  private readonly objects = new Map<string, THREE.Object3D>();
  private readonly ids = new WeakMap<THREE.Object3D, string>();
  private readonly nodesById = new Map<string, ComponentNode>();
  private readonly parentById = new Map<string, string | null>();
  readonly hierarchy: ModelHierarchy;
  readonly modelName: string;

  readonly root: THREE.Object3D;

  constructor(root: THREE.Object3D, model: ApiModel, associations: GltfAssociations) {
    this.root = root;
    this.modelName = model.name;
    const components = model.components;
    const nodeObjects = new Map<number, THREE.Object3D>();
    const primitiveObjects = new Map<string, THREE.Object3D>();
    const glbUuidObjects = new Map<string, THREE.Object3D>();

    root.traverse((object) => {
      const associated = associations.get(object);
      if (typeof associated?.nodes === "number") {
        if (nodeObjects.has(associated.nodes)) throw new Error(`Ambiguous GLB node index ${associated.nodes}.`);
        nodeObjects.set(associated.nodes, object);
      }
      const uuid = object.userData.componentId;
      if (typeof uuid === "string") {
        const id = uuid.toLowerCase();
        if (glbUuidObjects.has(id)) throw new Error(`Duplicate UUID in GLB: ${id}.`);
        glbUuidObjects.set(id, object);
      }
    });

    // GLTFLoader may associate a node with its mesh as well as with a Group.
    // The persistent GLB UUID is checked against the backend node UUID.
    const nodeIdByIndex = new Map<number, string>();
    for (const component of components) {
      if (component.primitiveIndex !== null) continue;
      nodeIdByIndex.set(component.nodeIndex, component.componentId);
      const object = nodeObjects.get(component.nodeIndex);
      if (!object) throw new Error(`GLB node ${component.nodeIndex} (${component.componentId}) not found.`);
      const glbId = object.userData.componentId;
      if (typeof glbId !== "string" || glbId.toLowerCase() !== component.componentId) {
        throw new Error(`GLB/API UUID mismatch at node ${component.nodeIndex}: ${glbId} vs ${component.componentId}.`);
      }
      // Even when UUIDs match, an association tied to a different node is an error.
      const association = associations.get(object);
      if (association?.nodes !== undefined && association.nodes !== component.nodeIndex) {
        throw new Error(`GLB association mismatch at node ${component.nodeIndex}.`);
      }
      this.bind(component.componentId, object);
    }

    // Resolve primitive ownership from the closest glTF node, starting at the
    // primitive object itself. GLTFLoader can attach both `nodes` and
    // `primitives` to the SAME Mesh for a single-primitive glTF node. Starting
    // at `object.parent` incorrectly attributes that mesh to its category and
    // makes siblings appear as duplicate "categoryNode:0" primitives.
    // Multi-primitive nodes instead expose a parent node Group with child
    // primitive Meshes, so the same walk handles both loader shapes.
    root.traverse((object) => {
      const association = associations.get(object);
      if (typeof association?.primitives !== "number") return;

      let current: THREE.Object3D | null = object;
      let nodeIndex: number | undefined;
      while (current) {
        const nodeAssociation = associations.get(current);
        if (typeof nodeAssociation?.nodes === "number") {
          nodeIndex = nodeAssociation.nodes;
          break;
        }
        const ancestorId = current.userData.componentId;
        if (typeof ancestorId === "string") {
          for (const [index, id] of nodeIdByIndex) {
            if (id === ancestorId.toLowerCase()) {
              nodeIndex = index;
              break;
            }
          }
          if (nodeIndex !== undefined) break;
        }
        if (current === root) break;
        current = current.parent;
      }

      if (nodeIndex === undefined) return;
      const key = `${nodeIndex}:${association.primitives}`;
      if (primitiveObjects.has(key)) {
        throw new Error(`Duplicate GLB primitive association ${key}.`);
      }
      primitiveObjects.set(key, object);
    });

    for (const component of components) {
      if (component.primitiveIndex === null) continue;
      const key = `${component.nodeIndex}:${component.primitiveIndex}`;
      const object = primitiveObjects.get(key);
      if (!object) throw new Error(`GLB primitive ${key} (${component.componentId}) not found. Check model and backend revisions.`);
      this.bind(component.componentId, object);
    }

    const childrenByParent = new Map<string | null, ComponentNode[]>();
    for (const component of components) {
      const node: ComponentNode = {
        id: component.componentId,
        label: component.name,
        description: component.description ?? undefined,
        documents: documentsFor(component),
        children: [],
      };
      this.nodesById.set(node.id, node);
      this.parentById.set(node.id, component.parentId);
      const siblings = childrenByParent.get(component.parentId) ?? [];
      siblings.push(node);
      childrenByParent.set(component.parentId, siblings);
    }
    for (const component of components) {
      this.nodesById.get(component.componentId)!.children = childrenByParent.get(component.componentId) ?? [];
    }
    const nodes = childrenByParent.get(null) ?? [];
    const categories = nodes.filter((node) => node.children.length > 0).map((node) => ({
      key: node.id,
      title: node.label,
    }));
    this.hierarchy = { nodes, categories, componentCount: components.length };
  }

  private bind(id: string, object: THREE.Object3D): void {
    if (this.objects.has(id) || this.ids.has(object)) {
      throw new Error(`Ambiguous component binding for UUID ${id}.`);
    }
    this.objects.set(id, object);
    this.ids.set(object, id);
  }

  getObject(id: string): THREE.Object3D | null { return this.objects.get(id) ?? null; }
  getNode(id: string): ComponentNode | null { return this.nodesById.get(id) ?? null; }
  getDirectIdForObject(object: THREE.Object3D): string | null { return this.ids.get(object) ?? null; }

  getIdForObject(object: THREE.Object3D | null): string | null {
    let current = object;
    while (current && current !== this.root.parent) {
      const id = this.ids.get(current);
      if (id) return id;
      if (current === this.root) break;
      current = current.parent;
    }
    return null;
  }

  isOwnObject(object: THREE.Object3D | null): boolean {
    let current = object;
    while (current) {
      if (current === this.root) return true;
      current = current.parent;
    }
    return false;
  }

  getBranchIds(id: string): string[] {
    const start = this.nodesById.get(id);
    if (!start) return [];
    const result: string[] = [];
    const visit = (node: ComponentNode) => { result.push(node.id); node.children.forEach(visit); };
    visit(start);
    return result;
  }

  categoryObjects(id: string): Set<THREE.Object3D> {
    const object = this.getObject(id);
    const allowed = new Set<THREE.Object3D>([this.root]);
    if (!object) return allowed;
    object.traverse((child) => allowed.add(child));
    let current = object.parent;
    while (current) {
      allowed.add(current);
      if (current === this.root) break;
      current = current.parent;
    }
    return allowed;
  }

  getPath(id: string): string[] {
    const path: string[] = [];
    let current: string | null = id;
    while (current) {
      const node = this.nodesById.get(current);
      if (node) path.unshift(node.label);
      current = this.parentById.get(current) ?? null;
    }
    return path;
  }
}

