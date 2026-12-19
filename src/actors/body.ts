import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Look } from './humanoid';

/**
 * Builds a stylized character as ONE skinned mesh per material.
 *
 * Every part (thigh, sleeve, ear, buckle...) is placed on a bone in bind pose.
 * Parts that cross a joint (thigh -> knee, forearm -> elbow, waist -> hips)
 * get blended skin weights, so elbows and knees bend smoothly instead of
 * looking like separate robot segments.
 */

export interface Rig {
  root: THREE.Object3D;
  body: THREE.Bone;
  hips: THREE.Bone;
  torso: THREE.Bone;
  neck: THREE.Bone;
  head: THREE.Bone;
  eyes: THREE.Bone;
  /** Lower lip and mouth (opens for speech); plume crest (springs with motion). */
  mouth: THREE.Bone;
  plume: THREE.Bone;
  armR: THREE.Bone;
  armL: THREE.Bone;
  elbowR: THREE.Bone;
  elbowL: THREE.Bone;
  handR: THREE.Bone;
  handL: THREE.Bone;
  legR: THREE.Bone;
  legL: THREE.Bone;
  kneeR: THREE.Bone;
  kneeL: THREE.Bone;
  footR: THREE.Bone;
  footL: THREE.Bone;
}

type Kind = 'matte' | 'metal' | 'glow' | 'cloth';
/** Smoothly hand a part over to another bone along the part's local Y axis. */
export interface Blend {
  to: THREE.Bone;
  from: number;
  until: number;
  max?: number;
}

const geoCache = new Map<string, THREE.BufferGeometry>();
function cached(key: string, make: () => THREE.BufferGeometry) {
  let g = geoCache.get(key);
  if (!g) {
    g = make();
    if (g.index) g = g.toNonIndexed();
    g.deleteAttribute('uv');
    geoCache.set(key, g);
  }
  return g;
}

/** Lathe from a [y, radius] profile (bottom to top), smoothed with a spline. */
function profile(pts: [number, number][], seg: number, n = 18) {
  const curve = new THREE.SplineCurve(pts.map(([y, r]) => new THREE.Vector2(r, y)));
  const p = curve.getPoints(n).map((v) => new THREE.Vector2(Math.max(0, v.x), v.y));
  p[0].x = 0;
  p[p.length - 1].x = 0;
  const g = new THREE.LatheGeometry(p, seg);
  g.computeVertexNormals();
  return g;
}

export const G = {
  sphere: (r: number, ws = 16, hs = 12) => cached(`s${r}_${ws}_${hs}`, () => new THREE.SphereGeometry(r, ws, hs)),
  cap: (r: number, len: number, seg = 12) =>
    cached(`c${r}_${len}_${seg}`, () => new THREE.CapsuleGeometry(r, len, 4, seg)),
  cyl: (rt: number, rb: number, h: number, seg = 16, open = false) =>
    cached(`y${rt}_${rb}_${h}_${seg}${open}`, () => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open)),
  dome: (r: number, cover: number, ws = 18) =>
    cached(`d${r}_${cover}_${ws}`, () => new THREE.SphereGeometry(r, ws, 10, 0, Math.PI * 2, 0, Math.PI * cover)),
  partSphere: (r: number, phi: number, phiLen: number, th: number, thLen: number) =>
    cached(`ps${r}_${phi}_${phiLen}_${th}_${thLen}`, () => new THREE.SphereGeometry(r, 16, 10, phi, phiLen, th, thLen)),
  torus: (r: number, t: number, arc = Math.PI * 2) =>
    cached(`t${r}_${t}_${arc}`, () => new THREE.TorusGeometry(r, t, 6, 22, arc)),
  cone: (r: number, h: number, seg = 12) => cached(`k${r}_${h}_${seg}`, () => new THREE.ConeGeometry(r, h, seg)),
  box: (x: number, y: number, z: number) => cached(`b${x}_${y}_${z}`, () => new THREE.BoxGeometry(x, y, z)),
  lathe: (key: string, pts: [number, number][], seg = 14) => cached(`l${key}`, () => profile(pts, seg)),
  rock: (r: number, seed: number) =>
    cached(`r${r}_${seed}`, () => {
      const g = new THREE.DodecahedronGeometry(r, 1);
      const p = g.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i),
          y = p.getY(i),
          z = p.getZ(i);
        const n = Math.sin(x * 12.9 + y * 78.2 + z * 37.7 + seed) * 0.5 + 0.5;
        const n2 = Math.sin(x * 31.1 - y * 17.3 + z * 9.1 + seed * 3) * 0.5 + 0.5;
        const k = 0.82 + n * 0.22 + n2 * 0.1;
        p.setXYZ(i, x * k, y * k, z * k);
      }
      g.computeVertexNormals();
      return g;
    }),
};

// Body part profiles ([y, radius], bone-local, bottom -> top)
const THIGH: [number, number][] = [
  [-0.47, 0],
  [-0.455, 0.05],
  [-0.42, 0.064],
  [-0.3, 0.079],
  [-0.14, 0.094],
  [-0.02, 0.1],
  [0.05, 0.08],
  [0.08, 0],
];
const CALF: [number, number][] = [
  [-0.42, 0],
  [-0.41, 0.046],
  [-0.36, 0.048],
  [-0.24, 0.062],
  [-0.12, 0.074],
  [-0.03, 0.068],
  [0.03, 0.06],
  [0.06, 0],
];
const UPPER_ARM: [number, number][] = [
  [-0.4, 0],
  [-0.385, 0.047],
  [-0.32, 0.054],
  [-0.18, 0.062],
  [-0.05, 0.072],
  [0.03, 0.068],
  [0.075, 0],
];
const FOREARM: [number, number][] = [
  [-0.33, 0],
  [-0.32, 0.036],
  [-0.27, 0.04],
  [-0.15, 0.054],
  [-0.04, 0.056],
  [0.03, 0.048],
  [0.06, 0],
];
const TORSO: [number, number][] = [
  [-0.06, 0],
  [-0.02, 0.15],
  [0.08, 0.158],
  [0.2, 0.15],
  [0.32, 0.168],
  [0.44, 0.188],
  [0.53, 0.176],
  [0.59, 0.12],
  [0.62, 0.065],
  [0.64, 0],
];
const HEAD: [number, number][] = [
  [0.02, 0],
  [0.04, 0.07],
  [0.09, 0.13],
  [0.16, 0.172],
  [0.25, 0.186],
  [0.33, 0.168],
  [0.39, 0.12],
  [0.425, 0.05],
  [0.43, 0],
];
const SKIRT = (len: number, flare: number): [number, number][] => [
  [-len, 0],
  [-len + 0.001, 0.19 + flare],
  [-len * 0.6, 0.19 + flare * 0.7],
  [-len * 0.25, 0.185 + flare * 0.3],
  [0.04, 0.17],
  [0.08, 0],
];

class Kit {
  private parts: { bone: THREE.Bone; g: THREE.BufferGeometry; kind: Kind; blend?: Blend }[] = [];
  private m = new THREE.Matrix4();
  private c = new THREE.Color();

