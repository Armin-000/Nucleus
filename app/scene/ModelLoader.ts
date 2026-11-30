import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { loadBackendModel } from '../src/model-api/load';
import { loadVersionedGlb } from '../src/model-api/glbCache';
import { ModelComponentRegistry, type GltfAssociations } from '../src/engine/ModelComponentRegistry';
import { disposeModel } from './disposeModel';

export async function loadModel(signal: AbortSignal) {
  const model = await loadBackendModel(signal);
  const draco = new DRACOLoader().setDecoderPath('/draco/gltf/').setWorkerLimit(2);
  const loader = new GLTFLoader().setDRACOLoader(draco);
  try {
    const gltf = await loadVersionedGlb(model, bytes => loader.parseAsync(bytes, new URL('.', model.fileUrl).href));
    try {
      signal.throwIfAborted();
      const registry = new ModelComponentRegistry(gltf.scene, model, gltf.parser.associations as GltfAssociations);
      return { model, root: gltf.scene, registry, animations: gltf.animations };
    } catch (error) { disposeModel(gltf.scene); throw error; }
  } finally { draco.dispose(); }
}
export type LoadedModel = Awaited<ReturnType<typeof loadModel>>;
