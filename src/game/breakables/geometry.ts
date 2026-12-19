// The prop models: a braced wooden crate, a hooped barrel and a clay pot, built from primitives with
// their colours baked in as vertex colours.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// ---------- prop meshes ----------
/** One coloured, posed piece of a model (non-indexed, ready to merge). */
function part(geometry: THREE.BufferGeometry, hex: number, x = 0, y = 0, z = 0, rotX = 0, rotY = 0, rotZ = 0) {
  const piece = geometry.index ? geometry.toNonIndexed() : geometry;
  piece.deleteAttribute('uv');
  piece.applyMatrix4(
    new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rotX, rotY, rotZ)),
      new THREE.Vector3(1, 1, 1),
    ),
  );
  const color = new THREE.Color(hex),
    colors = new Float32Array(piece.attributes.position.count * 3);
  for (let i = 0; i < colors.length; i += 3) {
    colors[i] = color.r;
    colors[i + 1] = color.g;
    colors[i + 2] = color.b;
  }
  piece.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return piece;
}
export function crateGeometry() {
  const SIZE = 0.8,
    half = SIZE / 2,
    FRAME = 0x6a4729,
    BOARDS = 0xa57a48;
  const parts = [part(new THREE.BoxGeometry(SIZE - 0.04, SIZE - 0.04, SIZE - 0.04), BOARDS, 0, half, 0)];
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      parts.push(part(new THREE.BoxGeometry(0.1, SIZE, 0.1), FRAME, sx * (half - 0.04), half, sz * (half - 0.04)));
  for (const y of [0.05, SIZE - 0.05])
    for (const side of [-1, 1]) {
      parts.push(part(new THREE.BoxGeometry(SIZE, 0.09, 0.07), FRAME, 0, y, side * (half - 0.025)));
      parts.push(part(new THREE.BoxGeometry(0.07, 0.09, SIZE), FRAME, side * (half - 0.025), y, 0));
    }
  // diagonal braces on each side
  const braceLength = Math.SQRT2 * (SIZE - 0.16);
  for (const side of [-1, 1]) {
    parts.push(
      part(
        new THREE.BoxGeometry(braceLength, 0.08, 0.04),
        FRAME,
        0,
        half,
        side * (half - 0.01),
        0,
        0,
        (Math.PI / 4) * side,
      ),
    );
    parts.push(
      part(
        new THREE.BoxGeometry(0.04, 0.08, braceLength),
        FRAME,
        side * (half - 0.01),
        half,
        0,
        (Math.PI / 4) * side,
        0,
        0,
      ),
    );
  }
  return mergeGeometries(parts)!;
}
/** A lathed piece from a [radius, height] profile. */
function lathe(profile: [number, number][], segments: number, hex: number, y = 0) {
  return part(
    new THREE.LatheGeometry(
      profile.map(([radius, height]) => new THREE.Vector2(radius, height)),
      segments,
    ),
    hex,
    0,
    y,
  );
}
export function barrelGeometry() {
  const WOOD = 0x87552b,
    HOOP = 0x34343a,
    LID = 0x6e4524;
  const profile: [number, number][] = [];
  for (let i = 0; i <= 6; i++) {
    const t = i / 6;
    profile.push([0.36 + Math.sin(t * Math.PI) * 0.07, t * 0.98]);
  }
  const parts = [lathe(profile, 12, WOOD)];
  for (const t of [0.12, 0.88]) {
    const radius = 0.36 + Math.sin(t * Math.PI) * 0.07 + 0.012;
    parts.push(part(new THREE.CylinderGeometry(radius, radius, 0.07, 12, 1, true), HOOP, 0, t * 0.98));
  }
  parts.push(part(new THREE.CylinderGeometry(0.35, 0.35, 0.02, 12), LID, 0, 0.95));
  return mergeGeometries(parts)!;
}
export function potGeometry() {
  const CLAY = 0xb0603a,
    RIM = 0x8a4428,
    BAND = 0xd9a46a;
  const body: [number, number][] = [
    [0.0, 0],
    [0.16, 0.0],
    [0.26, 0.1],
    [0.31, 0.26],
    [0.29, 0.42],
    [0.2, 0.56],
    [0.13, 0.62],
  ];
  const parts = [lathe(body, 12, CLAY)];
  parts.push(
    lathe(
      [
        [0.13, 0.61],
        [0.17, 0.66],
        [0.17, 0.7],
        [0.12, 0.7],
      ],
      12,
      RIM,
    ),
  );
  parts.push(part(new THREE.CylinderGeometry(0.312, 0.31, 0.05, 12, 1, true), BAND, 0, 0.3));
  return mergeGeometries(parts)!;
}
