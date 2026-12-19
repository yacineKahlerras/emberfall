import * as THREE from 'three';
import { scene, SUN_DIR, timeUniform } from '../core/engine';
import { RAPIER, world } from '../core/physics';
import { game } from '../game/state';
import { horse } from '../actors/horse';
import { CITY, HAMLET, LAKE, MARSH_WATER, WORLD_SIZE, heightAt, inCrypt } from './layout';
import { groundMap } from './terrain';
import { updateLake, lakeJumpSoon } from './lake';
import { weather } from './weather';
import { wind, windU, updateWind, setBender, clearBender, setCloudShadows } from './wind';

/**
 * The small things that make the world feel alive, all cheap: one draw call per system, motion on the GPU
 * where possible, and nothing allocated per frame.
 * - falling leaves under leafy crowns: they spin as they fall, drift downwind, land, lie a while and fade
 * - pollen and dandelion seeds drifting over the meadows, glinting against the low sun
 * - dragonflies darting and hovering over Mirrormere
 * - songbirds pecking on the ground and sitting on roofs; they burst up when you come close (faster if you run),
 *   circle and settle somewhere else
 * - the wind, cloud shadows, the lake, and the actors that part the grass are stepped from here too
 */

const groundGLSL = /* glsl */ `
  uniform sampler2D uGround;
  uniform float uWorld;
  vec4 groundAt(vec2 p) { return texture2D(uGround, p / uWorld + 0.5); }
  float lhash(float n) { return fract(sin(n) * 43758.5453); }
`;
const centerU = { value: new THREE.Vector2() };

// ---------- falling leaves ----------
const LEAVES = 700,
  LEAF_BOX = 34;
let leafMesh: THREE.Mesh | null = null;

