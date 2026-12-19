import * as THREE from 'three';
import { camera, renderer, scene, sun } from './engine';

/**
 * Rendering budget helpers, all driven by updatePerf() once per frame:
 *  - distance culling for chunked small props (flowers, ferns, pebbles...) with optional LOD bands;
 *  - a slow sweep that stops tiny meshes (eyes, buttons, buckles) from casting shadows: they are
 *    hidden inside their owner's shadow anyway and each one costs a draw call in the shadow pass;
 *  - hiding the whole overworld while the player is down in the barrow (it is built far off-map);
 *  - shader prewarm on the title screen, and the startup frame-time probe for quality presets.
 */

// ---------------------------------------------------------------------------------------------
// Distance culling
// ---------------------------------------------------------------------------------------------
interface Far {
  obj: THREE.Object3D;
  c: THREE.Vector3;
  r: number;
  min: number;
  max: number;
}
const far: Far[] = [];
/**
 * Show `obj` only while the camera is between `min` and `max` metres from its bounds (nearest point).
 * For static objects only (the bounds are measured once). Owns obj.visible.
 */
export function distanceCull(obj: THREE.Object3D, max: number, min = 0) {
  obj.updateMatrixWorld(true);
  const s = new THREE.Sphere();
  const m = obj as THREE.Mesh;
  if ((m as THREE.InstancedMesh).isInstancedMesh) {
    const im = m as THREE.InstancedMesh;
    if (!im.boundingSphere) im.computeBoundingSphere();
    s.copy(im.boundingSphere!).applyMatrix4(im.matrixWorld);
  } else new THREE.Box3().setFromObject(obj).getBoundingSphere(s);
  far.push({ obj, c: s.center.clone(), r: s.radius, min, max });
}
let farT = 0;
function updateFar(p: THREE.Vector3) {
  for (const f of far) {
    const d = Math.max(0, f.c.distanceTo(p) - f.r);
    // the far edge decides the near band (so the two LOD bands of one chunk never both vanish)
    f.obj.visible = d < f.max && (f.min <= 0 || d >= f.min);
  }
}

// ---------------------------------------------------------------------------------------------
// Tiny shadow casters
// ---------------------------------------------------------------------------------------------
/** World-space bounding radius below which a (non-instanced) mesh stops casting shadows. */
export const TINY_CASTER = 0.07;
const seen = new WeakSet<THREE.Object3D>();
const _s = new THREE.Vector3();
let tinyOff = 0;
function sweepShadows() {
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.castShadow || seen.has(o) || (m as THREE.InstancedMesh).isInstancedMesh) return;
    const g = m.geometry;
    const n = g.attributes.position?.count ?? 0;
    if (!n) return; // filled in later (gear): look again next sweep
    seen.add(o);
    if (!g.boundingSphere) g.computeBoundingSphere();
    if (!g.boundingSphere || !(g.boundingSphere.radius > 0)) return;
    m.getWorldScale(_s);
    // never shrink by scale: something that pops in from scale 0 must not lose its shadow for good
    if (g.boundingSphere.radius * Math.max(1, Math.abs(_s.x), Math.abs(_s.y), Math.abs(_s.z)) < TINY_CASTER) {
      m.castShadow = false;
      tinyOff++;
    }
  });
}

// ---------------------------------------------------------------------------------------------
// Hiding whole top-level objects: far small things, and the overworld while in the barrow
// ---------------------------------------------------------------------------------------------
/**
 * Hidden objects are moved to this layer only, which the camera and the shadow pass don't see.
 * Objects that should not cast this frame swap layer 0 for NO_SHADOW_LAYER, which only the camera sees
 * (the shadow camera uses its own layers: 0 plus an unused marker bit, see below). Nothing else in the
 * game uses layers, and `visible` / `castShadow` stay with whoever owns the object.
 */
const HIDDEN_LAYER = 31,
  NO_SHADOW_LAYER = 4,
  SHADOW_MARK_LAYER = 3;
camera.layers.enable(NO_SHADOW_LAYER);
sun.shadow.camera.layers.enable(SHADOW_MARK_LAYER); // a bit beyond 0 makes the shadow pass use these layers
const CRYPT_BIT = 1,
  FAR_BIT = 2,
  NO_SHADOW_BIT = 4;
const HIDE_BITS = CRYPT_BIT | FAR_BIT;
const hidden = new Map<THREE.Object3D, number>(); // top-level object -> reasons
const savedMasks = new Map<THREE.Object3D, number>(); // every changed node -> its own layer mask
const keep = new Set<THREE.Object3D>();
/** Top-level objects hidden with the overworld although they are not frustum-culled or have moving bounds. */
const OVERWORLD_NAMES = new Set(['terrain', 'horizon-ranges', 'fen-near', 'fen-far', 'grass']);
/** Small things (actors, props: bounding radius below SMALL_R) are not drawn past FAR_SMALL metres. */
const SMALL_R = 3,
  FAR_SMALL = 200;

