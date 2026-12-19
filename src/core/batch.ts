import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { scene } from './engine';
import { staticBox, staticCylinder } from './physics';

/**
 * Collects static geometry with a color per piece and merges it into a few
 * meshes. Thousands of boxes (walls, merlons, houses) become ~2 draw calls.
 */
export class Batcher {
  /**
   * @param cell pieces are merged per square cell of this size (metres), so the camera and the shadow
   *   map can cull the parts of the world that are out of view instead of drawing everything always.
   */
  constructor(
    private makeMat?: () => THREE.Material,
    private cell = 64,
  ) {}
  private solid: THREE.BufferGeometry[] = [];
  private glow: THREE.BufferGeometry[] = [];
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private c = new THREE.Color();

  add(
    geo: THREE.BufferGeometry,
    color: THREE.ColorRepresentation,
    pos: THREE.Vector3Like,
    rot?: [number, number, number],
    scale?: THREE.Vector3Like,
    glow = false,
  ) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.deleteAttribute('uv');
    this.e.set(rot?.[0] ?? 0, rot?.[1] ?? 0, rot?.[2] ?? 0, 'YXZ');
    this.q.setFromEuler(this.e);
    this.m.compose(pos as THREE.Vector3, this.q, (scale as THREE.Vector3) ?? new THREE.Vector3(1, 1, 1));
    g.applyMatrix4(this.m);
    this.c.set(color);
    const n = g.attributes.position.count;
    const colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) colors.set([this.c.r, this.c.g, this.c.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    (glow ? this.glow : this.solid).push(g);
    return g;
  }

  box(
    w: number,
    h: number,
    d: number,
    color: THREE.ColorRepresentation,
    x: number,
    y: number,
    z: number,
    rotY = 0,
    glow = false,
  ) {
    return this.add(new THREE.BoxGeometry(w, h, d), color, { x, y, z }, [0, rotY, 0], undefined, glow);
  }

  /** Box that you also collide with. */
  solidBox(
    w: number,
    h: number,
    d: number,
    color: THREE.ColorRepresentation,
    x: number,
    y: number,
    z: number,
    rotY = 0,
  ) {
    this.box(w, h, d, color, x, y, z, rotY);
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
    staticBox(x, y, z, w / 2, h / 2, d / 2, q);
  }

  cyl(
    rTop: number,
    rBot: number,
    h: number,
    seg: number,
    color: THREE.ColorRepresentation,
    x: number,
    y: number,
    z: number,
    glow = false,
  ) {
    return this.add(new THREE.CylinderGeometry(rTop, rBot, h, seg), color, { x, y, z }, undefined, undefined, glow);
  }

  solidCyl(
    rTop: number,
    rBot: number,
    h: number,
    seg: number,
    color: THREE.ColorRepresentation,
    x: number,
    y: number,
    z: number,
  ) {
    this.cyl(rTop, rBot, h, seg, color, x, y, z);
    staticCylinder(x, y, z, h / 2, Math.max(rTop, rBot));
  }

  cone(
    r: number,
    h: number,
    seg: number,
    color: THREE.ColorRepresentation,
    x: number,
    y: number,
    z: number,
    glow = false,
  ) {
    return this.add(new THREE.ConeGeometry(r, h, seg), color, { x, y, z }, undefined, undefined, glow);
  }

  /** Triangular roof prism: length along local X, apex up. */
  roof(
    len: number,
    width: number,
    height: number,
    color: THREE.ColorRepresentation,
    x: number,
    y: number,
    z: number,
    rotY: number,
  ) {
    const g = new THREE.CylinderGeometry(1, 1, 1, 3);
    g.rotateZ(Math.PI / 2).rotateX(-Math.PI / 2);
    // base of the triangle sits at y = -0.5 before scaling
    const sy = height / 1.5;
    return this.add(g, color, { x, y: y + 0.5 * sy, z }, [0, rotY, 0], { x: len, y: sy, z: width / 1.732 });
  }

  build() {
    const solidMat =
      this.makeMat?.() ??
      new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85, metalness: 0.02 });
    // Glow pieces (windows, flames, crystals) are bright enough to trigger bloom.
    const glowMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
    for (const geo of this.cells(this.solid)) {
      const mesh = new THREE.Mesh(geo, solidMat);
      mesh.castShadow = mesh.receiveShadow = true;
      scene.add(mesh);
    }
    for (const geo of this.cells(this.glow)) scene.add(new THREE.Mesh(geo, glowMat));
    this.solid = [];
    this.glow = [];
  }

  /** Merge pieces per grid cell (by each piece's centre). */
  private cells(list: THREE.BufferGeometry[]) {
    const groups = new Map<string, THREE.BufferGeometry[]>();
    const c = new THREE.Vector3();
    for (const g of list) {
      g.computeBoundingBox();
      g.boundingBox!.getCenter(c);
      const key = `${Math.floor(c.x / this.cell)},${Math.floor(c.z / this.cell)}`;
      let arr = groups.get(key);
      if (!arr) groups.set(key, (arr = []));
      arr.push(g);
    }
    const out: THREE.BufferGeometry[] = [];
    for (const arr of groups.values()) {
      const m = mergeGeometries(arr);
      if (!m) continue;
      m.computeBoundingSphere();
      out.push(m);
    }
    return out;
  }
}

