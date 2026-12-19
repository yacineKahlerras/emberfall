// RAW animate (to split)
import { scene } from '../../core/engine';
import { damp, range, rng } from '../../core/math';
import { FROST, VENOM, fx } from '../../game/fx';
import { Snore } from '../../game/schedule';
import { game } from '../../game/state';
import type { BeastMode } from '../beasts';
import { IDLE_POSE, SWINGS, samplePose, type Pose } from '../humanoid';
import { campUpperBodyPose } from './camp/pose';
import type { Enemy } from './enemy';
import { syncModelToBody } from './movement';
import * as THREE from 'three';

const _scratchPosition = new THREE.Vector3(),
  _scratchOffset = new THREE.Vector3(),
  _snorePosition = new THREE.Vector3();

export function animateEnemy(enemy: Enemy, dt: number) {
  syncModelToBody(enemy);
  if (enemy.elite && enemy.alive && rng() < 0.35) {
    const a = rng() * Math.PI * 2,
      r = enemy.radius * 1.1;
    fx.fire(
      enemy.position.clone().add(new THREE.Vector3(Math.cos(a) * r, range(0.1, enemy.height * 0.9), Math.sin(a) * r)),
      1,
      0.04,
      0.07,
    );
  }
  const a = enemy.currentAttack;
  if (enemy.humanoid) {
    let action: Pose | null = null;
    let w = 0;
    if (a && a.swing && (enemy.state === 'windup' || enemy.state === 'strike' || enemy.state === 'recover')) {
      const peak = a.swingPeak ?? 0.4;
      let u = 0;
      if (enemy.state === 'windup') u = Math.min(1, enemy.timeInState / a.windup) * peak;
      else if (enemy.state === 'strike') u = peak + Math.min(1, enemy.timeInState / a.strike) * (1 - peak) * 0.9;
      else u = 0.9 + Math.min(1, enemy.timeInState / a.recover) * 0.1;
      action = samplePose(SWINGS[a.swing], u, IDLE_POSE);
      w = 1;
    } else if (enemy.state === 'intro') {
      action = samplePose(SWINGS.roar, Math.min(1, enemy.timeInState / 2.4), IDLE_POSE);
      w = 1;
    } else if (enemy.state === 'rise') {
      action = samplePose(SWINGS.roar, 0.3 + enemy.riseProgress * 0.5, IDLE_POSE);
      w = 1 - enemy.riseProgress * 0.6;
    }
    const ranged = enemy.kind === 'archer';
    let nod = 0,
      talk = 0;
    if (enemy.state !== 'idle') {
      enemy.sitAmount = Math.max(0, enemy.sitAmount - dt * 4);
      if (enemy.campActivity) enemy.campActivity = null;
    }
    if (!action && enemy.sitAmount + (enemy.campActivity ? 1 : 0) > 0) {
      const c = campUpperBodyPose(enemy, dt);
      if (c) {
        action = c.pose;
        w = c.w;
        nod = c.nod;
        talk = c.talk;
      }
    }
    enemy.humanoid.update(dt, {
      sit: enemy.sitAmount,
      sitY: enemy.campSeat ? enemy.campSeat.y - enemy.position.y : 0.44,
      nod,
      talk,
      speak: talk * 0.7,
      speed: enemy.state === 'dead' ? 0 : Math.min(enemy.currentSpeed, 8),
      grounded: true,
      action,
      actionWeight: w,
      hurt: enemy.state === 'stagger' ? 0.8 + Math.sin(enemy.timeInState * 8) * 0.2 : enemy.hurtAmount,
      dead: enemy.state === 'dead' ? enemy.timeDead : undefined,
      combat: !ranged && !enemy.isBoss && enemy.state !== 'idle',
      block: enemy.kind === 'shieldSkel' && (enemy.state === 'chase' || enemy.state === 'alert') ? 1 : 0,
    });
    // a sleeper's "z z"
    if (enemy.campActivity === 'sleep' && enemy.sitAmount > 0.7 && enemy.state === 'idle') {
      enemy.snore ??= new Snore();
      enemy.snore.update(
        dt,
        enemy.humanoid.head.getWorldPosition(_snorePosition).add(_scratchOffset.set(0.15, 0.35, 0)),
      );
    } else enemy.snore?.update(dt, null);
    // spirits float above the ground and sway
    if (enemy.kind === 'wraith' || enemy.kind === 'lich') {
      const t = game.time * 1.6 + enemy.home.x;
      enemy.humanoid.root.position.y = (enemy.kind === 'wraith' ? 0.45 : 0.25) + Math.sin(t) * 0.12;
      if (enemy.alive && rng() < 0.3)
        fx.fire(
          enemy.position.clone().add(new THREE.Vector3(range(-0.3, 0.3), range(0.1, 0.6), range(-0.3, 0.3))),
          1,
          0.05,
          0.12,
          FROST,
        );
    }
    if (enemy.hitFlashTimer > 0) enemy.humanoid.flash(0xffffff, 2.5);
    else if (enemy.state !== 'windup' && enemy.state !== 'dormant') enemy.humanoid.flash(0, 0);
    if (enemy.kind === 'golem' && enemy.isEnraged) {
      if (rng() < 0.3)
        fx.fire(
          enemy.position.clone().add(new THREE.Vector3(range(-0.8, 0.8), range(1.5, 4), range(-0.8, 0.8))),
          1,
          0.1,
          0.2,
        );
    }
    if (enemy.kind === 'treant' && enemy.state !== 'dead' && rng() < 0.08)
      fx.fire(
        enemy.position.clone().add(new THREE.Vector3(range(-1.5, 1.5), range(3, 6), range(-1.5, 1.5))),
        1,
        0.2,
        0.12,
        VENOM,
      );
  }
  if (enemy.beast) {
    let mode: BeastMode = 'idle';
    let k = 0;
    if (enemy.state === 'windup' && a) {
      mode = a.id === 'web' || a.id === 'webs' || a.id === 'venom' ? 'spit' : a.id === 'brood' ? 'rear' : 'windup';
      k = Math.min(1, enemy.timeInState / a.windup);
    } else if (enemy.state === 'strike' && a) {
      mode = 'strike';
      k = Math.min(1, enemy.timeInState / a.strike);
    } else if (enemy.state === 'recover') {
      mode = 'recover';
      k = 1;
    } else if (enemy.state === 'hurt' || enemy.state === 'stagger') {
      mode = 'hurt';
      k = enemy.state === 'stagger' ? 1 : enemy.hurtAmount;
    } else if (enemy.state === 'dead') mode = 'dead';
    else if (enemy.state === 'alert' && enemy.kind === 'wolf') {
      mode = 'howl';
      k = Math.sin(Math.min(1, enemy.timeInState / 0.45) * Math.PI);
    } else if (enemy.state === 'intro') {
      mode = 'rear';
      k = Math.sin(Math.min(1, enemy.timeInState / 2.4) * Math.PI);
    }
    const flash =
      enemy.hitFlashTimer > 0
        ? 2
        : enemy.state === 'windup' && a
          ? Math.min(1, enemy.timeInState / a.windup) ** 2 * 0.8
          : 0;
    enemy.beast.update(dt, {
      speed: enemy.state === 'dead' ? 0 : enemy.currentSpeed,
      mode,
      k,
      deadT: enemy.timeDead,
      flash,
      flashColor: enemy.hitFlashTimer > 0 ? 0xffffff : 0xff2a10,
    });
  }
  if (enemy.slimeParts) {
    const s = enemy.slimeParts.mesh.scale;
    s.lerp(new THREE.Vector3(1, enemy.isGrounded ? 0.8 : 1.15, 1), damp(10, dt));
    if (enemy.state === 'windup') s.set(1.25, 0.6 + Math.sin(enemy.timeInState * 40) * 0.04, 1.25);
    if (enemy.state === 'dead') s.multiplyScalar(Math.max(0, 1 - dt * 6));
    enemy.slimeParts.mat.emissive.set(enemy.hitFlashTimer > 0 ? 0xffffff : enemy.slimeParts.color);
    enemy.slimeParts.core.rotation.y += dt * 2;
  }
  // dizzy stars while staggered
  if (enemy.state === 'stagger') {
    if (!enemy.dizzyStars) {
      enemy.dizzyStars = new THREE.Group();
      for (let i = 0; i < 3; i++) {
        const s = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.09, 0),
          new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 4, 1.2), toneMapped: false }),
        );
        s.position.set(Math.cos(i * 2.1) * 0.4, 0, Math.sin(i * 2.1) * 0.4);
        enemy.dizzyStars.add(s);
      }
      scene.add(enemy.dizzyStars);
    }
    enemy.dizzyStars.visible = true;
    enemy.dizzyStars.position.copy(enemy.position).setY(enemy.position.y + enemy.height + 0.25);
    enemy.dizzyStars.rotation.y += dt * 5;
  } else if (enemy.dizzyStars) enemy.dizzyStars.visible = false;
  // hit recoil spring: squash on impact, lean away from the blow, wobble back
  enemy.recoilVelocity += (-enemy.recoilSquash * 420 - enemy.recoilVelocity * 22) * Math.min(dt, 1 / 30);
  enemy.recoilSquash += enemy.recoilVelocity * Math.min(dt, 1 / 30);
  if (Math.abs(enemy.recoilSquash) > 1e-4 || Math.abs(enemy.recoilVelocity) > 1e-3) {
    const q = enemy.recoilSquash;
    if (enemy.state !== 'dead') {
      enemy.root.scale.set(1 + q * 0.5, 1 - q * 0.6, 1 + q * 0.5);
      enemy.root.rotation.x = enemy.recoilLeanZ * q * 2.2;
      enemy.root.rotation.z = -enemy.recoilLeanX * q * 2.2;
    }
  } else if (enemy.state !== 'dead' && enemy.root.scale.y !== 1) {
    enemy.root.scale.set(1, 1, 1);
    enemy.root.rotation.x = enemy.root.rotation.z = 0;
  }
}