function buildLeaves() {
  const base = new THREE.BufferGeometry();
  // a small diamond leaf with a raised midrib
  base.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([0, 0, -0.08, 0.05, 0.012, 0, 0, 0, 0.08, -0.05, 0.012, 0], 3),
  );
  base.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  base.setIndex([0, 1, 2, 0, 2, 3]);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = base.index;
  geo.setAttribute('position', base.attributes.position);
  geo.setAttribute('normal', base.attributes.normal);
  const seed = new Float32Array(LEAVES * 4),
    col = new Float32Array(LEAVES * 3);
  const palette = [0xd98a2a, 0xc0562a, 0xe8b840, 0x8aa83a, 0x6a9a34, 0xb8a03a];
  const c = new THREE.Color();
  for (let i = 0; i < LEAVES; i++) {
    seed.set([Math.random(), Math.random(), Math.random(), Math.random()], i * 4);
    c.setHex(palette[i % palette.length]).multiplyScalar(0.85 + Math.random() * 0.3);
    col.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
  geo.setAttribute('aCol', new THREE.InstancedBufferAttribute(col, 3));
  geo.instanceCount = LEAVES;
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, {
      uTime: timeUniform,
      uGround: groundMap,
      uWorld: { value: WORLD_SIZE },
      uCenter: centerU,
      uBox: { value: LEAF_BOX },
      ...windU,
    });
    sh.vertexShader =
      /* glsl */ `
      uniform float uTime, uBox;
      uniform vec2 uCenter;
      uniform vec4 uWind;
      uniform float uWindT;
      attribute vec4 aSeed;
      attribute vec3 aCol;
      varying vec3 vLeafCol;
      ${groundGLSL}
      mat3 rotXZ(float a, float b) {
        float ca = cos(a), sa = sin(a), cb = cos(b), sb = sin(b);
        return mat3(cb, 0.0, -sb, 0.0, 1.0, 0.0, sb, 0.0, cb) * mat3(1.0, 0.0, 0.0, 0.0, ca, sa, 0.0, -sa, ca);
      }
      ` +
      sh.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);').replace(
        '#include <begin_vertex>',
        /* glsl */ `
        float h0 = 2.4 + aSeed.w * 2.6;                 // starts this high above the ground (under the crown)
        float vFall = 0.65 + aSeed.z * 0.35;
        float tFall = h0 / vFall;
        float T = tFall + 3.5;                          // then lies on the ground for a few seconds
        float cyc = uTime / T + aSeed.z * 7.0;
        float age = fract(cyc) * T;
        float n = floor(cyc);
        // a new spot every cycle, on a world-anchored lattice wrapped around the camera
        vec2 o = fract(aSeed.xy + vec2(lhash(n * 1.7 + aSeed.x * 91.0), lhash(n * 2.3 + aSeed.y * 57.0))) * uBox;
        vec2 rel = mod(o - uCenter + uBox * 0.5, uBox) - uBox * 0.5;
        vec2 p0 = uCenter + rel;
        vec4 g0 = groundAt(p0);
        float live = step(lhash(n + aSeed.w * 13.0) * 0.8 + 0.05, g0.a);   // only under leafy crowns
        float tf = min(age, tFall);
        vec2 drift = uWind.xy * uWind.z * tf * 0.55 + vec2(sin(tf * 1.9 + aSeed.x * 6.0), cos(tf * 1.6 + aSeed.y * 6.0)) * 0.35;
        vec2 pxz = p0 + drift;
        vec4 g = groundAt(pxz);
        float y = g0.r + h0 - tf * vFall + sin(tf * 3.1 + aSeed.z * 9.0) * 0.12;
        float landed = step(y, g.r + 0.03);
        y = max(y, g.r + 0.03);
        // tumbling while it falls, flat on the ground once landed
        mat3 R = rotXZ((tf * 3.3 + aSeed.x * 6.0) * (1.0 - landed) + landed * 0.05, tf * 2.1 + aSeed.y * 6.0);
        float fade = smoothstep(0.0, 0.4, age) * (1.0 - smoothstep(T - 1.6, T, age)) * live
                   * (1.0 - smoothstep(uBox * 0.38, uBox * 0.5, length(rel)));
        vec3 transformed = R * position * (1.05 + aSeed.w * 0.6) * fade + vec3(pxz.x, y, pxz.y);
        objectNormal = R * objectNormal;
        vLeafCol = aCol;`,
      );
    sh.fragmentShader =
      'varying vec3 vLeafCol;\n' +
      sh.fragmentShader.replace(
        '#include <color_fragment>',
        '#include <color_fragment>\n diffuseColor.rgb = vLeafCol;',
      );
  };
  mat.customProgramCacheKey = () => 'lifeLeaves';
  leafMesh = new THREE.Mesh(geo, mat);
  leafMesh.frustumCulled = false;
  leafMesh.receiveShadow = true;
  scene.add(leafMesh);
}

// ---------- pollen and dandelion seeds over the meadows ----------
const MOTES = 700,
  MOTE_BOX = 40;
const driftU = { value: new THREE.Vector2() };
let motes: THREE.Points | null = null;

