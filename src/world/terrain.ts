import * as THREE from 'three';
import { scene, timeUniform } from '../core/engine';
import { windU, WIND_GLSL, BEND_GLSL, setBender } from './wind';
import { canopySpots } from './nature';
import { buildLake, lakeGround } from './lake';
import { RAPIER, world, staticBody, staticBox } from '../core/physics';
import { fbm, mulberry32, rng, smoothstep } from '../core/math';
import { perfHooks, grassDensitySetting, updatePerf } from '../core/perf';

import {
  CASTLE,
  CITY,
  LAKE,
  WORLD_SIZE,
  distCastle,
  distCity,
  distLake,
  heightAt,
  roadDistance,
  edgeRadius,
  FOREST_W,
  FOREST_E,
  FOREST_S,
  PINES_W,
  MARSH,
  MARSH_WATER,
  HAMLET,
  BANDITS,
  GRAVEYARD,
  RUINS,
  STONES,
  GRASS_CLEAR,
} from './layout';

const SEG = 360;

export function buildTerrain() {
  const geo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, SEG, SEG);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  const grassA = new THREE.Color(0x6aa84f),
    grassB = new THREE.Color(0x9bbf4a),
    grassDry = new THREE.Color(0xc2b25a);
  const dirt = new THREE.Color(0x9c7a52),
    stone = new THREE.Color(0x8d8578),
    rock = new THREE.Color(0x7c7a76);
  const snow = new THREE.Color(0xf2f0ea),
    sand = new THREE.Color(0xd8c38a),
    forest = new THREE.Color(0x4f8a3c);
  const fenGrass = new THREE.Color(0x6b7a3e),
    mud = new THREE.Color(0x3a3324);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i);
    const h = heightAt(x, z);
    pos.setY(i, h);

    const n = fbm(x * 0.05, z * 0.05, 3);
    c.copy(grassA).lerp(grassB, smoothstep(-0.3, 0.4, n));
    c.lerp(grassDry, smoothstep(0.25, 0.55, fbm(x * 0.013 + 9, z * 0.013, 2)) * 0.6);
    const forestMask =
      1 -
      Math.min(
        ...[FOREST_W, FOREST_E, FOREST_S, PINES_W].map((f) =>
          smoothstep(f.r * 0.7, f.r * 1.07, Math.hypot(x - f.x, z - f.z)),
        ),
      );
    c.lerp(forest, forestMask * 0.7);
    // the fen: sour olive grass, black mud at the waterline
    const fen = 1 - smoothstep(MARSH.r * 0.6, MARSH.r * 1.2, Math.hypot(x - MARSH.x, z - MARSH.z));
    c.lerp(fenGrass, fen * 0.75);
    c.lerp(mud, fen * smoothstep(MARSH_WATER + 0.9, MARSH_WATER + 0.1, h));
    // trodden earth in the hamlet yard, the stockade, the graveyard and the ruins
    for (const p of [HAMLET, BANDITS, GRAVEYARD, RUINS, STONES])
      c.lerp(
        p === RUINS || p === STONES ? stone : dirt,
        (1 - smoothstep(p.r * 0.5, p.r * 1.05, Math.hypot(x - p.x, z - p.z) + n * 3)) * (p === HAMLET ? 0.35 : 0.55),
      );
    if (distLake(x, z) < LAKE.r + 2.5) c.lerp(sand, smoothstep(LAKE.r + 2.5, LAKE.r - 1, distLake(x, z)));
    c.lerp(dirt, 1 - smoothstep(2.2, 4, roadDistance(x, z) + n * 0.8));
    if (distCity(x, z) < 17) c.lerp(stone, 0.85);
    if (distCastle(x, z) < CASTLE.half) c.lerp(stone, 0.7);
    c.lerp(rock, smoothstep(9, 16, h));
    c.lerp(snow, smoothstep(30, 40, h + n * 4));
    colors.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const groundMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  groundMat.onBeforeCompile = (sh) => {
    sh.vertexShader =
      'varying vec3 vWorldP;\nvarying vec3 vWorldN;\n' +
      sh.vertexShader.replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
       vWorldP = (modelMatrix * vec4(transformed, 1.0)).xyz;
       vWorldN = normalize(mat3(modelMatrix) * objectNormal);`,
      );
    sh.fragmentShader =
      `varying vec3 vWorldP;
      varying vec3 vWorldN;
      float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vnoise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(h2(i), h2(i + vec2(1, 0)), u.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), u.x), u.y);
      }
      ` +
      sh.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
       // painted detail: soft mottling at two scales and rocky cliffs on steep slopes
       float n1 = vnoise(vWorldP.xz * 0.35);
       float n2 = vnoise(vWorldP.xz * 2.1);
       diffuseColor.rgb *= 0.86 + n1 * 0.2 + n2 * 0.08;
       float steep = smoothstep(0.82, 0.62, vWorldN.y);
       vec3 cliff = vec3(0.42, 0.39, 0.36) * (0.8 + n2 * 0.35);
       diffuseColor.rgb = mix(diffuseColor.rgb, cliff, steep * 0.85);`,
      );
  };
  // Drawn as 6x6 tiles that share the vertex buffers (one upload, seamless normals), each with its own
  // index range and bounds, so the camera skips the ground behind it instead of drawing all of it.
  const TILE_SEGS = SEG / 6,
    row = SEG + 1,
    gi = geo.index!.array;
  const ground = new THREE.Group();
  ground.name = 'terrain';
  for (let ty = 0; ty < SEG; ty += TILE_SEGS)
    for (let tx = 0; tx < SEG; tx += TILE_SEGS) {
      const idx: number[] = [];
      let lo = Infinity,
        hi = -Infinity;
      for (let iy = ty; iy < ty + TILE_SEGS; iy++)
        for (let ix = tx; ix < tx + TILE_SEGS; ix++) {
          const q = (iy * SEG + ix) * 6; // PlaneGeometry: two triangles per quad, row by row
          for (let k = 0; k < 6; k++) idx.push(gi[q + k]);
        }
      for (let iy = ty; iy <= ty + TILE_SEGS; iy++)
        for (let ix = tx; ix <= tx + TILE_SEGS; ix++) {
          const h = pos.getY(iy * row + ix);
          lo = Math.min(lo, h);
          hi = Math.max(hi, h);
        }
      const tg = new THREE.BufferGeometry();
      for (const k of ['position', 'normal', 'color'] as const) tg.setAttribute(k, geo.attributes[k]);
      tg.setIndex(idx);
      const x0 = pos.getX(ty * row + tx),
        z0 = pos.getZ(ty * row + tx);
      const x1 = pos.getX((ty + TILE_SEGS) * row + tx + TILE_SEGS),
        z1 = pos.getZ((ty + TILE_SEGS) * row + tx + TILE_SEGS);
      tg.boundingBox = new THREE.Box3(
        new THREE.Vector3(Math.min(x0, x1), lo, Math.min(z0, z1)),
        new THREE.Vector3(Math.max(x0, x1), hi, Math.max(z0, z1)),
      );
      tg.boundingSphere = tg.boundingBox.getBoundingSphere(new THREE.Sphere());
      const tile = new THREE.Mesh(tg, groundMat);
      tile.receiveShadow = true;
      ground.add(tile);
    }
  scene.add(ground);

  // The physics collider uses the exact same triangles as the visible ground.
  world.createCollider(
    RAPIER.ColliderDesc.trimesh(new Float32Array(pos.array), new Uint32Array(geo.index!.array)),
    staticBody,
  );

  // Invisible wall ring so nobody walks off the map.
  for (let i = 0; i < 120; i++) {
    const a = (i / 120) * Math.PI * 2;
    const dx = Math.cos(a),
      dz = Math.sin(a);
    const R = edgeRadius(dx * 100, dz * 100) - 24;
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a);
    staticBox(dx * R, heightAt(dx * R, dz * R) + 10, dz * R, 1, 40, (R * Math.PI) / 120 + 2, q);
  }

  // Lake water: wind ripples, sun sparkle, shoreline foam, rain rings, jumping fish (lake.ts)
  buildLake();
}