  add(
    bone: THREE.Bone,
    geo: THREE.BufferGeometry,
    color: number,
    kind: Kind,
    pos: [number, number, number],
    rot: [number, number, number] = [0, 0, 0],
    scale: [number, number, number] = [1, 1, 1],
    blend?: Blend,
  ) {
    const g = geo.clone();
    this.m.compose(
      new THREE.Vector3(...pos),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2])),
      new THREE.Vector3(...scale),
    );
    g.applyMatrix4(this.m);
    this.c.set(color);
    const n = g.attributes.position.count;
    const col = new Float32Array(n * 3);
    const nor = g.attributes.normal;
    for (let i = 0; i < n; i++) {
      // baked "sky light": undersides a little darker, which reads as ambient occlusion
      const ao = kind === 'glow' ? 1 : 0.78 + 0.22 * (nor.getY(i) * 0.5 + 0.5);
      col[i * 3] = this.c.r * ao;
      col[i * 3 + 1] = this.c.g * ao;
      col[i * 3 + 2] = this.c.b * ao;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.parts.push({ bone, g, kind, blend });
  }

  /** Bind everything to the skeleton. The root must be at the origin, unscaled. */
  build(root: THREE.Object3D, mats: Record<Kind, THREE.Material>) {
    root.updateMatrixWorld(true);
    const bones: THREE.Bone[] = [];
    root.traverse((o) => {
      if ((o as THREE.Bone).isBone) bones.push(o as THREE.Bone);
    });
    const index = new Map(bones.map((b, i) => [b, i]));
    const byKind: Record<Kind, THREE.BufferGeometry[]> = { matte: [], metal: [], glow: [], cloth: [] };
    for (const { bone, g, kind, blend } of this.parts) {
      const n = g.attributes.position.count;
      const si = new Uint16Array(n * 4),
        sw = new Float32Array(n * 4);
      const pos = g.attributes.position;
      const a = index.get(bone)!,
        b = blend ? index.get(blend.to)! : 0;
      for (let i = 0; i < n; i++) {
        let w = 0;
        if (blend) {
          const y = pos.getY(i);
          const t = Math.min(1, Math.max(0, (y - blend.from) / (blend.until - blend.from)));
          w = t * t * (3 - 2 * t) * (blend.max ?? 1);
        }
        si[i * 4] = a;
        sw[i * 4] = 1 - w;
        si[i * 4 + 1] = b;
        sw[i * 4 + 1] = w;
      }
      g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
      g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
      g.applyMatrix4(bone.matrixWorld);
      byKind[kind].push(g);
    }
    const skeleton = new THREE.Skeleton(bones);
    const meshes: THREE.SkinnedMesh[] = [];
    byKind.matte.push(...byKind.cloth);
    for (const kind of ['matte', 'metal', 'glow'] as Kind[]) {
      if (!byKind[kind].length) continue;
      const mesh = new THREE.SkinnedMesh(mergeGeometries(byKind[kind]), mats[kind]);
      mesh.castShadow = kind !== 'glow';
      mesh.receiveShadow = kind !== 'glow';
      root.add(mesh);
      mesh.bind(skeleton);
      // a generous fixed bound: poses never leave it, and culling stays cheap
      mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 2.2);
      meshes.push(mesh);
    }
    return meshes;
  }
}

/** Soft warm rim light, so characters separate from the background like in stylized games. */
export function addRim(m: THREE.MeshStandardMaterial, strength: number, color = new THREE.Color(1.0, 0.78, 0.55)) {
  m.userData.rim = color.clone().multiplyScalar(strength); // merge.ts bakes it per vertex
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uRim = { value: color.clone().multiplyScalar(strength) };
    sh.fragmentShader =
      'uniform vec3 uRim;\n' +
      sh.fragmentShader.replace(
        '#include <opaque_fragment>',
        `{ float rim = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
         outgoingLight += uRim * rim * diffuseColor.rgb; }
       #include <opaque_fragment>`,
      );
  };
  m.customProgramCacheKey = () => `rim${strength.toFixed(2)}`;
}

export function buildBody(L: Look, r: Rig) {
  const kit = new Kit();
  const rock = !!L.bulky,
    bone = !!L.bony;
  const matte = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: rock ? 0.95 : 0.75,
    flatShading: rock,
  });
  const metal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.8 });
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  addRim(matte, rock ? 0.25 : 0.4);
  addRim(metal, 0.3);
  const mats = { matte, metal, glow, cloth: matte };

  if (L.treant) buildTreant(kit, L, r);
  else if (rock) buildRock(kit, L, r);
  else if (bone) buildBone(kit, L, r);
  else buildPerson(kit, L, r);

  kit.build(r.root, mats);
  glow.color.setScalar(3.5);

  let cape: THREE.Group | null = null;
  if (L.cape !== undefined) {
    cape = new THREE.Group();
    cape.position.set(0, 0.56, -0.15);
    r.torso.add(cape);
    const g = new THREE.PlaneGeometry(0.5, 1.02, 6, 12);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i);
      const down = 0.5 - y;
      // wraps around the back, flares out, with soft vertical folds
      p.setZ(i, -x * x * 0.8 - down * 0.05 - Math.cos(x * 26) * 0.012 * down);
      p.setX(i, x * (1 + down * 0.4));
    }
    g.translate(0, -0.5, 0);
    g.computeVertexNormals();
    const capeMat = new THREE.MeshStandardMaterial({ color: L.cape, roughness: 0.85, side: THREE.DoubleSide });
    addRim(capeMat, 0.35);
    const mesh = new THREE.Mesh(g, capeMat);
    mesh.castShadow = true;
    cape.add(mesh);
    // gold clasps at the shoulders
    // (both in one mesh: one draw call)
    const clasps = mergeGeometries(
      [-1, 1].map((sx) => new THREE.SphereGeometry(0.04, 10, 8).translate(sx * 0.2, 0.0, 0.04)),
    )!;
    cape.add(
      new THREE.Mesh(clasps, new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 0.85, roughness: 0.3 })),
    );
  }
  return {
    glow,
    materials: [
      matte,
      metal,
      ...(cape ? [(cape.children[0] as THREE.Mesh).material as THREE.MeshStandardMaterial] : []),
    ],
    cape,
  };
}

const shade = (c: number, k: number) => new THREE.Color(c).multiplyScalar(k).getHex();

