// The Ember & Anvil tavern: hearth, bar, kegs, shelves of bottles, tables, a chandelier and its sign.
import * as THREE from 'three';
import { hdrColor } from '../../core/batch';
import { addFlame } from '../structures';
import { buildShell } from './shell';
import type { LocalFrame } from './frame';
import { hearth, roundTable, barrel } from './furniture';
import { TIMBER, TIMBER_DARK } from './palette';

const TAVERN_WIDTH = 10,
  TAVERN_DEPTH = 8;

/** The Ember & Anvil: hearth, bar, kegs, shelves of bottles, tables, a chandelier. */
export function buildTavern(x: number, z: number, rot: number, smoke: THREE.Vector3[]) {
  const w = TAVERN_WIDTH,
    d = TAVERN_DEPTH;
  const { frame, interior, chimneyTop } = buildShell('The Ember & Anvil', x, z, rot, w, d, 0xeadcc0, 0x8f3c2a);
  smoke.push(chimneyTop);
  const { worldPoint } = frame;
  const hw = w / 2,
    hd = d / 2;
  hearth(frame, -hw + 0.6, -hd * 0.1);

  buildBar(frame);

  roundTable(frame, -1.8, 1.6);
  roundTable(frame, 1.6, 1.9);
  roundTable(frame, -1.4, -1.9, false);

  buildTavernDecor(frame);
  buildChandelier(frame);
  buildHangingSign(frame);

  interior.spots = {
    barkeep: [
      ...worldPoint(2.6, 0, -2.5)
        .toArray()
        .filter((_, i) => i !== 1),
      rot,
    ] as [number, number, number],
    patron: [
      ...worldPoint(-1.8, 0, 2.6)
        .toArray()
        .filter((_, i) => i !== 1),
      rot + Math.PI,
    ] as [number, number, number],
    bard: [
      ...worldPoint(3.6, 0, 1.0)
        .toArray()
        .filter((_, i) => i !== 1),
      rot - Math.PI / 2,
    ] as [number, number, number],
    drunk: [
      ...worldPoint(-0.6, 0, -1.4)
        .toArray()
        .filter((_, i) => i !== 1),
      rot + 2.4,
    ] as [number, number, number],
  };
  return interior;
}

// bar counter across the back right, kegs and shelves behind it
function buildBar(frame: LocalFrame) {
  const { box, cyl, solid } = frame;
  const hw = TAVERN_WIDTH / 2,
    hd = TAVERN_DEPTH / 2;
  solid(3.6, 1.1, 0.6, 0x6a4428, 2.3, 0.55, -1.6);
  box(3.8, 0.08, 0.8, 0x9a6a42, 2.3, 1.14, -1.6);
  solid(0.6, 1.1, 1.4, 0x6a4428, 0.8, 0.55, -2.6);
  box(0.8, 0.08, 1.6, 0x9a6a42, 0.8, 1.14, -2.6);
  for (let i = 0; i < 4; i++) {
    cyl(0.06, 0.055, 0.15, 8, 0x9a7048, 1.2 + i * 0.8, 1.26, -1.55);
  }
  for (let i = 0; i < 3; i++) {
    barrel(frame, 1.7 + i * 0.9, 0.42, -3.45, true, 0.36);
    cyl(0.03, 0.03, 0.12, 5, 0xb08a3a, 1.7 + i * 0.9, 0.42, -3.0);
  }
  for (let shelf = 0; shelf < 2; shelf++) {
    box(3.4, 0.06, 0.32, TIMBER, 2.6, 1.6 + shelf * 0.6, -hd + 0.32);
    for (let i = 0; i < 9; i++) {
      const bottleColor = [0x2f6a3a, 0x7a2a2a, 0x3a4a7a, 0xb08a3a, 0x5a3a6a][(i + shelf * 2) % 5];
      cyl(0.055, 0.065, 0.24 + (i % 3) * 0.05, 7, bottleColor, 1.1 + i * 0.36, 1.78 + shelf * 0.6, -hd + 0.32);
    }
  }
  barrel(frame, hw - 0.55, 0.45, -hd + 0.6);
  barrel(frame, hw - 0.55, 0.45, -hd + 1.45);
  barrel(frame, hw - 0.6, 1.3, -hd + 1.0);
}

// rug, a mounted antler trophy over the hearth, a notice board
function buildTavernDecor(frame: LocalFrame) {
  const { box, add } = frame;
  const hw = TAVERN_WIDTH / 2,
    hd = TAVERN_DEPTH / 2;
  box(3.0, 0.02, 2.0, 0x8a2a2a, -0.2, 0.13, 0.4);
  box(2.6, 0.025, 1.6, 0xb8913a, -0.2, 0.13, 0.4);
  box(2.4, 0.03, 1.4, 0x7a2424, -0.2, 0.13, 0.4);
  box(0.1, 0.5, 0.4, TIMBER_DARK, -hw + 0.22, 2.75, -hd * 0.1);
  for (const s of [-1, 1])
    add(new THREE.ConeGeometry(0.05, 0.7, 5), 0xe8dcc0, -hw + 0.3, 3.0, -hd * 0.1 + s * 0.25, [s * 0.7, 0, 0]);
  box(1.1, 0.8, 0.05, 0x8a6a42, -2.6, 1.9, -hd + 0.2);
  for (let i = 0; i < 4; i++)
    box(0.3, 0.38, 0.02, 0xf3ead8, -2.95 + (i % 2) * 0.55 + (i > 1 ? 0.15 : 0), 1.75 + (i > 1 ? 0.25 : 0), -hd + 0.23);
}

// chandelier: a wagon wheel of candles hung from the beams
function buildChandelier(frame: LocalFrame) {
  const { cyl, add, worldPoint } = frame;
  add(new THREE.TorusGeometry(0.7, 0.05, 5, 20).rotateX(Math.PI / 2), TIMBER_DARK, 0, 2.55, 0.5);
  for (let i = 0; i < 4; i++)
    add(
      new THREE.CylinderGeometry(0.012, 0.012, 0.8, 4),
      0x2a2a2a,
      Math.cos(i * 1.57) * 0.35,
      2.95,
      0.5 + Math.sin(i * 1.57) * 0.35,
      [Math.sin(i * 1.57) * 0.4, 0, -Math.cos(i * 1.57) * 0.4],
    );
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    const candleX = Math.cos(angle) * 0.7,
      candleZ = 0.5 + Math.sin(angle) * 0.7;
    cyl(0.03, 0.03, 0.14, 6, 0xf3ead8, candleX, 2.66, candleZ);
    const candleTop = worldPoint(candleX, 2.72, candleZ);
    addFlame(candleTop.x, candleTop.y, candleTop.z, false, 0.24);
  }
}

// hanging sign outside the door
function buildHangingSign(frame: LocalFrame) {
  const { box, add } = frame;
  const hd = TAVERN_DEPTH / 2;
  box(0.1, 0.1, 1.2, TIMBER, 1.6, 2.95, hd + 0.6);
  box(0.9, 0.6, 0.06, 0x6a4428, 1.6, 2.5, hd + 1.0, false, Math.PI / 2);
  add(
    new THREE.CylinderGeometry(0.09, 0.08, 0.22, 8).rotateZ(Math.PI / 2),
    hdrColor(0xffb04a, 1.4),
    1.6,
    2.5,
    hd + 1.0,
    [0, Math.PI / 2, 0],
    true,
  );
}
