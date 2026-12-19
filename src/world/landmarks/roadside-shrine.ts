/** Wayside vignette: a little candlelit shrine on the east road. */
import * as THREE from 'three';
import { localToWorld } from '../../core/math';
import { batch } from '../../core/batch';
import { lowestGroundUnder, propBox } from '../frontier/props';
import { GRASS_CLEAR } from '../layout';
import { addCandleFlames } from './fires';
import { claimSpot, pointOffRoad, vec3 } from './kit';
import { scatterFlowers } from './props';

/** On the east road: a little wayside shrine, candles lit by someone who still passes this way. */
export function buildRoadsideShrine() {
  const { x, z, roadYaw } = pointOffRoad(3, 0.55, 5.5);
  claimSpot(x, z, 2.6, 'roadside shrine');
  const rot = roadYaw + Math.PI / 2; // faces the road
  const toWorld = localToWorld(x, z, rot);
  const y = lowestGroundUnder(x, z, 0.9);
  batch.add(new THREE.BoxGeometry(1.5, 0.35, 1.1), 0x8d867b, { x, y: y + 0.12, z }, [0, rot, 0]);
  batch.add(new THREE.BoxGeometry(1.1, 0.25, 0.8), 0x9a9386, { x, y: y + 0.42, z }, [0, rot, 0]);
  const [nx, nz] = toWorld(0, -0.1);
  batch.add(new THREE.BoxGeometry(0.85, 1.25, 0.55), 0x958e82, { x: nx, y: y + 1.15, z: nz }, [0, rot, 0]);
  batch.roof(1.05, 0.8, 0.45, 0x7a5a48, nx, y + 1.78, nz, rot + Math.PI / 2);
  for (const s of [-1, 1]) {
    const [mx, mz] = toWorld(s * 0.36, 0.2);
    batch.add(new THREE.BoxGeometry(0.14, 1.1, 0.14), 0x8d867b, { x: mx, y: y + 1.15, z: mz }, [0, rot, 0]);
  }
  // the niche: a dark recess with a small carved figure
  const [rx, rz] = toWorld(0, 0.19);
  batch.add(new THREE.BoxGeometry(0.5, 0.7, 0.04), 0x2a2420, { x: rx, y: y + 1.2, z: rz }, [0, rot, 0]);
  const [figureX, figureZ] = toWorld(0, 0.12);
  batch.add(new THREE.CylinderGeometry(0.09, 0.14, 0.42, 7), 0xd8d0c0, { x: figureX, y: y + 1.07, z: figureZ });
  batch.add(new THREE.IcosahedronGeometry(0.08, 1), 0xd8d0c0, { x: figureX, y: y + 1.35, z: figureZ });
  // a wreath hung on the front
  const [wx, wz] = toWorld(0, 0.3);
  batch.add(new THREE.TorusGeometry(0.17, 0.04, 4, 12), 0x4f7a34, { x: wx, y: y + 0.72, z: wz }, [0, rot, 0]);
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    const [px, pz] = localToWorld(wx, wz, rot)(Math.cos(a) * 0.17, 0.03);
    batch.add(new THREE.IcosahedronGeometry(0.035, 0), k % 2 ? 0xf2e7a0 : 0xe85a6a, {
      x: px,
      y: y + 0.72 + Math.sin(a) * 0.17,
      z: pz,
    });
  }
  // candles on the steps and the ground, a bowl of offerings
  const flames: THREE.Vector3[] = [];
  const candle = (lx: number, lz: number, ly: number, h: number) => {
    const [cx, cz] = toWorld(lx, lz);
    batch.add(new THREE.CylinderGeometry(0.035, 0.04, h, 6), 0xf0e6d0, { x: cx, y: ly + h / 2, z: cz });
    flames.push(vec3(cx, ly + h + 0.01, cz));
  };
  candle(-0.38, 0.28, y + 0.55, 0.16);
  candle(-0.25, 0.32, y + 0.55, 0.1);
  candle(0.36, 0.3, y + 0.55, 0.13);
  candle(-0.6, 0.65, y + 0.3, 0.12);
  candle(0.62, 0.6, y + 0.3, 0.18);
  candle(0.7, 0.42, y + 0.3, 0.09);
  addCandleFlames(flames);
  const [ox, oz] = toWorld(0.05, 0.3);
  batch.add(new THREE.SphereGeometry(0.13, 8, 4, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), 0x8a6a48, {
    x: ox,
    y: y + 0.67,
    z: oz,
  });
  batch.add(new THREE.IcosahedronGeometry(0.06, 0), 0xc8342a, { x: ox - 0.03, y: y + 0.63, z: oz });
  batch.add(new THREE.CylinderGeometry(0.03, 0.03, 0.01, 8), 0xd4af37, { x: ox + 0.05, y: y + 0.62, z: oz + 0.03 });
  const [flowersX, flowersZ] = toWorld(0, 0.9);
  scatterFlowers(flowersX, flowersZ, 14, 0.7);
  propBox(x, y + 0.6, z, 0.75, 0.6, 0.55, rot);
  GRASS_CLEAR.push({ x, z, r: 1.6 });
}