// ---------------------------------------------------------------- people
function buildPerson(kit: Kit, L: Look, r: Rig) {
  const top = L.shirt;
  const skin = L.skin;
  const armored = L.armor !== undefined;
  const steel = L.armor ?? 0xa0a8b0;
  const trousers = L.pants;
  const boot = L.boots;
  const leather = L.belt ?? 0x4a3020;
  const sleeve = L.sleeves ?? top;

  // --- legs: tapered thigh + calf that bend smoothly at the knee, boots with cuffs
  for (const [leg, knee, foot] of [
    [r.legR, r.kneeR, r.footR],
    [r.legL, r.kneeL, r.footL],
  ] as const) {
    kit.add(leg, G.lathe('thigh', THIGH), trousers, 'cloth', [0, 0, 0], [0, 0, 0], [1, 1, 0.95], {
      to: knee,
      from: -0.32,
      until: -0.47,
    });
    kit.add(knee, G.lathe('calf', CALF), trousers, 'cloth', [0, 0, 0], [0, 0, 0], [1, 1, 1], {
      to: leg,
      from: -0.06,
      until: 0.06,
      max: 0.5,
    });
    // boot shaft over the lower calf, folded cuff
    kit.add(knee, G.cyl(0.064, 0.056, 0.22, 14), boot, 'matte', [0, -0.29, 0], [0, 0, 0], [1, 1, 1], {
      to: foot,
      from: -0.36,
      until: -0.42,
    });
    kit.add(knee, G.torus(0.067, 0.022), shade(boot, 1.25), 'matte', [0, -0.18, 0], [Math.PI / 2, 0, 0]);
    // foot: rounded toe, heel and sole
    kit.add(foot, G.sphere(0.068, 14, 10), boot, 'matte', [0, -0.03, 0.06], [0, 0, 0], [0.92, 0.72, 1.55]);
    kit.add(foot, G.sphere(0.06, 12, 8), boot, 'matte', [0, -0.025, -0.03], [0, 0, 0], [1, 0.9, 1]);
    kit.add(foot, G.box(0.11, 0.022, 0.24), shade(boot, 0.55), 'matte', [0, -0.07, 0.04]);
    if (armored) {
      kit.add(knee, G.sphere(0.07, 12, 8), steel, 'metal', [0, 0.0, 0.045], [0, 0, 0], [1, 1, 0.8]); // knee cop
      kit.add(
        knee,
        G.partSphere(0.075, Math.PI * 0.1, Math.PI * 0.8, 0.3, 1.6),
        steel,
        'metal',
        [0, -0.12, -0.012],
        [0, 0, 0],
        [1, 1.6, 1],
      ); // greave
      kit.add(
        leg,
        G.partSphere(0.105, Math.PI * 0.08, Math.PI * 0.84, 0.25, 1.4),
        steel,
        'metal',
        [0, -0.15, 0.0],
        [0, 0, 0],
        [1, 1.5, 1],
      ); // cuisse
    }
  }

  // --- hips/pelvis, blended into the torso
  kit.add(r.hips, G.sphere(0.17, 18, 12), trousers, 'cloth', [0, 0.0, 0], [0, 0, 0], [1.2, 0.72, 0.92]);

  // --- torso: one smooth lathe from waist to neck, bending at the waist
  const chest = armored ? shade(top, 0.9) : top;
  kit.add(r.torso, G.lathe('torso', TORSO, 18), chest, 'cloth', [0, 0, 0], [0, 0, 0], [1.18, 1, 0.8], {
    to: r.hips,
    from: 0.16,
    until: -0.02,
    max: 0.7,
  });
  // shoulder caps so the arm joint looks rounded at any angle
  for (const sx of [-1, 1])
    kit.add(r.torso, G.sphere(0.07, 12, 10), sleeve, 'cloth', [sx * 0.25, 0.52, 0], [0, 0, 0], [1.05, 0.85, 0.95]);
  // collar / neckline
  kit.add(
    r.torso,
    G.torus(0.085, 0.024),
    shade(top, 0.8),
    'cloth',
    [0, 0.6, 0.0],
    [Math.PI / 2 + 0.25, 0, 0],
    [1.05, 1, 1],
  );
  if (!armored && L.dress === undefined) {
    // front lacing
    kit.add(r.torso, G.cap(0.006, 0.14, 4), 0xe8dcc0, 'matte', [0, 0.47, 0.145], [0.15, 0, 0]);
    for (let i = 0; i < 3; i++)
      kit.add(r.torso, G.cap(0.005, 0.05, 4), 0xe8dcc0, 'matte', [0, 0.43 + i * 0.045, 0.148], [0, 0, Math.PI / 2]);
  }

  if (armored) {
    // breastplate, gorget, layered pauldrons, tabard with an emblem
    kit.add(
      r.torso,
      G.partSphere(0.22, Math.PI * 0.05, Math.PI * 0.9, 0.35, 1.5),
      steel,
      'metal',
      [0, 0.33, 0.0],
      [0, 0, 0],
      [1.08, 1.05, 0.82],
    );
    kit.add(r.torso, G.torus(0.09, 0.03), steel, 'metal', [0, 0.6, 0], [Math.PI / 2, 0, 0], [1.1, 1, 1]);
    for (const sx of [-1, 1]) {
      kit.add(r.torso, G.dome(0.13, 0.42), steel, 'metal', [sx * 0.28, 0.555, 0], [0, 0, sx * -0.5], [1.05, 0.85, 1.1]);
      kit.add(
        r.torso,
        G.dome(0.12, 0.35),
        shade(steel, 0.85),
        'metal',
        [sx * 0.31, 0.5, 0],
        [0, 0, sx * -0.7],
        [1.05, 0.8, 1.05],
      );
      kit.add(r.torso, G.sphere(0.018, 6, 4), 0xd4af37, 'metal', [sx * 0.32, 0.6, 0.04]);
    }
    kit.add(r.torso, G.box(0.24, 0.5, 0.02), top, 'cloth', [0, 0.22, 0.17], [-0.06, 0, 0]);
    kit.add(r.hips, G.box(0.22, 0.32, 0.02), top, 'cloth', [0, -0.14, 0.17], [0.08, 0, 0]);
    kit.add(r.torso, G.box(0.24, 0.025, 0.025), 0xd4af37, 'metal', [0, -0.02, 0.18]);
    // emblem: a gold sun on the tabard
    kit.add(r.torso, G.cyl(0.05, 0.05, 0.012, 16), 0xd4af37, 'metal', [0, 0.3, 0.185], [Math.PI / 2 - 0.06, 0, 0]);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      kit.add(
        r.torso,
        G.cone(0.016, 0.045, 4),
        0xd4af37,
        'metal',
        [Math.cos(a) * 0.075, 0.3 + Math.sin(a) * 0.075, 0.183],
        [0, 0, a - Math.PI / 2],
      );
    }
    // chainmail skirt
    kit.add(
      r.hips,
      G.lathe('mail', SKIRT(0.24, 0.06), 18),
      0x6c7078,
      'metal',
      [0, -0.02, 0],
      [0, 0, 0],
      [1.1, 1, 0.95],
    );
  }

  // belt with buckle and pouch
  kit.add(r.torso, G.torus(0.165, 0.03), leather, 'matte', [0, 0.04, 0], [Math.PI / 2, 0, 0], [1.16, 0.84, 1]);
  kit.add(r.torso, G.box(0.065, 0.055, 0.02), 0xd4af37, 'metal', [0, 0.04, 0.145]);
  kit.add(r.torso, G.box(0.035, 0.03, 0.022), leather, 'matte', [0, 0.04, 0.152]);
  kit.add(r.hips, G.sphere(0.055, 10, 8), shade(leather, 1.2), 'matte', [0.16, -0.06, 0.07], [0, 0, 0], [0.8, 1, 0.6]);
  kit.add(
    r.hips,
    G.sphere(0.035, 8, 6),
    shade(leather, 0.9),
    'matte',
    [0.165, -0.015, 0.075],
    [0, 0, 0],
    [1.1, 0.5, 0.8],
  );
  if (L.apron !== undefined) {
    kit.add(r.torso, G.box(0.27, 0.42, 0.02), L.apron, 'cloth', [0, 0.28, 0.16], [-0.05, 0, 0]);
    kit.add(r.hips, G.box(0.3, 0.42, 0.02), L.apron, 'cloth', [0, -0.18, 0.175], [0.05, 0, 0]);
    kit.add(
      r.torso,
      G.cap(0.008, 0.38, 4),
      shade(L.apron, 0.7),
      'cloth',
      [0, 0.58, 0.05],
      [0, 0, Math.PI / 2],
      [1, 1, 1],
    );
  }

  // skirt / tunic / dress hang from the hips with a hem trim
  if (L.dress !== undefined) {
    const long = L.dressLength ?? 0.7;
    kit.add(
      r.hips,
      G.lathe(`dress${long}`, SKIRT(long, long * 0.22), 20),
      L.dress,
      'cloth',
      [0, 0.04, 0],
      [0, 0, 0],
      [1.1, 1, 1],
    );
    kit.add(
      r.hips,
      G.torus(0.2 + long * 0.22, 0.016),
      shade(L.dress, 0.72),
      'cloth',
      [0, 0.06 - long, 0],
      [Math.PI / 2, 0, 0],
      [1.1, 1, 1],
    );
    // bodice lacing
    kit.add(r.torso, G.box(0.16, 0.24, 0.02), shade(L.dress, 0.85), 'cloth', [0, 0.28, 0.145], [-0.1, 0, 0]);
    for (let i = 0; i < 4; i++) kit.add(r.torso, G.sphere(0.011, 6, 4), 0xd4af37, 'metal', [0, 0.2 + i * 0.055, 0.158]);
  } else if (L.tunic !== false && !armored) {
    kit.add(r.hips, G.lathe('tunic', SKIRT(0.26, 0.05), 18), top, 'cloth', [0, 0.02, 0], [0, 0, 0], [1.1, 1, 0.95]);
    kit.add(
      r.hips,
      G.torus(0.235, 0.014),
      shade(top, 0.7),
      'cloth',
      [0, -0.235, 0],
      [Math.PI / 2, 0, 0],
      [1.1, 0.95, 1],
    );
  }

  // --- arms: shaped upper arm, forearm with a cuff, real hands
  for (const [arm, elbow, hand] of [
    [r.armR, r.elbowR, r.handR],
    [r.armL, r.elbowL, r.handL],
  ] as const) {
    kit.add(arm, G.lathe('uarm', UPPER_ARM), sleeve, 'cloth', [0, 0, 0], [0, 0, 0], [1, 1, 1], {
      to: elbow,
      from: -0.26,
      until: -0.4,
    });
    const fore = armored ? steel : (L.forearm ?? sleeve);
    kit.add(elbow, G.lathe('farm', FOREARM), fore, armored ? 'metal' : 'cloth', [0, 0, 0], [0, 0, 0], [1, 1, 1], {
      to: arm,
      from: -0.05,
      until: 0.06,
      max: 0.5,
    });
    if (armored) {
      kit.add(elbow, G.sphere(0.06, 10, 8), steel, 'metal', [0, 0.0, -0.03], [0, 0, 0], [1, 1, 0.9]); // couter
      kit.add(elbow, G.cyl(0.058, 0.05, 0.07, 12), shade(steel, 0.85), 'metal', [0, -0.29, 0]); // gauntlet cuff
    } else {
      kit.add(elbow, G.torus(0.044, 0.014), shade(fore, 0.75), 'cloth', [0, -0.27, 0], [Math.PI / 2, 0, 0]);
    }
    const handColor = armored ? 0x3a2a1e : skin;
    buildHand(kit, hand, handColor);
  }

  buildHead(kit, L, r);
}

