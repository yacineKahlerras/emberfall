// Armour pieces on the knight's body: the padded collar and baldric, arm and hip plates, gilded trim and the Ember-forged Pauldrons.
import * as THREE from 'three';
import type { PartList } from '../forge';
import type { GearState, GearBoneName, GearMaterialKind } from './types';
import { STEEL_COLOR, GOLD_COLOR, BLACKENED_STEEL_COLOR, LEATHER_COLOR, CREAM_COLOR, EMBER_GLOW } from './constants';
import { curvedPlateGeometry, addStrap, chestSurfaceZ } from './plate';

/** Armour tier 1: a padded collar and a leather sword baldric with a gold buckle. */
export function addCollarAndBaldric(state: GearState, torsoParts: PartList<GearMaterialKind>) {
  if (state.armorTier >= 1) {
    // padded collar under the gorget, and a sword baldric from the right shoulder to the left hip, round the back
    torsoParts.add(
      'matte',
      new THREE.TorusGeometry(0.118, 0.03, 6, 20),
      CREAM_COLOR,
      [0, 0.555, 0],
      [Math.PI / 2, 0, 0],
      [1.12, 1, 1],
    );
    for (let i = 0; i < 10; i++) {
      const angle = (i / 10) * Math.PI * 2;
      torsoParts.add(
        'matte',
        new THREE.BoxGeometry(0.008, 0.045, 0.012),
        0xa89870,
        [Math.sin(angle) * 0.15, 0.555, Math.cos(angle) * 0.134],
        [0, angle, 0],
      );
    }
    const front: THREE.Vector3[] = [],
      back: THREE.Vector3[] = [];
    for (let i = 0; i <= 7; i++) {
      const progress = i / 7;
      const x = -0.15 + progress * 0.33,
        y = 0.56 - progress * 0.56;
      front.push(new THREE.Vector3(x, y, chestSurfaceZ(x, y, false)));
      back.push(new THREE.Vector3(x, y, chestSurfaceZ(x, y, true)));
    }
    addStrap(torsoParts, 'matte', front, 0.042, 0.012, LEATHER_COLOR);
    addStrap(torsoParts, 'matte', back, 0.042, 0.012, LEATHER_COLOR);
    // buckle and studs
    const buckle = front[3].clone().lerp(front[4], 0.5);
    torsoParts.add(
      'metal',
      new THREE.BoxGeometry(0.05, 0.04, 0.012),
      GOLD_COLOR,
      [buckle.x, buckle.y, buckle.z + 0.008],
      [0, 0, 0.6],
    );
    for (const i of [1, 2, 5, 6])
      torsoParts.add('metal', new THREE.SphereGeometry(0.009, 6, 4), GOLD_COLOR, [
        front[i].x,
        front[i].y,
        front[i].z + 0.006,
      ]);
  }
}

/** Armour tier 2: plate lames on the upper arms and tassets over the thighs (gold-edged when gilded). */
export function addArmAndHipPlates(
  state: GearState,
  partsOnBone: (b: GearBoneName) => PartList<GearMaterialKind>,
  hipParts: PartList<GearMaterialKind>,
  isGilded: boolean,
) {
  if (state.armorTier >= 2) {
    // rerebrace lames on the upper arms, and tassets hung from the hips over the thighs
    for (const arm of ['armR', 'armL'] as const) {
      const armParts = partsOnBone(arm);
      armParts.add('metal', curvedPlateGeometry(0.07, 0.077, 0.075, 0.008), STEEL_COLOR, [0, -0.1, 0]);
      armParts.add('metal', curvedPlateGeometry(0.066, 0.072, 0.07, 0.008), STEEL_COLOR, [0, -0.17, 0]);
      if (isGilded)
        armParts.add('metal', curvedPlateGeometry(0.0745, 0.0745, 0.012, 0.007), GOLD_COLOR, [0, -0.135, 0]);
    }
    for (const side of [-1, 1]) {
      const phiStart = side > 0 ? 0.32 : -1.32;
      hipParts.add(
        'metal',
        curvedPlateGeometry(0.27, 0.245, 0.1, 0.01, phiStart, 1.0, 8),
        STEEL_COLOR,
        [0, -0.07, 0.0],
        [0, 0, 0],
        [1.08, 1, 1.0],
      );
      hipParts.add(
        'metal',
        curvedPlateGeometry(0.29, 0.265, 0.1, 0.01, phiStart - 0.03, 1.06, 8),
        STEEL_COLOR,
        [0, -0.15, 0.0],
        [0, 0, 0],
        [1.08, 1, 1.0],
      );
      if (isGilded)
        hipParts.add(
          'metal',
          curvedPlateGeometry(0.296, 0.296, 0.014, 0.008, phiStart - 0.03, 1.06, 8),
          GOLD_COLOR,
          [0, -0.2, 0.0],
          [0, 0, 0],
          [1.08, 1, 1.0],
        );
    }
  }
}