/**
 * Dense grass that follows the player.
 *
 * Blades live in a 5x5 ring of 17 m tiles around the camera (one InstancedMesh each, sharing one
 * material). A tile that falls more than half the ring behind the player jumps to the far side, so the
 * field is always centred on the player; tiles beyond the grass radius are skipped and the rest are
 * frustum-culled on their own bounds. In the vertex shader every blade looks up the ground height and
 * grass density from a baked texture and sways in the wind. Blades near the player bend away from
 * their feet. Far away, the painted ground colour takes over.
 */
const GRASS_R = 34;
export const grassUniforms = {
  uCenter: { value: new THREE.Vector2() },
  uPlayer: { value: new THREE.Vector3() },
};

/**
 * Cut grass: a ring buffer of recent sword cuts (xz centre, radius, time cut). Blades inside a cut collapse
 * to stubble at once and grow back after about a minute. 32 circles is plenty: a cut is a whole swing.
 */
const CUTS = 32;
const cutU = {
  uCuts: { value: Array.from({ length: CUTS }, () => new THREE.Vector4(0, 0, 0, -1e4)) },
  uCutN: { value: 0 },
};
export const GRASS_REGROW = 60;
const CUT_GONE = GRASS_REGROW + 20; // fully grown back
/** Mow a circle of grass at (x, z). */
export function cutGrass(x: number, z: number, r: number) {
  const c = cutU.uCuts.value,
    t = timeUniform.value;
  let n = cutU.uCutN.value;
  if (n >= CUTS) {
    // full: drop the oldest
    for (let i = 1; i < CUTS; i++) c[i - 1].copy(c[i]);
    n = CUTS - 1;
  }
  c[n].set(x, z, r, t);
  cutU.uCutN.value = n + 1;
}
/** Forget cuts that have grown back, so the shader only loops over live ones. */
function tidyCuts() {
  const c = cutU.uCuts.value,
    t = timeUniform.value;
  let n = 0;
  for (let i = 0; i < cutU.uCutN.value; i++) if (t - c[i].w < CUT_GONE) c[n++].copy(c[i]);
  cutU.uCutN.value = n;
}
/** True when (x, z) was mown recently (still stubble). */
export function grassCutAt(x: number, z: number) {
  const t = timeUniform.value;
  for (let i = 0; i < cutU.uCutN.value; i++) {
    const c = cutU.uCuts.value[i];
    if (t - c.w < GRASS_REGROW && (x - c.x) ** 2 + (z - c.y) ** 2 < c.z * c.z * 0.8) return true;
  }
  return false;
}
/** Grass density 0..1 at (x, z) from the baked ground map (0 before the grass is built). */
export function grassDensity(x: number, z: number) {
  const tex = groundMap.value;
  if (!tex) return 0;
  const size = tex.image.width,
    data = tex.image.data as unknown as Float32Array;
  const i = Math.round((x / WORLD_SIZE + 0.5) * (size - 1)),
    j = Math.round((z / WORLD_SIZE + 0.5) * (size - 1));
  if (i < 0 || j < 0 || i >= size || j >= size) return 0;
  return data[(j * size + i) * 4 + 1];
}