/** A relaxed fist: palm, curled finger row with knuckles, and a thumb. */
function buildHand(kit: Kit, hand: THREE.Bone, color: number) {
  kit.add(hand, G.sphere(0.045, 12, 10), color, 'matte', [0, -0.025, 0], [0, 0, 0], [0.75, 1.15, 1.05]);
  kit.add(hand, G.cap(0.022, 0.05, 8), color, 'matte', [0, -0.06, 0.03], [0, 0, Math.PI / 2], [1, 1, 1.1]);
  for (let i = 0; i < 4; i++) kit.add(hand, G.sphere(0.017, 6, 5), color, 'matte', [-0.033 + i * 0.022, -0.05, 0.045]);
  kit.add(hand, G.cap(0.016, 0.035, 6), color, 'matte', [0.035, -0.035, 0.03], [0.5, 0, -0.5]);
}

function buildHead(kit: Kit, L: Look, r: Rig) {
  const h = r.head,
    e = r.eyes;
  const skin = L.skin;
  const hair = L.hair;
  // neck (blends into the head)
  kit.add(r.neck, G.cyl(0.058, 0.066, 0.14, 12), skin, 'matte', [0, 0.04, 0], [0, 0, 0], [1, 1, 0.95], {
    to: h,
    from: 0.02,
    until: 0.1,
    max: 0.6,
  });
  // egg-shaped skull with a jaw, cheeks, ears
  kit.add(h, G.lathe('head', HEAD, 22), skin, 'matte', [0, 0, 0.005], [0, 0, 0], [0.92, 1, 0.98]);
  kit.add(h, G.sphere(0.1, 14, 10), skin, 'matte', [0, 0.1, 0.06], [0, 0, 0], [1.2, 0.85, 1]); // jaw
  for (const sx of [-1, 1]) {
    kit.add(h, G.sphere(0.05, 10, 8), skin, 'matte', [sx * 0.085, 0.15, 0.115], [0, 0, 0], [1, 0.8, 0.7]); // cheek
    kit.add(h, G.sphere(0.04, 10, 8), skin, 'matte', [sx * 0.172, 0.2, -0.005], [0, sx * 0.3, 0], [0.45, 1.05, 0.8]); // ear
    kit.add(h, G.sphere(0.022, 8, 6), shade(skin, 0.82), 'matte', [sx * 0.178, 0.2, 0.0], [0, 0, 0], [0.4, 0.8, 0.6]);
  }
  // eyes on their own bone (so they can blink): white, iris, pupil, catch-light
  const eyeY = 0.215;
  for (const sx of [-1, 1]) {
    const x = sx * 0.066;
    kit.add(e, G.sphere(0.03, 14, 10), 0xf6f1ea, 'matte', [x, 0, -0.012], [0, 0, 0], [1.1, 0.95, 0.65]);
    kit.add(e, G.sphere(0.019, 12, 10), L.eyeColor ?? 0x4a3020, 'matte', [x, -0.002, 0.004], [0, 0, 0], [1, 1.08, 0.5]);
    kit.add(e, G.sphere(0.009, 8, 6), 0x0a0605, 'matte', [x, -0.002, 0.012], [0, 0, 0], [1, 1, 0.5]);
    kit.add(e, G.sphere(0.0055, 6, 4), 0xffffff, 'glow', [x + 0.007, 0.007, 0.016]);
    // upper lid (skin) and lash line give a calm, natural look instead of a stare
    kit.add(
      h,
      G.partSphere(0.034, 0, Math.PI * 2, 0, Math.PI * 0.42),
      skin,
      'matte',
      [x, eyeY + 0.002, 0.155],
      [0.35, 0, 0],
      [1.12, 1, 0.75],
    );
    kit.add(
      h,
      G.torus(0.03, 0.0045, Math.PI),
      0x2a1a12,
      'matte',
      [x, eyeY + 0.003, 0.164],
      [0.2, 0, 0],
      [1.08, 0.75, 1],
    );
    // brows
    kit.add(
      h,
      G.cap(0.011, 0.05, 6),
      hair ?? 0x3a2a1e,
      'matte',
      [sx * 0.07, eyeY + 0.058, 0.168],
      [0, 0, Math.PI / 2 + sx * 0.14],
      [1, 1, 0.7],
    );
  }
  // nose with bridge, mouth with lips
  kit.add(h, G.cap(0.018, 0.04, 8), skin, 'matte', [0, 0.18, 0.18], [-0.35, 0, 0]);
  kit.add(h, G.sphere(0.024, 10, 8), skin, 'matte', [0, 0.158, 0.19], [0, 0, 0], [1.1, 0.85, 0.9]);
  kit.add(
    h,
    G.torus(0.028, 0.007, Math.PI * 0.8),
    0x9a4a40,
    'matte',
    [0, 0.118, 0.176],
    [0, 0, Math.PI * 1.1],
    [1, 0.55, 1],
  );
  // the lower lip rides the mouth bone (at 0, 0.11, 0.17), which drops open to speak
  kit.add(h, G.sphere(0.02, 10, 6), 0x3a1612, 'matte', [0, 0.104, 0.164], [0, 0, 0], [1.0, 0.6, 0.45]); // inside of the mouth, shows when the lip drops
  kit.add(r.mouth, G.cap(0.008, 0.035, 6), 0xb0605a, 'matte', [0, -0.007, 0.003], [0, 0, Math.PI / 2]);
  if (L.blush)
    for (const sx of [-1, 1])
      kit.add(h, G.sphere(0.028, 8, 6), 0xf09a8a, 'matte', [sx * 0.105, 0.152, 0.152], [0, 0, 0], [1, 0.6, 0.3]);

  // hair: a cap plus layered locks so it reads as hair, not a helmet
  if (hair !== undefined && L.helmet === undefined && L.hood === undefined) {
    const style = L.hairStyle ?? 'short';
    const hl = shade(hair, 1.25);
    if (style !== 'bald') {
      kit.add(h, G.dome(0.2, 0.55, 22), hair, 'matte', [0, 0.235, -0.008], [-0.3, 0, 0], [0.96, 1.03, 1.02]);
      // locks around the sides and back
      for (let i = 0; i < 9; i++) {
        const a = Math.PI * 0.05 + (i / 8) * Math.PI * 0.9;
        kit.add(
          h,
          G.cap(0.04, 0.09, 8),
          i % 2 ? hair : hl,
          'matte',
          [Math.cos(a) * 0.172, 0.22, Math.sin(a) * -0.175 - 0.01],
          [Math.sin(a) * -0.25, 0, Math.cos(a) * 0.3],
        );
      }
      // fringe: a few swept clumps
      for (let i = 0; i < 4; i++) {
        kit.add(
          h,
          G.cap(0.034, 0.08, 8),
          i % 2 ? hl : hair,
          'matte',
          [-0.09 + i * 0.06, 0.35 - Math.abs(i - 1.5) * 0.012, 0.15],
          [0.9, 0, -0.6 + i * 0.12],
          [1, 1, 0.75],
        );
      }
    }
    if (style === 'long') {
      for (let i = 0; i < 7; i++) {
        const x = -0.15 + i * 0.05;
        kit.add(
          h,
          G.cap(0.045, 0.22, 8),
          i % 2 ? hair : hl,
          'matte',
          [x, 0.06, -0.1 - (1 - Math.abs(x) * 4) * 0.03],
          [0.22, 0, x * 0.6],
          [1, 1, 0.8],
        );
      }
    }
    if (style === 'bun') {
      kit.add(h, G.sphere(0.085, 14, 10), hair, 'matte', [0, 0.38, -0.13]);
      kit.add(h, G.torus(0.06, 0.012), hl, 'matte', [0, 0.36, -0.12], [0.9, 0, 0]);
    }
    if (style === 'ponytail') {
      kit.add(h, G.torus(0.035, 0.012), 0x8e1f2b, 'matte', [0, 0.27, -0.2], [0.5, 0, 0]);
      kit.add(h, G.cap(0.05, 0.16, 8), hair, 'matte', [0, 0.18, -0.24], [0.4, 0, 0]);
      kit.add(h, G.cap(0.04, 0.12, 8), hl, 'matte', [0, 0.06, -0.27], [0.15, 0, 0]);
    }
    if (style === 'spiky') {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        kit.add(
          h,
          G.cone(0.05, 0.15, 6),
          i % 2 ? hair : hl,
          'matte',
          [Math.cos(a) * 0.1, 0.38, Math.sin(a) * 0.09 - 0.03],
          [Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6],
        );
      }
    }
    if (style === 'bald') {
      kit.add(
        h,
        G.partSphere(0.2, Math.PI * 0.75, Math.PI * 1.5, Math.PI * 0.4, Math.PI * 0.25),
        hair,
        'matte',
        [0, 0.2, 0],
        [0, 0, 0],
        [1.03, 1.05, 1.03],
      );
    }
  }
  if (L.beard !== undefined) {
    kit.add(h, G.sphere(0.12, 14, 10), L.beard, 'matte', [0, 0.085, 0.09], [0.2, 0, 0], [1.22, 1.05, 0.8]);
    for (let i = 0; i < 5; i++)
      kit.add(
        h,
        G.cap(0.03, 0.06, 6),
        shade(L.beard, i % 2 ? 1.15 : 0.9),
        'matte',
        [-0.07 + i * 0.035, 0.03, 0.15],
        [0.3, 0, (i - 2) * 0.15],
      );
    // moustache
    for (const sx of [-1, 1])
      kit.add(h, G.cap(0.016, 0.05, 6), L.beard, 'matte', [sx * 0.03, 0.13, 0.19], [0, 0, Math.PI / 2 - sx * 0.4]);
  }
  if (L.hood !== undefined) {
    kit.add(h, G.dome(0.232, 0.3, 20), L.hood, 'cloth', [0, 0.215, -0.01], [-0.15, 0, 0]);
    kit.add(
      h,
      G.partSphere(0.235, Math.PI / 2 + 0.75, Math.PI * 2 - 1.5, Math.PI * 0.25, Math.PI * 0.42),
      L.hood,
      'cloth',
      [0, 0.215, -0.01],
      [-0.15, 0, 0],
    );
    kit.add(h, G.cone(0.11, 0.3, 10), L.hood, 'cloth', [0, 0.14, -0.25], [-2.2, 0, 0]);
    kit.add(r.torso, G.torus(0.14, 0.035), L.hood, 'cloth', [0, 0.58, -0.01], [Math.PI / 2 + 0.2, 0, 0], [1.1, 1, 1]);
  }
  if (L.hat === 'straw') {
    kit.add(h, G.cyl(0.36, 0.4, 0.02, 24), 0xe0c070, 'matte', [0, 0.35, 0]);
    kit.add(h, G.torus(0.39, 0.012), 0xcaa858, 'matte', [0, 0.35, 0], [Math.PI / 2, 0, 0]);
    kit.add(
      h,
      G.lathe(
        'strawtop',
        [
          [0, 0],
          [0.002, 0.2],
          [0.08, 0.18],
          [0.14, 0.15],
          [0.15, 0],
        ],
        18,
      ),
      0xe0c070,
      'matte',
      [0, 0.35, 0],
    );
    kit.add(h, G.cyl(0.198, 0.2, 0.04, 18), 0xb0402a, 'matte', [0, 0.38, 0]);
  }
  if (L.hat === 'cap') {
    const c = L.hatColor ?? 0x8e1f2b;
    kit.add(h, G.dome(0.21, 0.45, 20), c, 'cloth', [0, 0.235, 0], [-0.25, 0, 0], [1.05, 1, 1.05]);
    kit.add(h, G.torus(0.19, 0.03), shade(c, 0.75), 'cloth', [0, 0.3, 0.01], [Math.PI / 2 + 0.2, 0, 0], [1.05, 1, 1]);
    kit.add(h, G.cone(0.02, 0.25, 6), 0xf2e6c8, 'matte', [0.12, 0.42, -0.1], [0.4, 0, -0.9]); // feather
  }
  if (L.helmet !== undefined) {
    // bascinet: dome, brow band with rivets, nasal guard, cheek plates, crest
    const hm = L.helmet;
    kit.add(h, G.dome(0.218, 0.52, 22), hm, 'metal', [0, 0.215, 0], [0, 0, 0], [1, 1.08, 1.05]);
    kit.add(h, G.torus(0.212, 0.016), shade(hm, 0.8), 'metal', [0, 0.245, 0], [Math.PI / 2, 0, 0], [1, 1.04, 1]);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      kit.add(h, G.sphere(0.009, 6, 4), 0xd4af37, 'metal', [Math.sin(a) * 0.226, 0.245, Math.cos(a) * 0.226]);
    }
    kit.add(h, G.box(0.03, 0.13, 0.02), hm, 'metal', [0, 0.2, 0.218]);
    for (const sx of [-1, 1]) {
      kit.add(
        h,
        G.partSphere(0.2, Math.PI / 2 - sx * 1.05 - 0.3, 0.6, Math.PI * 0.42, Math.PI * 0.26),
        hm,
        'metal',
        [0, 0.2, 0.0],
        [0, 0, 0],
        [1.08, 1.1, 1.08],
      );
    }
    kit.add(
      h,
      G.partSphere(0.21, Math.PI * 1.15, Math.PI * 0.7, Math.PI * 0.35, Math.PI * 0.4),
      hm,
      'metal',
      [0, 0.2, 0],
      [0, 0, 0],
      [1.06, 1.1, 1.08],
    ); // neck guard
    if (L.plume !== undefined) {
      for (let i = 0; i < 9; i++) {
        const a = -0.9 + i * 0.26;
        // on the plume bone (head-local 0, 0.46, -0.06) so the crest can bob and trail
        kit.add(
          r.plume,
          G.cap(0.03, 0.12, 6),
          i % 2 ? L.plume : shade(L.plume, 1.2),
          'cloth',
          [0, Math.cos(a) * 0.05, Math.sin(a) * 0.2],
          [a * 0.7 - 0.2, 0, 0],
          [0.8, 1, 1],
        );
      }
    }
  }
}

