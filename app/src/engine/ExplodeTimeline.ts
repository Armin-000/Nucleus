import * as THREE from 'three';

/** Blender exports one clip per moving part. Merge their tracks into a single
 * reversible timeline, without inventing offsets or addressing components by name.
 * The prefix is an animation convention, not a component identifier. */
export function createExplodeClip(clips: THREE.AnimationClip[]): THREE.AnimationClip | null {
  const source = clips.filter(clip => /^explode(?:_|\s|$)/i.test(clip.name));
  if (!source.length) return null;
  const tracks = new Map<string, THREE.KeyframeTrack>();
  const equal = (a: ArrayLike<number>, b: ArrayLike<number>) => a.length === b.length && Array.from(a).every((value, i) => value === b[i]);
  for (const clip of source) {
    for (const track of clip.tracks) {
      const existing = tracks.get(track.name);
      if (existing) {
        if (existing.constructor !== track.constructor || existing.getInterpolation() !== track.getInterpolation() || !equal(existing.times, track.times) || !equal(existing.values, track.values)) {
          throw new Error(`Conflicting explode tracks: ${track.name}`);
        }
      } else tracks.set(track.name, track.clone());
    }
  }
  const duration = Math.max(...source.map(clip => clip.duration));
  return tracks.size && duration > 0 ? new THREE.AnimationClip('Explode', duration, [...tracks.values()]) : null;
}

export class ExplodeTimeline {
  private readonly mixer: THREE.AnimationMixer;
  private readonly clip: THREE.AnimationClip | null;
  private readonly action: THREE.AnimationAction | null;
  readonly warning: string | null;
  private progress = 0;
  private target = 0;
  private readonly root: THREE.Object3D;

  constructor(root: THREE.Object3D, clips: THREE.AnimationClip[]) {
    this.root = root;
    this.mixer = new THREE.AnimationMixer(root);
    let clip: THREE.AnimationClip | null = null;
    let warning: string | null = null;
    try { clip = createExplodeClip(clips); } catch (error) { warning = String(error); }
    this.clip = clip;
    this.warning = warning;
    this.action = clip ? this.mixer.clipAction(clip) : null;
  }
  get available() { return this.action !== null; }
  setExploded(value: boolean) {
    if (!this.action) return;
    this.target = value ? 1 : 0;
    if (value && !this.action.isScheduled()) {
      this.action.reset().setLoop(THREE.LoopOnce, 1).play();
      this.action.paused = true;
      this.action.clampWhenFinished = true;
      this.action.time = 0; this.mixer.update(0);
    }
  }
  /** Sample either endpoint for camera fitting, then restore the current pose. */
  measureAt<T>(exploded: boolean, measure: () => T): T {
    if (!this.action || !this.clip || !this.action.isScheduled()) return measure();
    const time = this.action.time;
    try { this.action.time = exploded ? this.clip.duration : 0; this.mixer.update(0); return measure(); }
    finally { this.action.time = time; this.mixer.update(0); }
  }
  update(delta: number) {
    if (!this.action || !this.clip) return false;
    if (this.progress === this.target) {
      if (this.progress === 0 && this.action.isScheduled()) this.action.stop();
      return false;
    }
    const step = Math.min(delta, .05) / Math.max(.85, this.clip.duration);
    this.progress = THREE.MathUtils.clamp(this.progress + Math.sign(this.target - this.progress) * Math.min(step, Math.abs(this.target - this.progress)), 0, 1);
    this.action.time = this.progress * this.clip.duration;
    this.mixer.update(0);
    if (this.progress === 0 && this.target === 0) this.action.stop();
    return true;
  }
  dispose() { this.mixer.stopAllAction(); this.mixer.uncacheRoot(this.root); }
}