function bakeGroundMap(size: number) {
  // R = height, G = grass density, B = dryness (yellow tint), A = leafy canopy overhead (falling leaves)
  const canopy = new Float32Array(size * size);
  const cell = WORLD_SIZE / (size - 1);
  for (const t of canopySpots) {
    const ci = Math.round((t.x / WORLD_SIZE + 0.5) * (size - 1)),
      cj = Math.round((t.z / WORLD_SIZE + 0.5) * (size - 1));
    const tr = t.r * 1.7; // leaves drift: the drop zone is wider than the crown
    const rc = Math.ceil(tr / cell);
    for (let dj = -rc; dj <= rc; dj++)
      for (let di = -rc; di <= rc; di++) {
        const i = ci + di,
          j = cj + dj;
        if (i < 0 || j < 0 || i >= size || j >= size) continue;
        const k = 1 - (Math.hypot(di, dj) * cell) / tr;
        if (k > 0) canopy[j * size + i] = Math.max(canopy[j * size + i], Math.min(1, k * 1.6));
      }
  }
  const data = new Float32Array(size * size * 4);
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const x = (i / (size - 1) - 0.5) * WORLD_SIZE,
        z = (j / (size - 1) - 0.5) * WORLD_SIZE;
      const h = heightAt(x, z);
      let d = 1;
      d = Math.min(d, smoothstep(2.6, 4.6, roadDistance(x, z)));
      d = Math.min(d, smoothstep(CITY.r - 7, CITY.r - 2, distCity(x, z)) * 0.85 + (distCity(x, z) > CITY.r ? 0.15 : 0));
      d = Math.min(d, smoothstep(CASTLE.half + 1, CASTLE.half + 5, distCastle(x, z)));
      d = Math.min(d, smoothstep(LAKE.r + 1, LAKE.r + 3.5, distLake(x, z)));
      d = Math.min(d, 1 - smoothstep(8, 13, h));
      if (Math.hypot(x - MARSH.x, z - MARSH.z) < MARSH.r * 1.3)
        d = Math.min(d, smoothstep(MARSH_WATER + 0.15, MARSH_WATER + 0.5, h));
      for (const c of GRASS_CLEAR)
        if (Math.abs(x - c.x) < c.r && Math.abs(z - c.z) < c.r)
          d = Math.min(d, smoothstep(c.r * 0.45, c.r, Math.hypot(x - c.x, z - c.z)));
      d *= 0.75 + 0.25 * smoothstep(-0.4, 0.3, fbm(x * 0.08, z * 0.08, 2)); // patchy meadows
      const k = (j * size + i) * 4;
      data[k] = h;
      data[k + 1] = d;
      data[k + 2] = smoothstep(0.15, 0.55, fbm(x * 0.013 + 9, z * 0.013, 2));
      data[k + 3] = canopy[j * size + i];
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.FloatType);
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

