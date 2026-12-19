// Batcher: collects many small static pieces (boxes, cylinders, roofs) and merges them into a few meshes per map cell.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { scene } from '../engine';
import { staticBox, staticCylinder } from '../physics';

/**
 * Collects static geometry with a color per piece and merges it into a few
 * meshes. Thousands of boxes (walls, merlons, houses) become ~2 draw calls.
 */
export class Batcher {
  /**
   * @param cellSize pieces are merged per square cell of this size (metres), so the camera and the shadow
   *   map can cull the parts of the world that are out of view instead of drawing everything always.
   */
  constructor(
    private makeMaterial?: () => THREE.Material,
    private cellSize = 64,
  ) {}
  private solidPieces: THREE.BufferGeometry[] = [];
  private glowPieces: THREE.BufferGeometry[] = [];
  private matrix = new THREE.Matrix4();
  private quaternion = new THREE.Quaternion();
  private euler = new THREE.Euler();
  private pieceColor = new THREE.Color();

  add(
    geo: THREE.BufferGeometry,
    color: THREE.ColorRepresentation,
    pos: THREE.Vector3Like,
    rot?: [number, number, number],
    scale?: THREE.Vector3Like,
    glow = false,
  ) {
    let geometry = geo.index ? geo.toNonIndexed() : geo.clone();
    geometry.deleteAttribute('uv');
    this.euler.set(rot?.[0] ?? 0, rot?.[1] ?? 0, rot?.[2] ?? 0, 'YXZ');
    this.quaternion.setFromEuler(this.euler);
    this.matrix.compose(pos as THREE.Vector3, this.quaternion, (scale as THREE.Vector3) ?? new THREE.Vector3(1, 1, 1));
    geometry.applyMatrix4(this.matrix);
    this.pieceColor.set(color);
    const vertexCount = geometry.attributes.position.count;
    const colors = new Float32Array(vertexCount * 3);
    for (let i = 0; i < vertexCount; i++) colors.set([this.pieceColor.r, this.pieceColor.g, this.pieceColor.b], i * 3);
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    (glow ? this.glowPieces : this.solidPieces).push(geometry);
    return geometry;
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
    const rotation = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
    staticBox(x, y, z, w / 2, h / 2, d / 2, rotation);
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
    const prism = new THREE.CylinderGeometry(1, 1, 1, 3);
    prism.rotateZ(Math.PI / 2).rotateX(-Math.PI / 2);
    // base of the triangle sits at y = -0.5 before scaling
    const scaleY = height / 1.5;
    return this.add(prism, color, { x, y: y + 0.5 * scaleY, z }, [0, rotY, 0], { x: len, y: scaleY, z: width / 1.732 });
  }

  build() {
    const solidMaterial =
      this.makeMaterial?.() ??
      new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85, metalness: 0.02 });
    // Glow pieces (windows, flames, crystals) are bright enough to trigger bloom.
    const glowMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
    for (const geo of this.mergeByCell(this.solidPieces)) {
      const mesh = new THREE.Mesh(geo, solidMaterial);
      mesh.castShadow = mesh.receiveShadow = true;
      scene.add(mesh);
    }
    for (const geo of this.mergeByCell(this.glowPieces)) scene.add(new THREE.Mesh(geo, glowMaterial));
    this.solidPieces = [];
    this.glowPieces = [];
  }

  /** Merge pieces per grid cell (by each piece's centre). */
  private mergeByCell(list: THREE.BufferGeometry[]) {
    const groups = new Map<string, THREE.BufferGeometry[]>();
    const center = new THREE.Vector3();
    for (const piece of list) {
      piece.computeBoundingBox();
      piece.boundingBox!.getCenter(center);
      const key = `${Math.floor(center.x / this.cellSize)},${Math.floor(center.z / this.cellSize)}`;
      let cellPieces = groups.get(key);
      if (!cellPieces) groups.set(key, (cellPieces = []));
      cellPieces.push(piece);
    }
    const merged: THREE.BufferGeometry[] = [];
    for (const cellPieces of groups.values()) {
      const mergedGeometry = mergeGeometries(cellPieces);
      if (!mergedGeometry) continue;
      mergedGeometry.computeBoundingSphere();
      merged.push(mergedGeometry);
    }
    return merged;
  }
}
