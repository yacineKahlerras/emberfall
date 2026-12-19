// The ground of the whole valley: one painted height-mapped mesh (drawn in tiles), its physics
// collider, and the invisible wall ring at the edge of the map.
import * as THREE from 'three';
import { scene } from '../../core/engine';
import { buildLake } from '../lake';
import { RAPIER, world, staticBody, staticBox } from '../../core/physics';
import { fbm, smoothstep } from '../../core/math';

import {
  CASTLE,
  LAKE,
  WORLD_SIZE,
  distanceToCastle,
  distanceToCity,
  distanceToLake,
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
} from '../layout';

/** Ground mesh resolution: quads along each side of the map. */
const GROUND_SEGMENTS = 360;

export function buildTerrain() {
  const geometry = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, GROUND_SEGMENTS, GROUND_SEGMENTS);
  geometry.rotateX(-Math.PI / 2);
  const positions = geometry.attributes.position as THREE.BufferAttribute;
  shapeAndPaintGround(geometry, positions);
  geometry.computeVertexNormals();

  const groundMaterial = createGroundMaterial();
  buildGroundTiles(geometry, positions, groundMaterial);

  // The physics collider uses the exact same triangles as the visible ground.
  world.createCollider(
    RAPIER.ColliderDesc.trimesh(new Float32Array(positions.array), new Uint32Array(geometry.index!.array)),
    staticBody,
  );

  buildEdgeWalls();

  // Lake water: wind ripples, sun sparkle, shoreline foam, rain rings, jumping fish (lake.ts)
  buildLake();
}