export const batch = new Batcher();

/** HDR color (values above 1 glow under bloom). */
export const hdr = (hex: number, k: number) => new THREE.Color(hex).multiplyScalar(k);

/**
 * Masonry: a world-space block pattern (staggered courses, mortar joints,
 * per-stone colour, edge wear, grime and moss near the ground), projected on
 * whichever axis a face points along. Turns plain boxes into stone walls.
 */
export function stoneMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader =
      'varying vec3 vSP;\nvarying vec3 vSN;\n' +
      sh.vertexShader.replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
       vSP = (modelMatrix * vec4(transformed, 1.0)).xyz;
       vSN = normalize(mat3(modelMatrix) * objectNormal);`,
      );
    sh.fragmentShader =
      `varying vec3 vSP;
      varying vec3 vSN;
      float sh2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float sn(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(sh2(i), sh2(i + vec2(1, 0)), u.x), mix(sh2(i + vec2(0, 1)), sh2(i + vec2(1, 1)), u.x), u.y);
      }
      ` +
      sh.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
       {
         vec3 an = abs(vSN);
         vec2 st = an.y > max(an.x, an.z) ? vSP.xz * vec2(1.0, 1.6) : (an.x > an.z ? vSP.zy : vSP.xy);
         vec2 uv = st / vec2(1.15, 0.58);
         float row = floor(uv.y);
         uv.x += mod(row, 2.0) * 0.5 + sh2(vec2(row, 3.0)) * 0.3;
         vec2 cell = floor(uv), f = fract(uv);
         float edge = min(min(f.x, 1.0 - f.x) * 1.15, min(f.y, 1.0 - f.y) * 0.58);
         float mortar = smoothstep(0.025, 0.06, edge);
         float bevel = smoothstep(0.03, 0.16, edge);
         float tint = 0.84 + sh2(cell) * 0.3;
         float grain = 0.9 + sn(vSP.xz * 3.0 + vSP.y * 2.0) * 0.2;
         vec3 c = diffuseColor.rgb * tint * grain * (0.78 + 0.22 * bevel);
         c = mix(c * 0.62, c, mortar);
         // rain streaks and moss creeping up from the ground
         float streak = sn(vec2(vSP.x * 1.7 + vSP.z * 1.7, vSP.y * 0.15));
         c *= 1.0 - smoothstep(0.55, 0.85, streak) * 0.18;
         float moss = (1.0 - smoothstep(0.2, 2.2, vSP.y + sn(vSP.xz * 0.8) * 1.2)) * step(an.y, 0.7);
         moss += smoothstep(0.75, 0.95, an.y) * smoothstep(0.6, 0.85, sn(vSP.xz * 0.9)) * 0.35;
         c = mix(c, vec3(0.26, 0.36, 0.17) * (0.8 + sh2(cell) * 0.3), clamp(moss, 0.0, 1.0) * 0.75);
         diffuseColor.rgb = c;
       }`,
      );
  };
  m.customProgramCacheKey = () => 'stone';
  return m;
}
export const stoneBatch = new Batcher(stoneMaterial);
