import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { loadModel } from '../../scene/ModelLoader';
import { disposeModel } from '../../scene/disposeModel';
import { createStudioEnvironment } from '../../scene/StudioEnvironment';
import { ViewerController } from '../engine/ViewerController';

interface Props { onReady: (controller: ViewerController) => void; onError: (message: string) => void }
function RuntimeBridge({ onReady, onError }: Props) {
  const { gl, scene, camera } = useThree();
  const runtime = useRef<ViewerController | null>(null);
  const { width, height } = useThree(state => state.size);
  useEffect(() => { runtime.current?.resize(); }, [width, height]);
  useEffect(() => {
    const abort = new AbortController();
    const controls = new OrbitControls(camera, gl.domElement);
    controls.enableDamping = true; controls.dampingFactor = .075;
    controls.rotateSpeed = .65; controls.zoomSpeed = .8;
    const disposeEnvironment = createStudioEnvironment(gl, scene);
    void loadModel(abort.signal).then(loaded => {
      if (abort.signal.aborted) { disposeModel(loaded.root); return; }
      try {
        if (!(camera instanceof THREE.PerspectiveCamera)) throw new Error('Perspective camera required.');
        runtime.current = new ViewerController(loaded, scene, camera, controls, gl.domElement);
        onReady(runtime.current);
      } catch (reason) { disposeModel(loaded.root); throw reason; }
    }).catch((reason: unknown) => {
      if (!abort.signal.aborted) onError(reason instanceof Error ? reason.message : String(reason));
    });
    return () => {
      abort.abort();
      const controller = runtime.current;
      runtime.current = null;
      if (controller) { controller.dispose(); disposeModel(controller.loaded.root); }
      controls.dispose();
      disposeEnvironment();
    };
  }, [camera, gl, scene, onReady, onError]);
  useFrame((_state, delta) => runtime.current?.tick(delta));
  return null;
}
export function ViewerCanvas(props: Props) {
  return <Canvas dpr={[1, 2]} camera={{ fov: 35, position: [.2, .09, 1] }} gl={{ antialias: true, alpha: false, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: .85 }}>
    <hemisphereLight args={[0xffffff, 0xaab2bc, .45]} />
    <directionalLight position={[3, 5, 4]} intensity={.9} />
    <directionalLight position={[-3, 2, -2]} intensity={.3} />
    <RuntimeBridge {...props} />
  </Canvas>;
}