const TILES = 5,
  TILE = 17,
  RING = TILES * TILE; // ring covers GRASS_R + half a tile in every direction
/** The original field: 80k blades over a (2 * GRASS_R)^2 square. Same density per square metre here. */
const BLADES_PER_TILE = Math.round((80000 / (4 * GRASS_R * GRASS_R)) * TILE * TILE);
interface GrassTile {
  mesh: THREE.Mesh;
  geo: THREE.InstancedBufferGeometry;
  i: number;
  j: number;
  ox: number;
  oz: number;
}
const grassTiles: GrassTile[] = [];
const grassRoot = new THREE.Group();

export function buildGrass() {
  // A curved, tapered blade with 4 segments (local: x = width, y = height).
  const SEGS = 4,
    H = 1;
  const verts: number[] = [],
    idx: number[] = [];
  for (let i = 0; i <= SEGS; i++) {
    const t = i / SEGS;
    const w = 0.045 * (1 - t * 0.92);
    verts.push(-w, t * H, 0, w, t * H, 0);
  }
  for (let i = 0; i < SEGS; i++) {
    const a = i * 2;
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const base = new THREE.BufferGeometry();
  base.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  base.setAttribute(
    'normal',
    new THREE.Float32BufferAttribute(
      new Array(verts.length).fill(0).map((_, k) => (k % 3 === 1 ? 1 : 0)),
      3,
    ),
  );
  base.setIndex(idx);

  // the old single field drew 80k x 4 numbers from the shared seeded rng: keep the sequence, so every
  // later placement (critters, enemy camps) stays exactly where it was
  for (let i = 0; i < 80000 * 4; i++) rng();
  const r = mulberry32(4242);

  const ground = bakeGroundMap(1024);
  groundMap.value = ground;
  lakeGround(ground);
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.85, side: THREE.DoubleSide, color: 0xffffff });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, {
      uTime: timeUniform,
      uGround: { value: ground },
      uSize: { value: WORLD_SIZE },
      uR: { value: GRASS_R },
      ...grassUniforms,
      ...windU,
      ...cutU,
    });
    sh.vertexShader =
      `
      uniform float uTime, uSize, uR;
      uniform sampler2D uGround;
      uniform vec2 uCenter;
      uniform vec4 uCuts[${CUTS}];
      uniform int uCutN;
      attribute vec4 aBlade;
      varying vec4 vGrass;
      ` +
      WIND_GLSL +
      BEND_GLSL +
      sh.vertexShader
        .replace(
          '#include <beginnormal_vertex>',
          `
        vec3 objectNormal = vec3(0.0, 1.0, 0.0);`,
        )
        .replace(
          '#include <begin_vertex>',
          `
        // the blade's tile is placed around the player on the CPU (mesh position)
        vec2 wp = (modelMatrix * vec4(aBlade.x, 0.0, aBlade.y, 1.0)).xz;
        vec2 rel = wp - uCenter;
        vec4 g = texture2D(uGround, wp / uSize + 0.5);
        float dist = length(rel);
        float rnd = aBlade.w;
        // density test + fade out at the edge of the patch
        float keep = step(rnd, g.g) * (1.0 - smoothstep(uR * 0.72, uR * 0.98, dist));
        float hgt = (0.32 + fract(rnd * 7.31) * 0.42) * (0.75 + g.g * 0.4) * keep;
        // mown by a sword: stubble with a ragged edge, growing back after a minute
        float mown = 0.0;
        for (int i = 0; i < ${CUTS}; i++) {
          if (i >= uCutN) break;
          vec4 cu = uCuts[i];
          vec2 dc = wp - cu.xy;
          float age = uTime - cu.w;
          if (age > ${CUT_GONE}.0 || dot(dc, dc) > cu.z * cu.z) continue;
          float edge = 1.0 - smoothstep(cu.z * 0.6, cu.z, length(dc) + (fract(rnd * 13.7) - 0.5) * 0.6);
          mown = max(mown, edge * (1.0 - smoothstep(${GRASS_REGROW - 5}.0, ${CUT_GONE}.0, age + fract(rnd * 5.3) * 12.0)));
        }
        hgt *= 1.0 - mown * (0.82 - fract(rnd * 3.1) * 0.12);
        float c = cos(aBlade.z), s = sin(aBlade.z);
        vec3 p = vec3(position.x * c, position.y * hgt, position.x * s);
        float t = position.y;
        // natural droop along the blade's facing, plus the shared wind: gust fronts roll across the field
        vec2 bend = vec2(c, s) * (0.06 + rnd * 0.1);
        bend += windSway(wp, rnd * 6.283) * (0.42 + fract(rnd * 3.7) * 0.2);
        // a quick flutter at the tips
        bend += uWind.xy * sin(uWindT * 7.0 + rnd * 40.0 + wp.x * 0.9) * 0.04 * uWind.z;
        // part around the player, the horse and anyone fighting nearby, and flatten under their feet
        vec2 push = bendAway(wp, g.r);
        bend += push * 1.05;
        float bl = length(bend);
        bend *= min(1.0, 1.15 / max(bl, 1e-3));
        p.xz += bend * t * t * hgt;
        p.y -= length(bend) * t * t * hgt * 0.35;
        vec3 transformed = p + vec3(aBlade.x, g.r - 0.04, aBlade.y);
        vGrass = vec4(t, g.b, rnd, windGust(wp) * min(1.0, uWind.z * 1.2));`,
        );
    sh.fragmentShader =
      'varying vec4 vGrass;\n' +
      sh.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
       vec3 root = vec3(0.16, 0.3, 0.08);
       vec3 tip = mix(vec3(0.5, 0.72, 0.24), vec3(0.78, 0.74, 0.34), vGrass.y * 0.7);
       tip *= 0.85 + vGrass.z * 0.3;
       // a passing gust lays the blades over and they catch the light: a bright wave crossing the field
       tip *= 1.0 + vGrass.w * 0.22;
       diffuseColor.rgb = mix(root, tip, smoothstep(0.0, 1.0, vGrass.x));`,
      );
  };
  mat.customProgramCacheKey = () => 'grassfield-tiled';

  grassRoot.name = 'grass';
  for (let j = 0; j < TILES; j++)
    for (let i = 0; i < TILES; i++) {
      const geo = new THREE.InstancedBufferGeometry();
      geo.index = base.index;
      geo.setAttribute('position', base.attributes.position);
      geo.setAttribute('normal', base.attributes.normal);
      const inst = new Float32Array(BLADES_PER_TILE * 4);
      for (let k = 0; k < BLADES_PER_TILE; k++) {
        inst[k * 4] = r() * TILE; // tile-local x
        inst[k * 4 + 1] = r() * TILE; // tile-local z
        inst[k * 4 + 2] = r() * Math.PI * 2; // facing
        inst[k * 4 + 3] = r(); // random per blade (also its density threshold)
      }
      geo.setAttribute('aBlade', new THREE.InstancedBufferAttribute(inst, 4));
      geo.instanceCount = BLADES_PER_TILE;
      geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(TILE / 2, 0, TILE / 2), TILE);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      grassRoot.add(mesh);
      grassTiles.push({ mesh, geo, i, j, ox: NaN, oz: NaN });
    }
  scene.add(grassRoot);
  perfHooks.grassDensity = setGrassCount;
  setGrassCount(grassDensitySetting());
}

/** Quality presets: draw only the first k of each tile's (random-order) blades. */
function setGrassCount(k: number) {
  const n = Math.round(BLADES_PER_TILE * Math.min(1, Math.max(0.1, k)));
  for (const t of grassTiles) t.geo.instanceCount = n;
}

/** Place every tile within half a ring of (cx, cz); re-measure a tile's height range when it moves. */
function placeGrass(cx: number, cz: number) {
  const reach = GRASS_R * 0.98;
  for (const t of grassTiles) {
    const lx = t.i * TILE,
      lz = t.j * TILE;
    const ox = lx + RING * Math.round((cx - lx - TILE / 2) / RING);
    const oz = lz + RING * Math.round((cz - lz - TILE / 2) / RING);
    if (ox !== t.ox || oz !== t.oz) {
      t.ox = ox;
      t.oz = oz;
      t.mesh.position.set(ox, 0, oz);
      t.mesh.updateMatrix();
      t.mesh.matrixWorld.copy(t.mesh.matrix);
      // bounds: the tile's ground height range, plus the tallest, most bent blade
      let lo = Infinity,
        hi = -Infinity;
      for (let b = 0; b <= 4; b++)
        for (let a = 0; a <= 4; a++) {
          const h = heightAt(ox + (a / 4) * TILE, oz + (b / 4) * TILE);
          lo = Math.min(lo, h);
          hi = Math.max(hi, h);
        }
      const bs = t.geo.boundingSphere!;
      bs.center.set(TILE / 2, (lo + hi) / 2 + 0.4, TILE / 2);
      bs.radius = Math.hypot(TILE * 0.5 + 1.2, TILE * 0.5 + 1.2, (hi - lo) / 2 + 1);
    }
    // tiles wholly outside the grass radius draw nothing: skip them
    const nx = Math.max(ox, Math.min(cx, ox + TILE)),
      nz = Math.max(oz, Math.min(cz, oz + TILE));
    t.mesh.visible = Math.hypot(nx - cx, nz - cz) < reach;
  }
}

/** Baked ground map (R height, G grass, B dryness, A canopy), shared with the lake and the ambient particles. */
export const groundMap = { value: null as THREE.DataTexture | null };

let cutTidy = 0;
export function updateGrass(center: THREE.Vector3, player: THREE.Vector3) {
  grassUniforms.uCenter.value.set(center.x, center.z);
  placeGrass(center.x, center.z);
  updatePerf(); // the per-frame budget work (src/core/perf.ts); a no-op if main.ts already called it this frame
  grassUniforms.uPlayer.value.copy(player);
  setBender(0, player.x, player.y, player.z, 1.5); // the player always parts the grass; life.ts fills the other slots
  if (cutU.uCutN.value && (cutTidy += 1) > 60) {
    cutTidy = 0;
    tidyCuts();
  } // drop grown-back cuts
}
