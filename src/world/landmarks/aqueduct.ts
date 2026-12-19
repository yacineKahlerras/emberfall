/** Landmark: the Broken Aqueduct; climb the fallen span to the satchel on top. */
import * as THREE from 'three';
import { batch } from '../../core/batch';
import { staticBox } from '../../core/physics';
import { lowestGroundUnder, propBox } from '../frontier/props';
import { isFree, reserve } from '../nature';
import { placeCache, giveCoins } from './caches';
import { groundHeight, lump, pickRandom, random, randomRange, stoneBatch } from './kit';

// ---------------------------------------------------------------------------------------------
// L3: The Broken Aqueduct, striding over the north-west fields; climb the fallen span to its top
// ---------------------------------------------------------------------------------------------

export function buildAqueduct() {
  const lineStart = { x: -96, z: -62 },
    lineEnd = { x: -54, z: -92 };
  const lineLength = Math.hypot(lineEnd.x - lineStart.x, lineEnd.z - lineStart.z),
    dirX = (lineEnd.x - lineStart.x) / lineLength,
    dirZ = (lineEnd.z - lineStart.z) / lineLength;
  const yaw = Math.atan2(-dirZ, dirX); // lays box local X along the line
  const alongLine = (s: number, o = 0) => ({
    x: lineStart.x + dirX * s - dirZ * o,
    z: lineStart.z + dirZ * s + dirX * o,
  });
  const linePoints: { x: number; z: number }[] = [];
  for (let s = -2; s <= lineLength + 2; s += 6) linePoints.push(alongLine(s));
  for (const p of linePoints)
    if (import.meta.env.DEV && !isFree(p.x, p.z, 3))
      console.warn('[landmarks] aqueduct overlaps a reserved spot at', p.x.toFixed(1), p.z.toFixed(1));
  for (const p of linePoints) reserve(p.x, p.z, 5.5);
  const pierCount = 8,
    pierSpacing = lineLength / (pierCount - 1);
  let highestGround = -Infinity;
  for (let s = 0; s <= lineLength; s += 2) {
    const p = alongLine(s);
    highestGround = Math.max(highestGround, groundHeight(p.x, p.z));
  }
  const channelY = highestGround + 8.6; // channel floor
  const deckThickness = 1.4,
    deckWidth = 3.2,
    pierWidth = 2.0,
    archRadius = (pierSpacing - pierWidth) / 2; // deck thickness, width, pier width, arch radius
  const springY = channelY - deckThickness - archRadius - 0.5; // springing line of the arches
  const yawRotation = (roll = 0) => new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, roll, 'YXZ'));
  const stoneColors = [0x8d867b, 0x958e82, 0x857e73, 0x9a9386];
  const stoneBlock = (
    s: number,
    y: number,
    w: number,
    h: number,
    d: number,
    o = 0,
    solid = false,
    roll = 0,
    color = pickRandom(stoneColors),
  ) => {
    const p = alongLine(s, o);
    stoneBatch.add(new THREE.BoxGeometry(w, h, d), color, { x: p.x, y, z: p.z }, [0, yaw, roll]);
    if (solid) staticBox(p.x, y, p.z, w / 2, h / 2, d / 2, yawRotation(roll));
  };
  const pierPosition = (i: number) => i * pierSpacing;
  const intact = [true, true, false, false, true, true, true, true];
  for (let i = 0; i < pierCount; i++) {
    const s = pierPosition(i),
      p = alongLine(s);
    const base = lowestGroundUnder(p.x, p.z, 1.8) - 0.6;
    if (intact[i]) {
      stoneBlock(s, base + 0.6, pierWidth + 0.7, 1.2, deckWidth + 0.7, 0, true); // footing
      stoneBlock(s, (base + springY) / 2, pierWidth, springY - base, deckWidth, 0, true);
      stoneBlock(s, springY + 0.18, pierWidth + 0.3, 0.36, deckWidth + 0.3); // impost
    } else if (i === 2) {
      // snapped off at a third of its height, the top course left jagged
      const h = (springY - base) * 0.42;
      stoneBlock(s, base + 0.6, pierWidth + 0.7, 1.2, deckWidth + 0.7, 0, true);
      stoneBlock(s, base + h / 2, pierWidth, h, deckWidth, 0, true);
      for (let k = 0; k < 4; k++)
        stoneBlock(
          s + randomRange(-0.5, 0.5),
          base + h + randomRange(0.2, 0.9),
          randomRange(0.6, 1.1),
          randomRange(0.6, 1.4),
          randomRange(0.8, 1.4),
          randomRange(-1, 1),
          false,
          randomRange(-0.2, 0.2),
        );
    } else {
      stoneBlock(s, base + 0.6, pierWidth + 0.7, 1.2, deckWidth + 0.7, 0, true); // only the footing is left
    }
  }
  // arches and spandrels over each standing span
  const span = (i: number) => {
    const mid = (pierPosition(i) + pierPosition(i + 1)) / 2;
    const n = 9,
      rv = archRadius + 0.28;
    for (let k = 0; k < n; k++) {
      const ph = (Math.PI * (k + 0.5)) / n;
      const s = mid + Math.cos(ph) * rv,
        y = springY + Math.sin(ph) * rv;
      stoneBlock(s, y, ((Math.PI * rv) / n) * 1.04, 0.56, deckWidth - 0.1, 0, false, ph + Math.PI / 2);
      // fill from the arch's back up to the deck
      const yTop = springY + Math.sin(ph) * (archRadius + 0.56),
        yDeck = channelY - deckThickness;
      if (yDeck - yTop > 0.05)
        stoneBlock(s, (yTop + yDeck) / 2, (2 * archRadius) / n + 0.06, yDeck - yTop, deckWidth - 0.2);
    }
  };
  for (let i = 0; i < pierCount - 1; i++) if (intact[i] && intact[i + 1]) span(i);
  // the deck with its water channel and parapets
  const deck = (s0: number, s1: number) => {
    const m = (s0 + s1) / 2,
      len = s1 - s0;
    stoneBlock(m, channelY - deckThickness / 2, len, deckThickness, deckWidth, 0, true);
    stoneBlock(m, channelY - deckThickness + 0.12, len + 0.1, 0.24, deckWidth + 0.3); // string course
    stoneBlock(m, channelY + 0.02, len - 0.2, 0.04, deckWidth - 0.8, 0, false, 0, 0x5e7a44); // moss in the old channel
    for (const o of [-1, 1]) stoneBlock(m, channelY + 0.35, len, 0.7, 0.4, o * (deckWidth / 2 - 0.2), true);
    // ivy spilling over the side
    // ivy spilling over the parapet in leafy strands
    for (let k = 0; k < Math.floor(len / 3.5); k++) {
      const sc = s0 + randomRange(0.8, len - 0.8),
        side = random() < 0.5 ? -1 : 1;
      for (let j = 0; j < 4; j++) {
        const n = Math.floor(randomRange(3, 11) * (1 - Math.abs(j - 1.5) * 0.2));
        const sj = sc + (j - 1.5) * 0.3 + randomRange(-0.08, 0.08);
        for (let i = 0; i < n; i++) {
          const p = alongLine(sj + randomRange(-0.06, 0.06), side * (deckWidth / 2 + 0.08));
          const r = randomRange(0.13, 0.2) * (1 - (i / n) * 0.4);
          batch.add(
            lump(new THREE.IcosahedronGeometry(r, 0), 0.2, random() * 20),
            pickRandom([0x4f7a34, 0x5a8a3a, 0x466e2e, 0x3f6a2c]),
            { x: p.x, y: channelY + 0.6 - i * 0.28, z: p.z },
            [random() * 3, random() * 3, 0],
            { x: 1, y: 1, z: 0.6 },
          );
        }
      }
    }
  };
  const jagged = (s: number, dir: number) => {
    for (let k = 0; k < 5; k++)
      stoneBlock(
        s + dir * randomRange(0, 1.2),
        channelY - randomRange(0.2, 1.4),
        randomRange(0.6, 1.3),
        randomRange(0.5, 1.0),
        randomRange(0.8, deckWidth - 0.4),
        randomRange(-0.8, 0.8),
        false,
        randomRange(-0.3, 0.3),
      );
  };
  deck(pierPosition(0) - 1.6, pierPosition(1) + 2.6);
  jagged(pierPosition(1) + 2.6, 1);
  jagged(pierPosition(0) - 1.6, -1);
  deck(pierPosition(4) - 1.1, pierPosition(7) + 1.3);
  jagged(pierPosition(7) + 1.3, 1);
  // the collapsed span: one end still on pier 4, the other in the rubble, a ramp up onto the deck
  {
    const sTop = pierPosition(4) - 1.1;
    const pb = alongLine(sTop - 12.8),
      gb = groundHeight(pb.x, pb.z);
    const rise = channelY - 0.35 - gb,
      run = 12.8;
    const ang = Math.atan2(rise, run),
      len = Math.hypot(rise, run) + 0.6;
    const sm = sTop - run / 2,
      ym = (channelY - 0.35 + gb) / 2 - 0.25;
    stoneBlock(sm, ym, len, 0.8, deckWidth - 0.4, 0.35, true, ang, stoneColors[1]);
    // the old parapet stones still on it
    for (let k = 0; k < 5; k++) {
      const t = (k + 0.5) / 5,
        s = sTop - run * t;
      stoneBlock(
        s,
        ym + (0.5 - t) * rise + 0.55,
        1.4,
        0.4,
        0.35,
        0.35 + (deckWidth / 2 - 0.4),
        false,
        ang + randomRange(-0.1, 0.1),
      );
    }
  }
  // rubble in the gap: fallen voussoirs and blocks
  for (let k = 0; k < 22; k++) {
    const s = randomRange(pierPosition(1) + 2, pierPosition(4) - 1),
      o = randomRange(-5, 5);
    const p = alongLine(s, o),
      w = randomRange(0.5, 1.3),
      h = randomRange(0.4, 0.9);
    const yr = random() * 6.28;
    stoneBatch.add(
      new THREE.BoxGeometry(w, h, randomRange(0.5, 1.1)),
      pickRandom(stoneColors),
      { x: p.x, y: groundHeight(p.x, p.z) + h * 0.3, z: p.z },
      [randomRange(-0.4, 0.4), yr, randomRange(-0.4, 0.4)],
    );
    if (w > 1.0) propBox(p.x, groundHeight(p.x, p.z) + h * 0.3, p.z, w / 2, h / 2, 0.4, yr);
  }
  // on top, at the far end: a satchel someone climbed up to hide
  const satchel = alongLine(pierPosition(7) - 0.6, 0.4);
  batch.add(new THREE.BoxGeometry(0.5, 0.36, 0.3), 0x6a4a2e, { x: satchel.x, y: channelY + 0.18, z: satchel.z }, [
    0,
    yaw + 0.4,
    0,
  ]);
  batch.add(new THREE.BoxGeometry(0.52, 0.06, 0.32), 0x5a3c26, { x: satchel.x, y: channelY + 0.37, z: satchel.z }, [
    0.15,
    yaw + 0.4,
    0,
  ]);
  placeCache(satchel.x, channelY, satchel.z, 'Search the hidden satchel', giveCoins(80, 1), true);
}