function buildMotes() {
  const seed = new Float32Array(MOTES * 4);
  for (let i = 0; i < MOTES; i++) seed.set([Math.random(), Math.random(), Math.random(), Math.random()], i * 4);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MOTES * 3), 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: timeUniform,
      uGround: groundMap,
      uWorld: { value: WORLD_SIZE },
      uCenter: centerU,
      uBox: { value: MOTE_BOX },
      uDrift: driftU,
      uSun: { value: SUN_DIR },
      uScale: { value: window.innerHeight / 2 },
      uRain: { value: 0 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime, uBox, uScale, uRain;
      uniform vec2 uCenter, uDrift;
      uniform vec3 uSun;
      attribute vec4 aSeed;
      varying float vA;
      varying float vSeed;
      ${groundGLSL}
      void main() {
        vec2 o = aSeed.xy * uBox + uDrift * (0.7 + aSeed.z * 0.6) + vec2(sin(uTime * 0.4 + aSeed.z * 20.0), cos(uTime * 0.33 + aSeed.w * 20.0)) * 0.8;
        vec2 rel = mod(o - uCenter + uBox * 0.5, uBox) - uBox * 0.5;
        vec2 p = uCenter + rel;
        vec4 g = groundAt(p);
        bool seedPuff = aSeed.w > 0.85;                  // a few fluffy dandelion seeds, the rest pollen motes
        float y = g.r + 0.25 + aSeed.z * aSeed.z * 3.2 + sin(uTime * (0.5 + aSeed.w) + aSeed.x * 30.0) * 0.25;
        vec4 mv = viewMatrix * vec4(p.x, y, p.y, 1.0);
        float d = -mv.z;
        // meadows only (not under trees, not in the town), and gone in the rain
        float where = smoothstep(0.35, 0.7, g.g) * (1.0 - g.a) * (1.0 - uRain);
        vA = where * smoothstep(1.0, 3.0, d) * (1.0 - smoothstep(uBox * 0.3, uBox * 0.5, length(rel)));
        // backlit by the low sun they glint
        vec3 V = normalize(vec3(p.x, y, p.y) - cameraPosition);
        vA *= 0.35 + 1.4 * pow(max(dot(V, uSun), 0.0), 6.0);
        vSeed = seedPuff ? 1.0 : 0.0;
        gl_PointSize = clamp((seedPuff ? 0.09 : 0.045) * uScale / max(d, 0.1), 1.5, seedPuff ? 7.0 : 4.0);
        gl_Position = vA > 0.003 ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying float vA;
      varying float vSeed;
      void main() {
        float r = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.1, r) * vA;
        vec3 c = mix(vec3(1.0, 0.86, 0.55), vec3(1.0, 0.98, 0.92), vSeed);
        gl_FragColor = vec4(c * a * 0.9, a);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  motes = new THREE.Points(geo, mat);
  motes.frustumCulled = false;
  scene.add(motes);
}

// ---------- dragonflies over the lake ----------
const DRAGONFLIES = 9;
let dragonflies: THREE.Mesh | null = null;

function buildDragonflies() {
  const pos: number[] = [],
    wing: number[] = [],
    col: number[] = [];
  const quad = (x0: number, z0: number, x1: number, z1: number, w: number, y: number, c: number[], flag: number) => {
    // a thin quad from (x0,z0) to (x1,z1), w wide, at height y
    const dx = x1 - x0,
      dz = z1 - z0,
      l = Math.hypot(dx, dz),
      nx = (-dz / l) * w * 0.5,
      nz = (dx / l) * w * 0.5;
    const v = [
      [x0 + nx, z0 + nz],
      [x1 + nx, z1 + nz],
      [x1 - nx, z1 - nz],
      [x0 - nx, z0 - nz],
    ];
    for (const k of [0, 1, 2, 0, 2, 3]) {
      pos.push(v[k][0], y, v[k][1]);
      wing.push(flag);
      col.push(...c);
    }
  };
  const body = [0.1, 0.35, 0.45],
    wingC = [0.75, 0.85, 0.9];
  quad(0, -0.13, 0, 0.06, 0.018, 0, body, 0); // abdomen
  quad(0, 0.04, 0, 0.1, 0.035, 0.004, [0.15, 0.45, 0.35], 0); // thorax and head
  for (const s of [-1, 1]) {
    quad(0, 0.045, s * 0.11, 0.06, 0.03, 0.006, wingC, s);
    quad(0, 0.02, s * 0.1, 0.005, 0.028, 0.006, wingC, s * 1.01);
  }
  const base = new THREE.BufferGeometry();
  base.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  base.setAttribute('aWing', new THREE.Float32BufferAttribute(wing, 1));
  base.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const geo = new THREE.InstancedBufferGeometry();
  for (const k of ['position', 'aWing', 'color']) geo.setAttribute(k, base.attributes[k]);
  const seeds = new Float32Array(DRAGONFLIES);
  for (let i = 0; i < DRAGONFLIES; i++) seeds[i] = i * 7.31 + Math.random();
  geo.setAttribute('aId', new THREE.InstancedBufferAttribute(seeds, 1));
  geo.instanceCount = DRAGONFLIES;
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: timeUniform, uLake: { value: new THREE.Vector4(LAKE.x, LAKE.z, LAKE.r * 0.85, MARSH_WATER) } },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform vec4 uLake;
      attribute float aWing, aId;
      attribute vec3 color;
      varying vec3 vC;
      float h1(float n) { return fract(sin(n) * 43758.5453); }
      vec3 spot(float k) {
        float a = h1(k * 3.1 + aId) * 6.2832, r = sqrt(h1(k * 7.7 + aId * 1.3)) * uLake.z;
        return vec3(uLake.x + cos(a) * r, uLake.w + 0.35 + h1(k * 5.3 + aId) * 0.9, uLake.y + sin(a) * r);
      }
      void main() {
        // hover, then a quick dart to the next spot
        float P = 2.2 + h1(aId) * 1.6;
        float c = uTime / P + aId;
        float k = floor(c), u = fract(c);
        vec3 a = spot(k), b = spot(k + 1.0);
        float m = smoothstep(0.72, 0.9, u);
        vec3 p = mix(a, b, m);
        p.y += sin(uTime * 3.0 + aId) * 0.04;
        p.xz += vec2(sin(uTime * 5.3 + aId * 2.0), cos(uTime * 4.7 + aId)) * 0.03 * (1.0 - m);
        vec2 dir = normalize(b.xz - a.xz + 1e-4);
        vec3 v = position * 1.5;
        // wings blur up and down
        float flap = sin(uTime * 70.0 + aId * 3.0 + sign(aWing) * 0.6) * 0.5;
        v.y += abs(v.x) * flap * step(0.5, abs(aWing));
        vec3 w = vec3(v.x * dir.y + v.z * dir.x, v.y, -v.x * dir.x + v.z * dir.y);
        vC = color;
        gl_Position = projectionMatrix * viewMatrix * vec4(p + w, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vC;
      void main() { gl_FragColor = vec4(vC, 1.0); }`,
    side: THREE.DoubleSide,
  });
  dragonflies = new THREE.Mesh(geo, mat);
  dragonflies.frustumCulled = false;
  scene.add(dragonflies);
}

// ---------- songbirds: on the ground and on roofs, bursting up when you come near ----------
const BIRDS_PER = 7;
interface Bird {
  x: number;
  y: number;
  z: number;
  yaw: number;
  fly: number; // 0 perched, 1 flying
  t: number;
  dur: number;
  delay: number;
  peck: number;
  hop: number;
  ax: number;
  ay: number;
  az: number;
  mx: number;
  my: number;
  mz: number;
  bx: number;
  by: number;
  bz: number;
}
interface Group {
  cx: number;
  cz: number;
  r: number;
  perches: THREE.Vector3[];
  birds: Bird[];
  calm: number;
  base: number;
  active: boolean;
}
const groups: Group[] = [];
let birdMesh: THREE.InstancedMesh | null = null;
let flapAttr: THREE.InstancedBufferAttribute | null = null;
let perchesReady = false;

function buildBirds() {
  // body, head, tail and two wings in one little mesh; wing vertices are flagged so they flap on the GPU
  const pos: number[] = [],
    flag: number[] = [],
    col: number[] = [];
  const brown = [0.42, 0.3, 0.2],
    belly = [0.72, 0.62, 0.48],
    dark = [0.25, 0.19, 0.14];
  const tri = (a: number[], b: number[], c: number[], cc: number[], f: number) => {
    pos.push(...a, ...b, ...c);
    flag.push(f, f, f);
    col.push(...cc, ...cc, ...cc);
  };
  const S = 1.0; // scale: a sparrow
  const P = (x: number, y: number, z: number) => [x * S, y * S, z * S];
  // body: a little diamond
  const nose = P(0, 0.12, 0.13),
    tailB = P(0, 0.1, -0.12),
    top = P(0, 0.17, 0),
    bot = P(0, 0.06, 0),
    l = P(-0.06, 0.11, 0),
    r = P(0.06, 0.11, 0);
  for (const [a, b] of [
    [nose, l],
    [l, tailB],
    [tailB, r],
    [r, nose],
  ]) {
    tri(a, b, top, brown, 0);
    tri(b, a, bot, belly, 0);
  }
  // head
  const hc = P(0, 0.19, 0.1);
  tri(P(-0.035, 0.16, 0.08), P(0.035, 0.16, 0.08), hc, brown, 0);
  tri(P(0, 0.16, 0.15), P(-0.035, 0.16, 0.08), hc, brown, 0);
  tri(P(0.035, 0.16, 0.08), P(0, 0.16, 0.15), hc, brown, 0);
  // tail
  tri(P(-0.03, 0.12, -0.1), P(0.03, 0.12, -0.1), P(0, 0.13, -0.22), dark, 0);
  // wings
  for (const s of [-1, 1]) tri(P(s * 0.04, 0.15, 0.06), P(s * 0.04, 0.15, -0.06), P(s * 0.2, 0.15, -0.02), dark, s);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('aWing', new THREE.Float32BufferAttribute(flag, 1));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const spots: [number, number, number][] = [
    [CITY.x, CITY.z, 30],
    [CITY.x + 18, CITY.z + 26, 16],
    [-45, 85, 14],
    [40, 95, 16],
    [-60, 32, 14],
    [HAMLET.x, HAMLET.z, 22],
    [28, 128, 14],
  ];
  const n = spots.length * BIRDS_PER;
  flapAttr = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2); // x = flap amount, y = phase
  flapAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aFlap', flapAttr);
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.9,
    side: THREE.DoubleSide,
    flatShading: true,
  });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = timeUniform;
    sh.vertexShader =
      'uniform float uTime;\nattribute float aWing;\nattribute vec2 aFlap;\n' +
      sh.vertexShader.replace(
        '#include <begin_vertex>',
        /* glsl */ `#include <begin_vertex>
      if (abs(aWing) > 0.5) {
        // folded along the back when perched, beating fast in flight (with short glides)
        float beat = sin(uTime * 34.0 + aFlap.y) * (0.75 + 0.25 * sin(uTime * 3.0 + aFlap.y));
        float ang = mix(-0.15, beat * 1.1, aFlap.x);
        float fold = mix(0.35, 1.0, aFlap.x);
        float wx = (transformed.x) * fold;
        transformed.x = wx * cos(ang);
        transformed.y += abs(wx) * sin(ang);
      }`,
      );
  };
  mat.customProgramCacheKey = () => 'lifeBirds';
  birdMesh = new THREE.InstancedMesh(geo, mat, n);
  birdMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  birdMesh.frustumCulled = false;
  birdMesh.castShadow = false;
  scene.add(birdMesh);
  let i = 0;
  for (const [cx, cz, r] of spots) {
    const g: Group = { cx, cz, r, perches: [], birds: [], calm: 0, base: i, active: false };
    for (let k = 0; k < BIRDS_PER; k++, i++) {
      g.birds.push({
        x: cx,
        y: 0,
        z: cz,
        yaw: Math.random() * 6.28,
        fly: 0,
        t: 0,
        dur: 1,
        delay: 0,
        peck: Math.random() * 5,
        hop: 0,
        ax: 0,
        ay: 0,
        az: 0,
        mx: 0,
        my: 0,
        mz: 0,
        bx: 0,
        by: 0,
        bz: 0,
      });
      flapAttr.setXY(i, 0, Math.random() * 6.28);
    }
    groups.push(g);
  }
  // park every bird out of sight until its group gets perches
  for (let k = 0; k < n; k++) birdMesh.setMatrixAt(k, hidden);
}
const hidden = new THREE.Matrix4().makeScale(0, 0, 0);

/** Grass density (0..1) from the baked ground map. */
function grassAt(x: number, z: number) {
  const t = groundMap.value;
  if (!t) return 1;
  const S = t.image.width,
    d = t.image.data as Float32Array;
  const i = Math.round((x / WORLD_SIZE + 0.5) * (S - 1)),
    j = Math.round((z / WORLD_SIZE + 0.5) * (S - 1));
  return i < 0 || j < 0 || i >= S || j >= S ? 1 : d[(j * S + i) * 4 + 1];
}

/** Find perches: roof ridges and wall tops by casting rays down onto the physics world, plus open ground. */
function findPerches() {
  const ray = new RAPIER.Ray({ x: 0, y: 80, z: 0 }, { x: 0, y: -1, z: 0 });
  for (const g of groups) {
    const roofs: THREE.Vector3[] = [],
      ground: THREE.Vector3[] = [];
    for (let k = 0; k < 400 && (roofs.length < 8 || ground.length < 6); k++) {
      const a = Math.random() * Math.PI * 2,
        d = Math.sqrt(Math.random()) * g.r;
      const x = g.cx + Math.cos(a) * d,
        z = g.cz + Math.sin(a) * d;
      const gy = heightAt(x, z);
      ray.origin = { x, y: gy + 40, z };
      const hit = world.castRay(ray, 60, true);
      const y = hit ? gy + 40 - hit.timeOfImpact : gy;
      if (y - gy > 2.6 && roofs.length < 8) roofs.push(new THREE.Vector3(x, y, z));
      // ground perches only where the grass is short (paths, yards, the square): in a meadow they'd vanish
      else if (Math.abs(y - gy) < 0.15 && ground.length < 6 && grassAt(x, z) < 0.25)
        ground.push(new THREE.Vector3(x, gy, z));
    }
    g.perches = [...roofs, ...ground];
    if (!g.perches.length) g.perches.push(new THREE.Vector3(g.cx, heightAt(g.cx, g.cz), g.cz));
    // start the flock sitting on one perch, spread a little
    const p = g.perches[Math.floor(Math.random() * g.perches.length)];
    for (const b of g.birds) land(b, p);
  }
}
function land(b: Bird, p: THREE.Vector3) {
  const a = Math.random() * 6.28,
    r = Math.random() * 0.9;
  b.x = p.x + Math.cos(a) * r;
  b.z = p.z + Math.sin(a) * r;
  // roofs slope: sit where the ray hit (close to the ridge); ground: on the terrain
  b.y = p.y > heightAt(p.x, p.z) + 1 ? p.y : heightAt(b.x, b.z);
  b.fly = 0;
}
function takeOff(g: Group, from: THREE.Vector3) {
  const p = g.perches[Math.floor(Math.random() * g.perches.length)];
  for (const b of g.birds) {
    // a curved escape: up and away from the threat, swinging round to the new perch
    const ax = b.x - from.x,
      az = b.z - from.z,
      al = Math.hypot(ax, az) || 1;
    b.ax = b.x;
    b.ay = b.y;
    b.az = b.z;
    const a = Math.random() * 6.28,
      r = Math.random() * 1.2;
    b.bx = p.x + Math.cos(a) * r;
    b.bz = p.z + Math.sin(a) * r;
    b.by = p.y > heightAt(p.x, p.z) + 1 ? p.y : heightAt(b.bx, b.bz);
    const midOut = 9 + Math.random() * 6;
    b.mx = (b.ax + b.bx) / 2 + (ax / al) * midOut + (Math.random() - 0.5) * 8;
    b.mz = (b.az + b.bz) / 2 + (az / al) * midOut + (Math.random() - 0.5) * 8;
    b.my = Math.max(b.ay, b.by) + 7 + Math.random() * 5;
    const len = Math.hypot(b.mx - b.ax, b.mz - b.az) + Math.hypot(b.bx - b.mx, b.bz - b.mz) + 12;
    b.dur = len / (7.5 + Math.random() * 2);
    b.t = 0;
    b.delay = Math.random() * 0.35;
    b.fly = 1;
  }
  g.calm = 4;
}

const _m = new THREE.Matrix4(),
  _q = new THREE.Quaternion(),
  _p = new THREE.Vector3(),
  _s = new THREE.Vector3(1, 1, 1),
  _e = new THREE.Euler();
const threat = new THREE.Vector3();

function updateBirds(dt: number, player: THREE.Vector3) {
  if (!birdMesh || !flapAttr) return;
  if (!perchesReady) {
    perchesReady = true;
    findPerches();
  }
  const pv = game.player?.vel;
  const speed = pv ? Math.hypot(pv.x, pv.z) : 0;
  const hp = horse?.pos;
  let dirty = false;
  for (const g of groups) {
    const near = Math.abs(g.cx - player.x) < g.r + 70 && Math.abs(g.cz - player.z) < g.r + 70;
    if (!near) {
      if (g.active) {
        for (let k = 0; k < BIRDS_PER; k++) birdMesh.setMatrixAt(g.base + k, hidden);
        dirty = true;
        g.active = false;
      }
      continue;
    }
    g.active = true;
    dirty = true;
    g.calm -= dt;
    const flying = g.birds[0].fly > 0;
    if (!flying && g.calm <= 0) {
      // startled by someone walking up close, from further off when running or riding
      const scare = speed > 4.5 ? 11 : 6;
      let hit = false;
      for (const b of g.birds) {
        if (Math.hypot(b.x - player.x, b.z - player.z) < scare && Math.abs(b.y - player.y) < 6) {
          hit = true;
          threat.copy(player);
          break;
        }
        if (hp && Math.hypot(b.x - hp.x, b.z - hp.z) < 7 && Math.abs(b.y - hp.y) < 6) {
          hit = true;
          threat.copy(hp);
          break;
        }
      }
      if (!hit && Math.random() < dt / 40) {
        hit = true;
        threat.set(g.birds[0].x + 3, 0, g.birds[0].z);
      } // and sometimes just because
      if (hit) takeOff(g, threat);
    }
    for (let k = 0; k < BIRDS_PER; k++) {
      const b = g.birds[k];
      let x = b.x,
        y = b.y,
        z = b.z,
        yaw = b.yaw,
        pitch = 0,
        flap = 0;
      if (b.fly > 0) {
        b.t += dt;
        const u = Math.min(1, Math.max(0, (b.t - b.delay) / b.dur));
        // quadratic bezier a -> m -> b, eased so they burst off and flare to land
        const e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
        const i1 = 1 - e;
        x = i1 * i1 * b.ax + 2 * i1 * e * b.mx + e * e * b.bx;
        y = i1 * i1 * b.ay + 2 * i1 * e * b.my + e * e * b.by;
        z = i1 * i1 * b.az + 2 * i1 * e * b.mz + e * e * b.bz;
        const tx = 2 * i1 * (b.mx - b.ax) + 2 * e * (b.bx - b.mx),
          tz = 2 * i1 * (b.mz - b.az) + 2 * e * (b.bz - b.mz),
          ty = 2 * i1 * (b.my - b.ay) + 2 * e * (b.by - b.my);
        if (u > 0) {
          yaw = Math.atan2(tx, tz);
          pitch = -Math.atan2(ty, Math.hypot(tx, tz)) * 0.6;
        }
        flap = u > 0 && u < 1 ? 1 : 0;
        if (u >= 1) {
          b.x = b.bx;
          b.y = b.by;
          b.z = b.bz;
          b.fly = 0;
          b.yaw = yaw;
        }
      } else {
        // pecking and the odd hop
        b.peck -= dt;
        if (b.peck < 0) {
          b.peck = 0.6 + Math.random() * 2.5;
          if (Math.random() < 0.4) {
            const a = b.yaw + (Math.random() - 0.5) * 2;
            b.yaw = a;
            if (b.y - heightAt(b.x, b.z) < 0.5) {
              b.x += Math.sin(a) * 0.25;
              b.z += Math.cos(a) * 0.25;
              b.y = heightAt(b.x, b.z);
            }
            b.hop = 0.18;
          }
        }
        b.hop = Math.max(0, b.hop - dt);
        y += Math.sin((b.hop / 0.18) * Math.PI) * 0.07;
        pitch = b.peck < 0.25 ? 0.6 : 0;
      }
      flapAttr.setX(g.base + k, flap);
      _e.set(pitch, yaw, 0, 'YXZ');
      _q.setFromEuler(_e);
      _m.compose(_p.set(x, y, z), _q, _s);
      birdMesh.setMatrixAt(g.base + k, _m);
    }
  }
  if (dirty) {
    birdMesh.instanceMatrix.needsUpdate = true;
    flapAttr.needsUpdate = true;
  }
}

// ---------- the actors that part the grass ----------
const nearD = [0, 0, 0, 0];
const nearP: (THREE.Vector3 | null)[] = [null, null, null, null];
function updateBenders(player: THREE.Vector3) {
  if (horse) setBender(1, horse.pos.x, horse.pos.y, horse.pos.z, 2.3);
  else clearBender(1);
  nearD.fill(900);
  nearP.fill(null);
  const consider = (p: THREE.Vector3) => {
    const d = (p.x - player.x) ** 2 + (p.z - player.z) ** 2;
    if (d >= nearD[3]) return;
    let i = 3;
    while (i > 0 && nearD[i - 1] > d) {
      nearD[i] = nearD[i - 1];
      nearP[i] = nearP[i - 1];
      i--;
    }
    nearD[i] = d;
    nearP[i] = p;
  };
  for (const e of game.enemies) if (e.alive) consider(e.position);
  for (const n of game.npcs) consider(n.position);
  for (let i = 0; i < 4; i++) {
    const p = nearP[i];
    if (p) setBender(2 + i, p.x, p.y, p.z, 1.3);
    else clearBender(2 + i);
  }
}

// ---------- build / update ----------
export function buildLife() {
  buildLeaves();
  buildMotes();
  buildDragonflies();
  buildBirds();
}

const toggles = { leaves: true, motes: true, dragonflies: true, birds: true, clouds: true };

/** Per frame, after updateWeather (reads weather.rain). cam: the camera position; player: the player's feet. */
export function updateLife(dt: number, cam: THREE.Vector3, player: THREE.Vector3) {
  const indoors = inCrypt(player.x, player.z);
  updateWind(dt, weather.rain, indoors);
  centerU.value.set(cam.x, cam.z);
  driftU.value.x += wind.dir.x * wind.strength * 1.1 * dt;
  driftU.value.y += wind.dir.y * wind.strength * 1.1 * dt;
  driftU.value.set(driftU.value.x % 4000, driftU.value.y % 4000);
  if (motes) {
    motes.visible = toggles.motes && !indoors && weather.rain < 0.95;
    (motes.material as THREE.ShaderMaterial).uniforms.uRain.value = weather.rain;
  }
  if (leafMesh) leafMesh.visible = toggles.leaves && !indoors;
  if (dragonflies)
    dragonflies.visible =
      toggles.dragonflies && weather.rain < 0.3 && Math.hypot(cam.x - LAKE.x, cam.z - LAKE.z) < LAKE.r + 55;
  if (birdMesh) birdMesh.visible = toggles.birds && !indoors;
  if (game.player) updateBenders(player);
  updateLake(dt, player, indoors ? 0 : weather.rain);
  if (toggles.birds && !indoors) updateBirds(dt, player);
}

// test hooks (A/B performance and screenshots)
(window as unknown as Record<string, unknown>).life = {
  toggles,
  wind,
  groundMap,
  jump: lakeJumpSoon,
  birds: () =>
    groups.map((g) => [
      g.perches.length,
      g.birds[0].fly,
      +g.birds[0].x.toFixed(1),
      +g.birds[0].y.toFixed(1),
      +g.birds[0].z.toFixed(1),
    ]),
  set(name: keyof typeof toggles, on: boolean) {
    toggles[name] = on;
    if (name === 'clouds') setCloudShadows(on);
  },
};