// ---------------------------------------------------------------- skeleton
function buildBone(kit: Kit, L: Look, r: Rig) {
  const bone = L.skin,
    dark = 0x1a1412,
    old = shade(L.skin, 0.8);
  kit.add(r.hips, G.sphere(0.12, 12, 8), bone, 'matte', [0, 0.02, 0], [0, 0, 0], [1.35, 0.6, 0.85]);
  for (const sx of [-1, 1])
    kit.add(r.hips, G.sphere(0.07, 8, 6), old, 'matte', [sx * 0.11, 0.02, 0.0], [0, 0, sx * 0.5], [1, 1.4, 0.6]);
  kit.add(r.hips, G.lathe('rag', SKIRT(0.3, 0.08), 9), L.shirt, 'cloth', [0, 0.0, 0], [0, 0, 0], [1.05, 1, 0.9]); // tattered loincloth
  kit.add(r.torso, G.torus(0.13, 0.02), 0x3a2a1e, 'matte', [0, 0.04, 0], [Math.PI / 2, 0, 0], [1.15, 0.85, 1]);
  for (const [leg, knee, foot] of [
    [r.legR, r.kneeR, r.footR],
    [r.legL, r.kneeL, r.footL],
  ] as const) {
    kit.add(leg, G.cap(0.033, 0.34, 8), bone, 'matte', [0, -0.21, 0]);
    kit.add(leg, G.sphere(0.045, 8, 6), old, 'matte', [0, -0.03, 0]);
    kit.add(knee, G.sphere(0.048, 8, 6), old, 'matte', [0, 0, 0.01]);
    kit.add(knee, G.cap(0.028, 0.3, 8), bone, 'matte', [0.012, -0.19, 0]);
    kit.add(knee, G.cap(0.018, 0.3, 6), old, 'matte', [-0.025, -0.19, 0]);
    kit.add(foot, G.cap(0.035, 0.1, 6), bone, 'matte', [0, -0.03, 0.05], [Math.PI / 2, 0, 0], [1.2, 1, 0.6]);
    for (let i = 0; i < 3; i++)
      kit.add(foot, G.cap(0.012, 0.05, 4), old, 'matte', [-0.025 + i * 0.025, -0.05, 0.13], [Math.PI / 2, 0, 0]);
  }
  // spine & ribcage
  for (let i = 0; i < 6; i++)
    kit.add(r.torso, G.sphere(0.03, 8, 6), old, 'matte', [0, 0.04 + i * 0.09, -0.08], [0, 0, 0], [1.2, 0.8, 1]);
  kit.add(r.torso, G.cap(0.022, 0.52, 6), bone, 'matte', [0, 0.3, -0.07]);
  for (let i = 0; i < 5; i++) {
    const s = 1 - Math.abs(i - 1.8) * 0.12;
    kit.add(
      r.torso,
      G.torus(0.14 * s, 0.017, Math.PI * 1.75),
      bone,
      'matte',
      [0, 0.22 + i * 0.075, 0.0],
      [Math.PI / 2 + 0.15, 0, Math.PI * 1.375],
      [1.15, 0.8, 1],
    );
  }
  kit.add(r.torso, G.cap(0.02, 0.2, 6), bone, 'matte', [0, 0.35, 0.12], [0.1, 0, 0]); // sternum
  kit.add(r.torso, G.cap(0.026, 0.44, 6), bone, 'matte', [0, 0.56, 0.01], [0, 0, Math.PI / 2]); // collarbone
  if (L.armor !== undefined) {
    kit.add(
      r.torso,
      G.partSphere(0.21, Math.PI * 0.05, Math.PI * 0.9, 0.35, 1.4),
      L.armor,
      'metal',
      [0, 0.36, 0.0],
      [0, 0, 0],
      [1.05, 1, 0.85],
    );
    for (const sx of [-1, 1])
      kit.add(r.torso, G.dome(0.11, 0.4), shade(L.armor, 0.85), 'metal', [sx * 0.27, 0.56, 0], [0, 0, sx * -0.5]);
  }
  for (const [arm, elbow, hand] of [
    [r.armR, r.elbowR, r.handR],
    [r.armL, r.elbowL, r.handL],
  ] as const) {
    kit.add(arm, G.sphere(0.05, 8, 6), old, 'matte', [0, 0, 0]);
    kit.add(arm, G.cap(0.028, 0.3, 6), bone, 'matte', [0, -0.18, 0]);
    kit.add(elbow, G.sphere(0.035, 8, 6), old, 'matte', [0, 0, 0]);
    kit.add(elbow, G.cap(0.022, 0.27, 6), bone, 'matte', [0.012, -0.16, 0]);
    kit.add(elbow, G.cap(0.015, 0.27, 6), old, 'matte', [-0.018, -0.16, 0]);
    kit.add(hand, G.sphere(0.035, 8, 6), bone, 'matte', [0, -0.02, 0], [0, 0, 0], [0.8, 1.1, 1]);
    for (let i = 0; i < 4; i++)
      kit.add(hand, G.cap(0.009, 0.05, 4), old, 'matte', [-0.024 + i * 0.016, -0.06, 0.02], [0.6, 0, 0]);
  }
  // skull: cranium, cheekbones, deep sockets with glowing eyes, jaw with teeth
  const h = r.head;
  kit.add(r.neck, G.cap(0.022, 0.1, 6), bone, 'matte', [0, 0.04, -0.02]);
  kit.add(h, G.sphere(0.17, 18, 14), bone, 'matte', [0, 0.24, -0.01], [0, 0, 0], [0.98, 1.0, 1.1]);
  kit.add(h, G.sphere(0.1, 12, 8), bone, 'matte', [0, 0.17, 0.08], [0, 0, 0], [1.25, 0.8, 0.9]);
  for (const sx of [-1, 1]) {
    kit.add(h, G.sphere(0.048, 10, 8), dark, 'matte', [sx * 0.065, 0.22, 0.135], [0, 0, 0], [1, 1.05, 0.6]);
    kit.add(r.eyes, G.sphere(0.02, 8, 6), L.eyes ?? 0xff3a1a, 'glow', [sx * 0.065, 0.005, -0.03]);
    kit.add(h, G.sphere(0.04, 8, 6), old, 'matte', [sx * 0.11, 0.16, 0.1], [0, 0, 0], [1, 0.6, 0.8]);
  }
  kit.add(h, G.cone(0.025, 0.04, 3), dark, 'matte', [0, 0.16, 0.172], [Math.PI, 0, 0]);
  kit.add(h, G.sphere(0.085, 12, 8), old, 'matte', [0, 0.07, 0.06], [0.2, 0, 0], [1.15, 0.6, 1.0]); // jaw
  for (let i = -3; i <= 3; i++)
    kit.add(h, G.box(0.018, 0.026, 0.014), 0xf4f0e0, 'matte', [i * 0.021, 0.115, 0.14 - Math.abs(i) * 0.008]);
  if (L.helmet !== undefined) {
    kit.add(h, G.dome(0.2, 0.48, 18), L.helmet, 'metal', [0, 0.27, -0.01]);
    kit.add(h, G.torus(0.195, 0.015), shade(L.helmet, 0.8), 'metal', [0, 0.28, -0.01], [Math.PI / 2, 0, 0]);
    for (const sx of [-1, 1])
      kit.add(h, G.cone(0.03, 0.18, 6), 0xd8d0c0, 'matte', [sx * 0.17, 0.4, 0], [0, 0, sx * -0.9]); // horns
  }
  // cultist robes: deep hood, tattered robe, mantle, sleeves
  if (L.hood !== undefined) {
    kit.add(h, G.dome(0.215, 0.32, 18), L.hood, 'cloth', [0, 0.25, -0.02], [-0.2, 0, 0]);
    kit.add(
      h,
      G.partSphere(0.22, Math.PI / 2 + 0.85, Math.PI * 2 - 1.7, Math.PI * 0.25, Math.PI * 0.45),
      L.hood,
      'cloth',
      [0, 0.25, -0.02],
      [-0.2, 0, 0],
    );
    kit.add(h, G.cone(0.1, 0.32, 8), L.hood, 'cloth', [0, 0.2, -0.24], [-2.0, 0, 0]);
    kit.add(r.torso, G.torus(0.15, 0.045), L.hood, 'cloth', [0, 0.56, -0.01], [Math.PI / 2 + 0.2, 0, 0], [1.15, 1, 1]);
  }
  if (L.dress !== undefined) {
    const len = L.dressLength ?? 0.9;
    kit.add(
      r.hips,
      G.lathe(`robe${len}`, SKIRT(len, 0.14), 12),
      L.dress,
      'cloth',
      [0, 0.02, 0],
      [0, 0, 0],
      [1.05, 1, 0.95],
    );
    kit.add(
      r.torso,
      G.partSphere(0.2, 0, Math.PI * 2, 0.5, 1.6),
      L.dress,
      'cloth',
      [0, 0.3, -0.01],
      [0, 0, 0],
      [1.05, 1.25, 0.85],
    );
    for (const [arm, elbow] of [
      [r.armR, r.elbowR],
      [r.armL, r.elbowL],
    ] as const) {
      kit.add(arm, G.cyl(0.07, 0.1, 0.32, 10, true), L.dress, 'cloth', [0, -0.17, 0]);
      kit.add(elbow, G.cyl(0.1, 0.13, 0.22, 10, true), L.dress, 'cloth', [0, -0.12, 0]);
    }
    if (L.belt !== undefined)
      kit.add(r.torso, G.torus(0.165, 0.018), L.belt, 'metal', [0, 0.06, 0], [Math.PI / 2, 0, 0], [1.1, 0.85, 1]);
  }
}

