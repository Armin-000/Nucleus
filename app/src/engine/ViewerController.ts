import * as THREE from 'three';
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { LoadedModel } from '../../scene/ModelLoader';
import { cameraPose, configureCamera, DEFAULT_VIEW, visibleBounds } from '../../scene/CameraFraming';
import { ExplodeTimeline } from './ExplodeTimeline';
import { discoverVariantGroups } from './ModelVariants';
import { ModelColors } from './ModelColors';
import { useViewerStore } from '../state/viewerStore';

export class ViewerController {
  readonly groups;
  readonly grid: THREE.GridHelper;
  readonly animation: ExplodeTimeline;
  readonly colors: ModelColors;
  private radius = 1;
  private gridClearance = 0;
  private gridFloor = 0;
  private gridBoundsDirty = false;
  private flight: { from: THREE.Vector3; fromTarget: THREE.Vector3; position: THREE.Vector3; target: THREE.Vector3; elapsed: number } | null = null;
  private readonly baseline = new Map<THREE.Object3D, boolean>();
  private readonly highlight = new Map<THREE.Mesh, { normal: THREE.Material | THREE.Material[]; active: THREE.Material | THREE.Material[] }>();
  private unsubscribe: () => void;
  private readonly raycaster = new THREE.Raycaster();
  private down: { x: number; y: number } | null = null;
  private lastDirection = DEFAULT_VIEW.clone();
  constructor(readonly loaded: LoadedModel, private scene: THREE.Scene, private camera: THREE.PerspectiveCamera, private controls: OrbitControls, private canvas: HTMLCanvasElement) {
    this.groups = discoverVariantGroups(loaded.model, loaded.registry);
    this.colors = new ModelColors(loaded.root);
    loaded.root.traverse(object => this.baseline.set(object, object.visible));
    scene.add(loaded.root);
    this.animation = new ExplodeTimeline(loaded.root, loaded.animations);
    useViewerStore.getState().initialize(loaded.registry, this.groups);
    this.applyVisibility();
    const box = visibleBounds(loaded.root);
    if (box.isEmpty()) { loaded.root.removeFromParent(); this.animation.dispose(); throw new Error('No visible mesh geometry in the selected model.'); }
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const span = Math.max(size.x, size.y, size.z, .00001);
    this.radius = box.getBoundingSphere(new THREE.Sphere()).radius;
    configureCamera(camera, controls, box);
    this.grid = new THREE.GridHelper(span * 2.5, 24, 0xbfc6cc, 0xbfc6cc);
    this.gridClearance = span * .035;
    this.gridFloor = box.min.y - this.gridClearance;
    this.grid.position.set(center.x, this.gridFloor, center.z);
    scene.add(this.grid);
    this.setTheme(useViewerStore.getState().theme);
    this.grid.visible = useViewerStore.getState().gridVisible;
    this.resetCamera(DEFAULT_VIEW, true);
    controls.addEventListener('start', this.cancelFlight);
    this.unsubscribe = useViewerStore.subscribe((state, previous) => {
      if (state.color !== previous.color) this.colors.apply(state.color);
      if (state.hidden !== previous.hidden || state.variants !== previous.variants) {
        this.applyVisibility();
        this.gridBoundsDirty = true;
      }
      if (state.variants !== previous.variants && state.exploded) {
        const box = this.animation.measureAt(true, () => visibleBounds(this.loaded.root));
        this.flyTo(box, this.camera.position.clone().sub(this.controls.target));
      }
      if (state.selectedId !== previous.selectedId || state.hidden !== previous.hidden || state.variants !== previous.variants) this.updateHighlight();
      if (state.theme !== previous.theme) { this.setTheme(state.theme); this.updateHighlight(); }
      if (state.gridVisible !== previous.gridVisible) this.grid.visible = state.gridVisible;
      if (state.exploded !== previous.exploded) {
        this.animation.setExploded(state.exploded);
        const box = this.animation.measureAt(state.exploded, () => visibleBounds(this.loaded.root));
        if (state.exploded) box.union(visibleBounds(this.loaded.root));
        this.flyTo(box, this.camera.position.clone().sub(this.controls.target), 1.24);
      }
    });
    canvas.addEventListener('pointerdown', this.onDown);
    canvas.addEventListener('pointerup', this.onUp);
    canvas.addEventListener('pointermove', this.onMove);
    canvas.addEventListener('pointerleave', this.onLeave);
    canvas.addEventListener('pointercancel', this.onLeave);
  }
  private applyVisibility() {
    const { registry } = this.loaded;
    const { hidden, variants } = useViewerStore.getState();
    for (const [object, visible] of this.baseline) object.visible = visible;
    const inactive = new Set(this.groups.flatMap(group => group.options.filter(option => option.id !== variants[group.id]).map(option => option.id)));
    for (const component of this.loaded.model.components) {
      const object = registry.getObject(component.componentId);
      if (object && (hidden[component.componentId] || inactive.has(component.componentId))) object.visible = false;
    }
  }
  isVisible(id: string) {
    let object = this.loaded.registry.getObject(id);
    if (!object) return false;
    while (object) { if (!object.visible) return false; object = object.parent; }
    return true;
  }
  private setTheme(theme: 'light' | 'dark') {
    this.scene.background = new THREE.Color(theme === 'dark' ? 0x181b20 : 0xf8f9fa);
    const materials = Array.isArray(this.grid.material) ? this.grid.material : [this.grid.material];
    for (const material of materials) if (material instanceof THREE.LineBasicMaterial) {
      material.color.set(theme === 'dark' ? 0x79838e : 0x929eab);
      material.transparent = true; material.opacity = theme === 'dark' ? .19 : .20; material.depthWrite = false;
    }
  }
  private clearHighlight() {
    for (const [mesh, material] of this.highlight) {
      mesh.material = material.normal;
      for (const active of Array.isArray(material.active) ? material.active : [material.active]) active.dispose();
    }
    this.highlight.clear();
  }
  private updateHighlight() {
    this.clearHighlight();
    const selected = useViewerStore.getState().selectedId;
    if (!selected || !this.isVisible(selected)) return;
    const chosen = this.loaded.registry.getObject(selected);
    if (!chosen) return;
    const branch = new Set<THREE.Object3D>();
    chosen.traverse(object => branch.add(object));
    this.loaded.root.traverseVisible(object => {
      if (!(object instanceof THREE.Mesh)) return;
      if (branch.has(object)) return; // retain the selected part's exact GLB material
      const tint = (material: THREE.Material) => {
        const clone = material.clone();
        clone.transparent = true; clone.opacity = material.opacity * .12; clone.depthWrite = false;
        if (clone instanceof THREE.MeshStandardMaterial) {
          clone.color.set(useViewerStore.getState().theme === 'dark' ? 0x909090 : 0xc3c3c3);
          clone.metalness = 0; clone.roughness = 1;
        }
        return clone;
      };
      const normal = object.material;
      const active = Array.isArray(normal) ? normal.map(tint) : tint(normal);
      this.highlight.set(object, { normal, active }); object.material = active;
    });
  }
  private pick(event: PointerEvent) {
    const bounds = this.canvas.getBoundingClientRect();
    const pointer = new THREE.Vector2((event.clientX - bounds.left) / bounds.width * 2 - 1, -(event.clientY - bounds.top) / bounds.height * 2 + 1);
    this.raycaster.setFromCamera(pointer, this.camera);
    const meshes: THREE.Object3D[] = [];
    this.loaded.root.traverseVisible(object => { if (object instanceof THREE.Mesh) meshes.push(object); });
    const hits = this.raycaster.intersectObjects(meshes, false);
    const selected = useViewerStore.getState().selectedId;
    // Prefer the solid part in inspection mode over a transparent surface in front of it.
    const hit = (selected ? hits.find(item => !this.highlight.has(item.object as THREE.Mesh) && this.loaded.registry.getIdForObject(item.object)) : undefined)
      ?? hits.find(item => this.loaded.registry.getIdForObject(item.object));
    return hit ? this.loaded.registry.getIdForObject(hit.object) : null;
  }
  private onDown = (event: PointerEvent) => { if (event.button === 0) this.down = { x: event.clientX, y: event.clientY }; };
  private onUp = (event: PointerEvent) => {
    const down = this.down; this.down = null;
    if (!down || Math.hypot(event.clientX - down.x, event.clientY - down.y) > 5) return;
    const id = this.pick(event);
    if (id || useViewerStore.getState().selectedId) this.select(id);
  };
  private onMove = (event: PointerEvent) => {
    if (event.buttons || event.pointerType === 'touch') return;
    this.canvas.style.cursor = this.pick(event) ? 'pointer' : '';
  };
  private onLeave = () => { this.down = null; this.canvas.style.cursor = ''; };
  select(id: string | null, focus = true) {
    if (id && !this.isVisible(id)) return;
    useViewerStore.getState().select(id, this.loaded.registry);
    const object = id ? this.loaded.registry.getObject(id) : null;
    if (object && focus) {
      const box = this.animation.measureAt(useViewerStore.getState().exploded, () => visibleBounds(object));
      this.flyTo(box, this.camera.position.clone().sub(this.controls.target), 1.30, this.radius * .18);
    } else if (!id && focus) {
      const box = this.animation.measureAt(useViewerStore.getState().exploded, () => visibleBounds(this.loaded.root));
      this.flyTo(box, this.camera.position.clone().sub(this.controls.target));
    }
  }
  private cancelFlight = () => { this.flight = null; };
  private flyTo(box: THREE.Box3, direction: THREE.Vector3, padding = 1.24, minRadius = 0, immediate = false) {
    const pose = cameraPose(this.camera, box, direction, padding, minRadius);
    if (!pose) return;
    if (immediate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.flight = null; this.camera.position.copy(pose.position); this.controls.target.copy(pose.target); this.controls.update(); return;
    }
    this.flight = { from: this.camera.position.clone(), fromTarget: this.controls.target.clone(), ...pose, elapsed: 0 };
  }
  resetCamera(direction = this.lastDirection, immediate = false, padding = 1.24) {
    this.lastDirection = direction.clone(); this.flyTo(visibleBounds(this.loaded.root), direction, padding, 0, immediate);
  }
  resize() {
    // Opening the sidebar must not reset orbit, zoom or component selection.
    if (this.camera.aspect < .85 && !useViewerStore.getState().selectedId) this.resetCamera(this.camera.position.clone().sub(this.controls.target));
  }
  reset() { useViewerStore.getState().initialize(this.loaded.registry, this.groups); this.resetCamera(DEFAULT_VIEW); }
  toggleExplode() {
    if (!this.animation.available) return;
    const state = useViewerStore.getState(); state.select(null); state.setExploded(!state.exploded);
  }
  private updateGrid(delta: number, boundsChanged: boolean) {
    if (boundsChanged) {
      const box = visibleBounds(this.loaded.root);
      if (!box.isEmpty()) this.gridFloor = box.min.y - this.gridClearance;
    }
    // Never let the plane rise through animated geometry. Follow downward
    // movement immediately; ease upward on assembly or a visibility change.
    this.grid.position.y = Math.min(this.gridFloor,
      THREE.MathUtils.damp(this.grid.position.y, this.gridFloor, 12, Math.max(0, delta)));
  }
  tick(delta: number) {
    const animated = this.animation.update(delta);
    this.updateGrid(delta, animated || this.gridBoundsDirty);
    this.gridBoundsDirty = false;
    if (this.flight) {
      const flight = this.flight; flight.elapsed += Math.min(delta, .05);
      const t = Math.min(flight.elapsed / .48, 1); const eased = t * t * (3 - 2 * t);
      this.camera.position.lerpVectors(flight.from, flight.position, eased);
      this.controls.target.lerpVectors(flight.fromTarget, flight.target, eased);
      if (t === 1) this.flight = null;
    }
    this.controls.update();
  }
  dispose() {
    this.unsubscribe(); this.clearHighlight(); this.animation.dispose(); this.controls.removeEventListener('start', this.cancelFlight);
    this.canvas.removeEventListener('pointerdown', this.onDown); this.canvas.removeEventListener('pointerup', this.onUp); this.canvas.removeEventListener('pointermove', this.onMove); this.canvas.removeEventListener('pointerleave', this.onLeave); this.canvas.removeEventListener('pointercancel', this.onLeave);
    this.canvas.style.cursor = ''; this.grid.removeFromParent(); this.grid.dispose(); this.loaded.root.removeFromParent();
  }
}