/** Armour tier 3: a gold gorget ring, and gold shoulder rings when there are no pauldrons. */
export function addGildedTrim(state: GearState, torsoParts: PartList<GearMaterialKind>, isGilded: boolean) {
  if (isGilded) {
    torsoParts.add(
      'metal',
      new THREE.TorusGeometry(0.113, 0.011, 5, 22),
      GOLD_COLOR,
      [0, 0.6, 0],
      [Math.PI / 2, 0, 0],
      [1.1, 1, 1],
    );
    if (!state.pauldrons)
      for (const side of [-1, 1]) {
        const preTransform = new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(0, 0.034, 0);
        torsoParts.add(
          'metal',
          new THREE.TorusGeometry(0.125, 0.012, 5, 22),
          GOLD_COLOR,
          [side * 0.28, 0.555, 0],
          [0, 0, side * -0.5],
          [1.05, 0.85, 1.1],
          preTransform,
        );
      }
  }
}

/** The Ember-forged Pauldrons, when bought. */
export function addPauldrons(state: GearState, torsoParts: PartList<GearMaterialKind>) {
  if (state.pauldrons) {
    // Ember-forged Pauldrons: blackened lames over the shoulders, a gold-edged cop, seams still glowing from the forge
    for (const side of [-1, 1]) {
      const lames: [number, number, number, number, number][] = [
        [0.155, 0.45, 0.295, 0.575, -0.5],
        [0.142, 0.38, 0.33, 0.508, -0.74],
        [0.13, 0.32, 0.355, 0.448, -0.98],
      ];
      lames.forEach(([radius, cover, x, y, roll], i) => {
        const lameScale: [number, number, number] = [1.05, 0.85, 1.15];
        torsoParts.add(
          'metal',
          new THREE.SphereGeometry(radius, 16, 8, 0, Math.PI * 2, 0, Math.PI * cover),
          BLACKENED_STEEL_COLOR,
          [side * x, y, 0],
          [0, 0, side * roll],
          lameScale,
        );
        const rimRadius = radius * Math.sin(Math.PI * cover),
          rimHeight = radius * Math.cos(Math.PI * cover);
        // rims only round the outer side of the shoulder, so nothing shows through the arm
        const arc = 3.2;
        const preTransform = new THREE.Matrix4()
          .makeRotationY(side > 0 ? 0 : Math.PI)
          .multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2))
          .multiply(new THREE.Matrix4().makeRotationZ(-arc / 2));
        preTransform.setPosition(0, rimHeight, 0);
        if (i > 0) return;
        torsoParts.add(
          'metal',
          new THREE.TorusGeometry(rimRadius, 0.011, 5, 20, arc),
          GOLD_COLOR,
          [side * x, y, 0],
          [0, 0, side * roll],
          lameScale,
          preTransform,
        );
        // the ember seam: a glowing line just inside the gold edge, where the lames meet
        const seam = preTransform.clone().setPosition(0, rimHeight + 0.02, 0);
        torsoParts.add(
          'glow',
          new THREE.TorusGeometry(rimRadius * 0.985, 0.0055, 4, 16, arc),
          EMBER_GLOW,
          [side * x, y, 0],
          [0, 0, side * roll],
          lameScale,
          seam,
        );
      });
      // haute-piece: an upturned flange guarding the neck, and an ember stone set in the cop
      torsoParts.add(
        'metal',
        new THREE.BoxGeometry(0.014, 0.075, 0.2),
        BLACKENED_STEEL_COLOR,
        [side * 0.19, 0.655, 0],
        [0, 0, side * 0.3],
      );
      torsoParts.add(
        'metal',
        new THREE.BoxGeometry(0.018, 0.012, 0.205),
        GOLD_COLOR,
        [side * 0.178, 0.692, 0],
        [0, 0, side * 0.3],
      );
      const apex = new THREE.Vector3(0, 0.155 * 0.85 + 0.006, 0)
        .applyEuler(new THREE.Euler(0, 0, side * -0.5))
        .add(new THREE.Vector3(side * 0.295, 0.575, 0));
      torsoParts.add(
        'gem',
        new THREE.OctahedronGeometry(0.024, 0),
        0xffffff,
        apex.toArray() as [number, number, number],
        [0, 0, side * -0.5],
        [1, 0.7, 1],
      );
    }
  }
}