// ---------------------------------------------------------------- treant
/** Gnarled bark limb: a tapered capsule with lumpy ridges. */
const bark = (r: number, len: number, seed: number) =>
  cached(`bark${r}_${len}_${seed}`, () => {
    const g = new THREE.CylinderGeometry(r * 0.8, r, len, 9, 6);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i);
      const a = Math.atan2(z, x);
      // vertical ridges, knots, and a slow twist
      const k = 1 + Math.sin(a * 7 + y * 3 + seed) * 0.09 + Math.sin(a * 3 - y * 9 + seed * 2) * 0.06;
      const tw = y * 0.6;
      const nx = x * k,
        nz = z * k;
      p.setXYZ(i, nx * Math.cos(tw) - nz * Math.sin(tw), y, nx * Math.sin(tw) + nz * Math.cos(tw));
    }
    g.computeVertexNormals();
    return g;
  });
function buildTreant(kit: Kit, L: Look, r: Rig) {
  const BARK = L.skin,
    BARK2 = L.shirt,
    DARK = L.pants,
    moss = 0x5a7a2e,
    leaf = 0x4f8a2e,
    leaf2 = 0x6aa83a,
    leaf3 = 0x3c6e24;
  const glow = L.eyes ?? 0xa8ff5a;
  // root mass at the hips
  kit.add(r.hips, bark(0.3, 0.35, 1), BARK, 'matte', [0, 0.02, 0], [0, 0, 0], [1.2, 1, 1]);
  for (let i = 0; i < 5; i++)
    kit.add(
      r.hips,
      bark(0.07, 0.4, i),
      DARK,
      'matte',
      [Math.cos(i * 1.3) * 0.22, -0.08, Math.sin(i * 1.3) * 0.18],
      [Math.sin(i * 1.3) * 0.6, 0, -Math.cos(i * 1.3) * 0.6],
    );
  // legs: twisted trunks that end in splayed roots
  for (const [leg, knee, foot, s] of [
    [r.legR, r.kneeR, r.footR, 2],
    [r.legL, r.kneeL, r.footL, 3],
  ] as const) {
    kit.add(leg, bark(0.14, 0.46, s), BARK, 'matte', [0, -0.21, 0], [0, s, 0], [1, 1, 1], {
      to: knee,
      from: -0.4,
      until: -0.47,
    });
    kit.add(knee, G.sphere(0.12, 8, 6), BARK2, 'matte', [0, 0, 0.02], [0, 0, 0], [1, 1, 1.1]);
    kit.add(knee, bark(0.11, 0.42, s + 4), BARK2, 'matte', [0, -0.2, 0], [0, -s, 0]);
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + 0.4;
      kit.add(
        foot,
        G.cone(0.055, 0.32, 6),
        DARK,
        'matte',
        [Math.cos(a) * 0.1, -0.03, Math.sin(a) * 0.1 + 0.05],
        [Math.sin(a) * 1.25, 0, -Math.cos(a) * 1.25],
      );
    }
    kit.add(foot, G.sphere(0.13, 8, 6), BARK, 'matte', [0, -0.02, 0.04], [0, 0, 0], [1.1, 0.6, 1.4]);
  }
  // trunk body, hollow chest with a glowing heart
  kit.add(r.torso, bark(0.34, 0.75, 5), BARK, 'matte', [0, 0.32, 0], [0, 0, 0], [1.25, 1, 1]);
  kit.add(r.torso, G.sphere(0.36, 12, 9), BARK2, 'matte', [0, 0.58, -0.02], [0, 0, 0], [1.35, 0.7, 1.05]);
  kit.add(r.torso, G.sphere(0.15, 10, 8), 0x1a120c, 'matte', [0, 0.36, 0.27], [0, 0, 0], [1, 1.3, 0.5]);
  kit.add(r.torso, G.sphere(0.075, 10, 8), glow, 'glow', [0, 0.36, 0.28]);
  for (let i = 0; i < 6; i++) {
    // bark ridges and glowing sap cracks
    const a = -0.9 + i * 0.36;
    kit.add(
      r.torso,
      G.cap(0.03, 0.5, 5),
      DARK,
      'matte',
      [Math.sin(a) * 0.4, 0.3, Math.cos(a) * 0.33],
      [0, 0, 0.1 * (i - 2.5)],
    );
    if (i % 2)
      kit.add(
        r.torso,
        G.cap(0.012, 0.22, 4),
        glow,
        'glow',
        [Math.sin(a + 0.18) * 0.41, 0.2 + i * 0.03, Math.cos(a + 0.18) * 0.34],
        [0, 0, 0.5 - i * 0.2],
      );
  }
  // moss blanket, mushrooms, shoulder canopies
  kit.add(r.torso, G.sphere(0.3, 8, 6), moss, 'matte', [0, 0.72, -0.08], [0, 0, 0], [1.5, 0.35, 1.2]);
  for (const sx of [-1, 1]) {
    for (let k = 0; k < 5; k++)
      kit.add(r.torso, G.rock(0.16 + (k % 2) * 0.05, k + sx * 3), [leaf, leaf2, leaf3][k % 3], 'matte', [
        sx * (0.35 + (k % 3) * 0.1),
        0.75 + (k % 2) * 0.12,
        -0.15 + (k - 2) * 0.08,
      ]);
    kit.add(r.torso, G.dome(0.06, 0.5), 0xc0392b, 'matte', [sx * 0.3, 0.45, 0.25], [0.5, 0, sx * 0.4]);
    kit.add(r.torso, G.cyl(0.015, 0.02, 0.06, 5), 0xe8dcc0, 'matte', [sx * 0.3, 0.42, 0.24], [0.5, 0, sx * 0.4]);
  }
  // arms: long branch limbs with twig claws
  for (const [arm, elbow, hand, s] of [
    [r.armR, r.elbowR, r.handR, 8],
    [r.armL, r.elbowL, r.handL, 9],
  ] as const) {
    kit.add(arm, G.sphere(0.16, 8, 6), BARK2, 'matte', [0, 0, 0]);
    kit.add(arm, bark(0.12, 0.42, s), BARK, 'matte', [0, -0.2, 0], [0, s, 0], [1, 1, 1], {
      to: elbow,
      from: -0.36,
      until: -0.42,
    });
    kit.add(elbow, bark(0.095, 0.4, s + 2), BARK2, 'matte', [0, -0.19, 0], [0, -s, 0]);
    kit.add(elbow, G.rock(0.08, s), leaf2, 'matte', [0.08, -0.1, -0.05]);
    kit.add(hand, G.sphere(0.1, 8, 6), BARK, 'matte', [0, -0.02, 0]);
    for (let k = 0; k < 4; k++) {
      const a = -0.5 + k * 0.33;
      kit.add(
        hand,
        G.cone(0.03, 0.32, 5),
        DARK,
        'matte',
        [Math.sin(a) * 0.08, -0.17, Math.cos(a) * 0.04 + 0.02],
        [Math.PI + 0.25, 0, a * 0.6],
      );
    }
  }
  // head: knotted stump, deep-set glowing eyes, a hollow mouth, antler-branch crown
  const h = r.head;
  kit.add(r.neck, bark(0.12, 0.2, 7), BARK, 'matte', [0, 0.04, 0]);
  kit.add(h, bark(0.19, 0.38, 11), BARK, 'matte', [0, 0.2, 0.0]);
  kit.add(h, G.box(0.32, 0.06, 0.1), DARK, 'matte', [0, 0.27, 0.15], [0.25, 0, 0]);
  kit.add(h, G.sphere(0.08, 10, 8), 0x120c08, 'matte', [0, 0.09, 0.15], [0, 0, 0], [1.3, 0.7, 0.5]);
  kit.add(h, G.sphere(0.04, 8, 6), glow, 'glow', [0, 0.09, 0.16], [0, 0, 0], [1.3, 0.5, 0.4]);
  for (const sx of [-1, 1]) {
    kit.add(r.eyes, G.sphere(0.035, 8, 6), glow, 'glow', [sx * 0.075, -0.0, 0.0], [0, 0, 0], [1.3, 0.8, 0.5]);
    // antler branches with sub-twigs and leaf tufts
    kit.add(h, G.cap(0.035, 0.42, 5), BARK2, 'matte', [sx * 0.15, 0.5, -0.02], [0.1, 0, -sx * 0.5]);
    kit.add(h, G.cap(0.025, 0.25, 5), BARK2, 'matte', [sx * 0.3, 0.68, 0.02], [0.3, 0, -sx * 1.1]);
    kit.add(h, G.cap(0.02, 0.2, 5), BARK2, 'matte', [sx * 0.2, 0.75, -0.05], [-0.4, 0, -sx * 0.1]);
    kit.add(h, G.rock(0.11, 20 + sx), leaf, 'matte', [sx * 0.42, 0.76, 0.02]);
    kit.add(h, G.rock(0.09, 22 + sx), leaf2, 'matte', [sx * 0.2, 0.88, -0.06]);
  }
  kit.add(h, G.sphere(0.2, 8, 6), moss, 'matte', [0, 0.38, -0.02], [0, 0, 0], [1, 0.3, 1]);
}

