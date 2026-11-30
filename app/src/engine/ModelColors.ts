import * as THREE from 'three';

// Linear RGB factors from the original Nucleus GLB color configurations.
// Black restores the actual loaded GLB material rather than overriding it.
export const MODEL_COLORS = [
  { id: 'black', label: 'Black', rgb: [0.008344732224941254, 0.008344732224941254, 0.008344732224941254] },
  { id: 'brown', label: 'Brown', rgb: [0.048249781131744385, 0.03124229982495308, 0.02266552858054638] },
  { id: 'beige', label: 'Beige', rgb: [0.6081357002258301, 0.410189688205719, 0.24729794263839722] },
] as const;
export type ModelColorId = typeof MODEL_COLORS[number]['id'];

export class ModelColors {
  private readonly originals = new Map<THREE.MeshStandardMaterial, THREE.Color>();

  constructor(root: THREE.Object3D) {
    // Include hidden battery variants and deduplicate shared materials.
    root.traverse(object => {
      if (!(object instanceof THREE.Mesh)) return;
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
        if (material instanceof THREE.MeshStandardMaterial && material.name === 'Paint_black' && !this.originals.has(material)) {
          this.originals.set(material, material.color.clone());
        }
      }
    });
  }

  get available() { return this.originals.size > 0; }

  apply(id: ModelColorId) {
    const option = MODEL_COLORS.find(color => color.id === id);
    if (!option) return;
    for (const [material, original] of this.originals) {
      if (id === 'black') material.color.copy(original);
      else material.color.setRGB(option.rgb[0], option.rgb[1], option.rgb[2], THREE.LinearSRGBColorSpace);
    }
  }
}