/** Lift every vertex to heightAt() and paint its colour (grass, forest, fen, yards, sand, roads, rock, snow). */
function shapeAndPaintGround(geometry: THREE.PlaneGeometry, positions: THREE.BufferAttribute) {
  const colors = new Float32Array(positions.count * 3);
  const color = new THREE.Color();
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

  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i),
      z = positions.getZ(i);
    const height = heightAt(x, z);
    positions.setY(i, height);

    const noise = fbm(x * 0.05, z * 0.05, 3);
    color.copy(grassA).lerp(grassB, smoothstep(-0.3, 0.4, noise));
    color.lerp(grassDry, smoothstep(0.25, 0.55, fbm(x * 0.013 + 9, z * 0.013, 2)) * 0.6);
    const forestMask =
      1 -
      Math.min(
        ...[FOREST_W, FOREST_E, FOREST_S, PINES_W].map((f) =>
          smoothstep(f.r * 0.7, f.r * 1.07, Math.hypot(x - f.x, z - f.z)),
        ),
      );
    color.lerp(forest, forestMask * 0.7);
    // the fen: sour olive grass, black mud at the waterline
    const fen = 1 - smoothstep(MARSH.r * 0.6, MARSH.r * 1.2, Math.hypot(x - MARSH.x, z - MARSH.z));
    color.lerp(fenGrass, fen * 0.75);
    color.lerp(mud, fen * smoothstep(MARSH_WATER + 0.9, MARSH_WATER + 0.1, height));
    // trodden earth in the hamlet yard, the stockade, the graveyard and the ruins
    for (const place of [HAMLET, BANDITS, GRAVEYARD, RUINS, STONES])
      color.lerp(
        place === RUINS || place === STONES ? stone : dirt,
        (1 - smoothstep(place.r * 0.5, place.r * 1.05, Math.hypot(x - place.x, z - place.z) + noise * 3)) *
          (place === HAMLET ? 0.35 : 0.55),
      );
    if (distanceToLake(x, z) < LAKE.r + 2.5)
      color.lerp(sand, smoothstep(LAKE.r + 2.5, LAKE.r - 1, distanceToLake(x, z)));
    color.lerp(dirt, 1 - smoothstep(2.2, 4, roadDistance(x, z) + noise * 0.8));
    if (distanceToCity(x, z) < 17) color.lerp(stone, 0.85);
    if (distanceToCastle(x, z) < CASTLE.half) color.lerp(stone, 0.7);
    color.lerp(rock, smoothstep(9, 16, height));
    color.lerp(snow, smoothstep(30, 40, height + noise * 4));
    colors.set([color.r, color.g, color.b], i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

/** Vertex-coloured ground with painted detail in the shader: two-scale mottling and rocky cliffs on steep slopes. */
function createGroundMaterial() {
  const groundMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  groundMaterial.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 vWorldP;\nvarying vec3 vWorldN;\n' +
      shader.vertexShader.replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
       vWorldP = (modelMatrix * vec4(transformed, 1.0)).xyz;
       vWorldN = normalize(mat3(modelMatrix) * objectNormal);`,
      );
    shader.fragmentShader =
      `varying vec3 vWorldP;
      varying vec3 vWorldN;
      float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vnoise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(h2(i), h2(i + vec2(1, 0)), u.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), u.x), u.y);
      }
      ` +
      shader.fragmentShader.replace(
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
  return groundMaterial;
}

/**
 * Drawn as 6x6 tiles that share the vertex buffers (one upload, seamless normals), each with its own
 * index range and bounds, so the camera skips the ground behind it instead of drawing all of it.
 */
function buildGroundTiles(
  geometry: THREE.PlaneGeometry,
  positions: THREE.BufferAttribute,
  groundMaterial: THREE.MeshStandardMaterial,
) {
  const TILE_SEGS = GROUND_SEGMENTS / 6,
    verticesPerRow = GROUND_SEGMENTS + 1,
    fullIndex = geometry.index!.array;
  const ground = new THREE.Group();
  ground.name = 'terrain';
  for (let ty = 0; ty < GROUND_SEGMENTS; ty += TILE_SEGS)
    for (let tx = 0; tx < GROUND_SEGMENTS; tx += TILE_SEGS) {
      const tileIndex: number[] = [];
      let lowest = Infinity,
        highest = -Infinity;
      for (let iy = ty; iy < ty + TILE_SEGS; iy++)
        for (let ix = tx; ix < tx + TILE_SEGS; ix++) {
          const quadStart = (iy * GROUND_SEGMENTS + ix) * 6; // PlaneGeometry: two triangles per quad, row by row
          for (let k = 0; k < 6; k++) tileIndex.push(fullIndex[quadStart + k]);
        }
      for (let iy = ty; iy <= ty + TILE_SEGS; iy++)
        for (let ix = tx; ix <= tx + TILE_SEGS; ix++) {
          const height = positions.getY(iy * verticesPerRow + ix);
          lowest = Math.min(lowest, height);
          highest = Math.max(highest, height);
        }
      const tileGeometry = new THREE.BufferGeometry();
      for (const name of ['position', 'normal', 'color'] as const)
        tileGeometry.setAttribute(name, geometry.attributes[name]);
      tileGeometry.setIndex(tileIndex);
      const x0 = positions.getX(ty * verticesPerRow + tx),
        z0 = positions.getZ(ty * verticesPerRow + tx);
      const x1 = positions.getX((ty + TILE_SEGS) * verticesPerRow + tx + TILE_SEGS),
        z1 = positions.getZ((ty + TILE_SEGS) * verticesPerRow + tx + TILE_SEGS);
      tileGeometry.boundingBox = new THREE.Box3(
        new THREE.Vector3(Math.min(x0, x1), lowest, Math.min(z0, z1)),
        new THREE.Vector3(Math.max(x0, x1), highest, Math.max(z0, z1)),
      );
      tileGeometry.boundingSphere = tileGeometry.boundingBox.getBoundingSphere(new THREE.Sphere());
      const tile = new THREE.Mesh(tileGeometry, groundMaterial);
      tile.receiveShadow = true;
      ground.add(tile);
    }
  scene.add(ground);
}

/** Invisible wall ring so nobody walks off the map. */
function buildEdgeWalls() {
  for (let i = 0; i < 120; i++) {
    const angle = (i / 120) * Math.PI * 2;
    const dx = Math.cos(angle),
      dz = Math.sin(angle);
    const radius = edgeRadius(dx * 100, dz * 100) - 24;
    const rotation = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -angle);
    staticBox(
      dx * radius,
      heightAt(dx * radius, dz * radius) + 10,
      dz * radius,
      1,
      40,
      (radius * Math.PI) / 120 + 2,
      rotation,
    );
  }
}