function applyMasks(o: THREE.Object3D, bits: number) {
  o.traverse((c) => {
    if ((c as THREE.Light).isLight) return;
    let m = savedMasks.get(c);
    if (!bits) {
      if (m !== undefined) {
        c.layers.mask = m;
        savedMasks.delete(c);
      }
      return;
    }
    if (m === undefined) savedMasks.set(c, (m = c.layers.mask));
    c.layers.mask = bits & HIDE_BITS ? 1 << HIDDEN_LAYER : m & 1 ? (m & ~1) | (1 << NO_SHADOW_LAYER) : m;
  });
}
function setHidden(o: THREE.Object3D, bit: number, on: boolean) {
  const cur = hidden.get(o) ?? 0,
    next = on ? cur | bit : cur & ~bit;
  if (next === cur) return;
  if (next) hidden.set(o, next);
  else hidden.delete(o);
  applyMasks(o, next);
}

/**
 * Bounds of a top-level object, measured once: radius, and the sphere centre relative to one of its
 * drawn parts (`rep`), so it follows the object even when only an inner group moves.
 */
interface Info {
  rep: THREE.Object3D;
  off: THREE.Vector3;
  r: number;
  unbounded: boolean;
}
const infos = new WeakMap<THREE.Object3D, Info>();
const _box = new THREE.Box3(),
  _sph = new THREE.Sphere(),
  _c = new THREE.Vector3();
function info(o: THREE.Object3D): Info | null {
  let i = infos.get(o);
  if (i) {
    let a: THREE.Object3D | null = i.rep;
    while (a && a !== o) a = a.parent;
    if (a) return i;
    infos.delete(o); // its part was taken off (gear swap): measure again
  }
  let unb = false,
    rep: THREE.Object3D | null = null;
  o.traverse((c) => {
    const r = c as THREE.Mesh;
    if (!(
      r.isMesh ||
      (r as unknown as THREE.Points).isPoints ||
      (r as unknown as THREE.Sprite).isSprite ||
      (r as unknown as THREE.Line).isLine
    ))
      return;
    rep ??= c;
    if (!r.frustumCulled) unb = true;
  });
  if (!rep) return null; // nothing to draw yet: measure again later
  o.updateMatrixWorld(true);
  _box.setFromObject(o);
  if (_box.isEmpty()) return null;
  _box.getBoundingSphere(_sph);
  i = {
    rep,
    off: _sph.center.clone().sub(_c.setFromMatrixPosition((rep as THREE.Object3D).matrixWorld)),
    r: _sph.radius,
    unbounded: unb,
  };
  infos.set(o, i);
  return i;
}

let zone: THREE.Box3 | null = null;
let hideT = 0;
function updateHidden(cam: THREE.Vector3) {
  for (const o of scene.children) {
    if (keep.has(o) || (o as THREE.Light).isLight || (o as THREE.Camera).isCamera) continue;
    const named = !!o.userData.overworld || OVERWORLD_NAMES.has(o.name);
    const i = named ? null : info(o);
    if (!named && (!i || i.unbounded)) continue; // GPU-wrapped particles, fx pools: their owners handle them
    if (i) _c.setFromMatrixPosition(i.rep.matrixWorld).add(i.off);
    // the barrow: everything that is not inside it
    setHidden(o, CRYPT_BIT, !!zone && (named || !zone.intersectsSphere(_sph.set(_c, i!.r))));
    // small and far: a few pixels deep in the haze (with a little hysteresis)
    if (i && i.r < SMALL_R) {
      const d = _c.distanceTo(cam) - i.r,
        was = ((hidden.get(o) ?? 0) & FAR_BIT) !== 0;
      setHidden(o, FAR_BIT, d > FAR_SMALL + (was ? -8 : 8));
    }
  }
}
/**
 * While `box` is set, everything in the scene outside it is hidden from the camera and the shadow
 * pass (`keepObjs` always stays). Pass null to restore. Re-checked a few times a second, so actors
 * that walk in (or are spawned) show up. The sun's shadow map is frozen meanwhile (it is dark).
 */
export function hideOutside(box: THREE.Box3 | null, keepObjs: THREE.Object3D[] = []) {
  for (const k of keepObjs) keep.add(k);
  if (box) {
    zone = box.clone();
    updateHidden(camera.position);
    sun.shadow.autoUpdate = false;
    sun.shadow.needsUpdate = true; // one last clean update, then frozen
  } else if (zone) {
    zone = null;
    // also clears objects that have left the scene meanwhile
    for (const o of [...hidden.keys()]) setHidden(o, CRYPT_BIT, false);
    updateHidden(camera.position);
    sun.shadow.autoUpdate = true;
  }
}
export const overworldHidden = () => zone !== null;

/**
 * Shadow casters whose shadow cannot reach the screen: a small object's shadow is its bounding sphere
 * swept away from the sun down to the ground. If that volume is outside the camera frustum, the object
 * skips the shadow pass this frame. Runs right before the scene renders, with this frame's camera.
 */
const _frustum = new THREE.Frustum(),
  _pv = new THREE.Matrix4(),
  _cast = new THREE.Sphere();