// ---------------------------------------------------------------- golem
function buildRock(kit: Kit, L: Look, r: Rig) {
  const A = L.skin,
    B = L.shirt,
    C = L.pants,
    moss = 0x5f7f3a,
    moss2 = 0x7a9a45;
  const glow = L.eyes ?? 0xff8a1a;
  kit.add(r.hips, G.rock(0.26, 1), C, 'matte', [0, 0, 0], [0.2, 0.5, 0], [1.4, 0.8, 1]);
  for (const [leg, knee, foot, s] of [
    [r.legR, r.kneeR, r.footR, 2],
    [r.legL, r.kneeL, r.footL, 3],
  ] as const) {
    kit.add(leg, G.rock(0.17, s), B, 'matte', [0, -0.2, 0], [s, 0, 0], [1, 1.4, 1]);
    kit.add(knee, G.rock(0.1, s + 13), A, 'matte', [0, 0.0, 0.06]);
    kit.add(knee, G.rock(0.15, s + 4), C, 'matte', [0, -0.18, 0], [0, s, 0], [1, 1.3, 1]);
    kit.add(foot, G.rock(0.17, s + 7), A, 'matte', [0, -0.02, 0.06], [0, 0, 0], [1.1, 0.6, 1.4]);
  }
  kit.add(r.torso, G.rock(0.42, 5), A, 'matte', [0, 0.36, 0], [0.3, 0.2, 0.1], [1.3, 1, 0.95]);
  kit.add(r.torso, G.rock(0.2, 6), B, 'matte', [0.12, 0.62, -0.1]);
  kit.add(r.torso, G.rock(0.16, 16), C, 'matte', [-0.18, 0.66, -0.16]);
  kit.add(r.torso, G.rock(0.12, 17), B, 'matte', [0.0, 0.5, -0.32]);
  // moss, a few ferns and crystals growing on the back
  kit.add(r.torso, G.sphere(0.18, 7, 5), moss, 'matte', [-0.2, 0.64, -0.05], [0, 0, 0], [1.3, 0.5, 1.1]);
  kit.add(r.torso, G.sphere(0.14, 7, 5), moss2, 'matte', [0.15, 0.7, -0.2], [0, 0, 0], [1.2, 0.45, 1]);
  for (let i = 0; i < 4; i++) {
    kit.add(
      r.torso,
      G.cone(0.04, 0.22, 5),
      glow,
      'glow',
      [-0.15 + i * 0.1, 0.62 + (i % 2) * 0.06, -0.34],
      [-0.5, 0, (i - 1.5) * 0.3],
    );
  }
  // glowing rune cracks
  kit.add(r.torso, G.cap(0.025, 0.28, 6), glow, 'glow', [0, 0.38, 0.36], [0, 0, 0.3]);
  kit.add(r.torso, G.cap(0.02, 0.16, 6), glow, 'glow', [0.09, 0.47, 0.34], [0, 0, -0.9]);
  kit.add(r.torso, G.cap(0.02, 0.14, 6), glow, 'glow', [-0.08, 0.28, 0.35], [0, 0, 1.1]);
  kit.add(r.torso, G.torus(0.07, 0.012), glow, 'glow', [0, 0.4, 0.37]);
  for (const [arm, elbow, hand, s] of [
    [r.armR, r.elbowR, r.handR, 8],
    [r.armL, r.elbowL, r.handL, 9],
  ] as const) {
    kit.add(arm, G.rock(0.22, s), B, 'matte', [0, -0.02, 0], [s, s, 0], [1.2, 1, 1.1]);
    kit.add(arm, G.sphere(0.12, 6, 4), moss, 'matte', [0, 0.14, 0], [0, 0, 0], [1.3, 0.5, 1.2]);
    kit.add(arm, G.rock(0.14, s + 2), C, 'matte', [0, -0.2, 0], [0, s, 0], [1, 1.5, 1]);
    kit.add(elbow, G.rock(0.13, s + 3), A, 'matte', [0, -0.13, 0], [s, 0, s], [1, 1.4, 1]);
    kit.add(hand, G.rock(0.17, s + 5), B, 'matte', [0, -0.02, 0.02], [0, s, 0], [1.15, 1, 1.15]);
    kit.add(elbow, G.cap(0.015, 0.12, 4), glow, 'glow', [0, -0.15, 0.11], [0, 0, 0.4]);
  }
  const h = r.head;
  kit.add(h, G.rock(0.2, 11), A, 'matte', [0, 0.17, 0.02], [0.3, 0.4, 0], [1.1, 0.85, 1]);
  kit.add(h, G.rock(0.12, 12), B, 'matte', [0, 0.06, 0.1], [0, 0.4, 0], [1.4, 0.6, 1]);
  kit.add(h, G.box(0.26, 0.05, 0.08), C, 'matte', [0, 0.26, 0.14], [0.2, 0, 0]); // heavy brow
  for (const sx of [-1, 1])
    kit.add(r.eyes, G.sphere(0.035, 8, 6), glow, 'glow', [sx * 0.07, -0.025, 0.02], [0, 0, 0], [1.4, 0.8, 0.5]);
}
