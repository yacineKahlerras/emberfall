/** Cobwebs for the barrow: the canvas web texture and the batch that gathers web triangles into one mesh. */
import * as THREE from 'three';

/** Canvas cobweb: strands radiating from the (0,0) corner, sagging spiral threads between them. */
export function webTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 1.3;
  const spokes = 9;
  const spokeAngle = (i: number) => (i / (spokes - 1)) * (Math.PI / 2);
  for (let i = 0; i < spokes; i++) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(spokeAngle(i)) * size * 1.2, Math.sin(spokeAngle(i)) * size * 1.2);
    ctx.stroke();
  }
  ctx.lineWidth = 0.9;
  for (let ringRadius = 18; ringRadius < size * 0.98; ringRadius += 11 + ringRadius * 0.06) {
    ctx.beginPath();
    for (let i = 0; i < spokes; i++) {
      const wobblyRadius = ringRadius * (1 + Math.sin(i * 3.1 + ringRadius) * 0.04);
      const pointX = Math.cos(spokeAngle(i)) * wobblyRadius,
        pointY = Math.sin(spokeAngle(i)) * wobblyRadius;
      if (i === 0) ctx.moveTo(pointX, pointY);
      else {
        const midAngle = spokeAngle(i - 0.5),
          sag = ringRadius * 0.9;
        ctx.quadraticCurveTo(Math.cos(midAngle) * sag, Math.sin(midAngle) * sag, pointX, pointY);
      }
    }
    ctx.stroke();
  }
  // a torn patch
  ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath();
  ctx.arc(size * 0.62, size * 0.45, size * 0.16, 0, Math.PI * 2);
  ctx.fill();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Collects cobweb triangles (apex corner p0, edges toward p1 and p2) into one mesh. */
export class Webs {
  private pos: number[] = [];
  private uv: number[] = [];
  add(p0: THREE.Vector3Like, p1: THREE.Vector3Like, p2: THREE.Vector3Like) {
    this.pos.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z);
    this.uv.push(0, 0, 1, 0, 0, 1);
  }
  /** A web filling the corner where two surfaces meet: from the apex, reaching lengthA along dirA and lengthB along dirB. */
  corner(apex: THREE.Vector3, dirA: THREE.Vector3, dirB: THREE.Vector3, lengthA: number, lengthB: number) {
    this.add(apex, apex.clone().addScaledVector(dirA, lengthA), apex.clone().addScaledVector(dirB, lengthB));
  }
  build() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    geometry.computeVertexNormals();
    const material = new THREE.MeshLambertMaterial({
      map: webTexture(),
      color: 0xd8d2c4,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.renderOrder = 2;
    return mesh;
  }
}