let shadowSkipped = 0;
export const perfFlags = { shadowCull: true };
function cullShadowCasters() {
  if (!perfFlags.shadowCull) {
    if (shadowSkipped) for (const o of [...hidden.keys()]) setHidden(o, NO_SHADOW_BIT, false);
    shadowSkipped = 0;
    return;
  }
  if (zone || !sun.castShadow) return;
  _pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  _frustum.setFromProjectionMatrix(_pv);
  const sd = sun.position.clone().sub(sun.target.position).normalize(); // toward the light
  const rise = Math.max(sd.y, 0.12);
  shadowSkipped = 0;
  for (const o of scene.children) {
    if (keep.has(o) || (o as THREE.Light).isLight) continue;
    const i = infos.get(o);
    if (!i || i.unbounded || i.r >= SMALL_R) continue;
    const bits = hidden.get(o) ?? 0;
    if (bits & HIDE_BITS) continue;
    _c.setFromMatrixPosition(i.rep.matrixWorld).add(i.off);
    // shadow length: from the top of the sphere to the ground below, along the light
    const len = Math.min(60, (2 * i.r + 1.5) / rise);
    _cast.center.copy(_c).addScaledVector(sd, -len / 2);
    _cast.radius = i.r + len / 2 + 1.5;
    const off = !_frustum.intersectsSphere(_cast);
    if (off) shadowSkipped++;
    if (off !== ((bits & NO_SHADOW_BIT) !== 0)) setHidden(o, NO_SHADOW_BIT, off);
  }
}
const prevBefore = scene.onBeforeRender.bind(scene);
scene.onBeforeRender = (...args) => {
  prevBefore(...args);
  try {
    cullShadowCasters();
  } catch {
    /* never break a frame */
  }
};

// ---------------------------------------------------------------------------------------------
// Shader prewarm
// ---------------------------------------------------------------------------------------------
let warmed = false;
/** Compile every material in the scene (also hidden ones: the barrow, effect pools) off the first frames. */
export function prewarm() {
  if (warmed) return;
  warmed = true;
  const t0 = performance.now();
  const done = () => {
    stats.prewarmMs = Math.round(performance.now() - t0);
  };
  try {
    const p = renderer.compileAsync(scene, camera);
    p.then(done, () => {
      /* a failed prewarm only costs the old hitch */
    });
  } catch {
    /* ignore */
  }
}

// ---------------------------------------------------------------------------------------------
// Frame-time probe (quality auto-pick)
// ---------------------------------------------------------------------------------------------
let probe: { dts: number[]; cb: (ms: number) => void; skip: number } | null = null;
/** Median frame time over ~90 frames of focused play, then `cb(ms)`. Not run in throttled/unfocused windows. */
export function probeFrameTime(cb: (ms: number) => void) {
  probe = { dts: [], cb, skip: 120 };
}
function runProbe(raw: number) {
  if (!probe) return;
  if (document.visibilityState !== 'visible' || !document.hasFocus()) {
    probe.dts.length = 0;
    return;
  }
  if (probe.skip-- > 0) return;
  probe.dts.push(raw * 1000);
  if (probe.dts.length < 90) return;
  const s = probe.dts.sort((a, b) => a - b),
    cb = probe.cb;
  probe = null;
  cb(s[s.length >> 1]);
}

// ---------------------------------------------------------------------------------------------
// Grass density hook (terrain.ts registers it; pause.ts presets call it)
// ---------------------------------------------------------------------------------------------
export const perfHooks = {
  grassDensity: (_k: number) => {
    /* set by terrain.ts */
  },
};
let grassK = 1;
export function setGrassDensity(k: number) {
  grassK = k;
  perfHooks.grassDensity(k);
}
export const grassDensitySetting = () => grassK;

// ---------------------------------------------------------------------------------------------
// Per frame
// ---------------------------------------------------------------------------------------------
export const stats = { prewarmMs: -1, tinyShadowsOff: 0, farObjects: 0, hiddenObjects: 0, sweeps: 0, shadowSkipped: 0 };
let lastFrame = -1,
  sweepT = 1,
  lastNow = 0;
/** Call once per frame (cheap; safe to call twice: the second call in a frame is ignored). */
export function updatePerf(p: THREE.Vector3 = camera.position) {
  // once per rendered frame, however many callers
  if (renderer.info.render.frame === lastFrame) return;
  lastFrame = renderer.info.render.frame;
  const now = performance.now();
  const raw = lastNow ? Math.min((now - lastNow) / 1000, 0.25) : 0;
  lastNow = now;
  if (!warmed) prewarm();
  runProbe(raw);
  if ((farT -= raw) <= 0) {
    farT = 0.15;
    updateFar(p);
  }
  if ((sweepT -= raw) <= 0) {
    sweepT = 2;
    sweepShadows();
    stats.sweeps++;
  }
  if ((hideT -= raw) <= 0) {
    hideT = 0.25;
    updateHidden(camera.position);
  }
  stats.tinyShadowsOff = tinyOff;
  stats.farObjects = far.length;
  stats.hiddenObjects = hidden.size;
  stats.shadowSkipped = shadowSkipped;
}

(window as unknown as Record<string, unknown>).perf = {
  stats,
  far,
  hideOutside,
  setGrassDensity,
  sweepShadows,
  flags: perfFlags,
};
