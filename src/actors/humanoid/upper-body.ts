// The upper-body pose the body eases toward: arms swinging with the stride or the guard held up, then layered
// on top the shield block, talking gestures, sitting, a wave hello and a badly hurt hunch.
import { lerp } from '../../core/math';
import { IDLE_POSE, ZERO_POSE, type Pose } from './pose';
import type { AnimFrame } from './types';
import type { Humanoid } from './humanoid';

export function buildUpperBodyTarget(humanoid: Humanoid, frame: AnimFrame, dt: number) {
  const state = frame.state;
  const style = humanoid.style;
  const strideSwing = frame.strideSwing,
    walkAmount = frame.walkAmount,
    runAmount = frame.runAmount;
  // --- Upper-body target pose ---
  const armSwing = lerp(0.42, 0.95, runAmount) * walkAmount * style.swing;
  const relaxed: Pose = {
    ...ZERO_POSE,
    sx: -strideSwing * armSwing + 0.05 - runAmount * 0.15,
    sz: -0.12 - runAmount * 0.06,
    el: -0.2 - runAmount * 1.2 - Math.max(0, strideSwing) * 0.35 * walkAmount,
    wr: 0.15,
    lx: strideSwing * armSwing + 0.05 - runAmount * 0.15,
    lz: 0.12 + runAmount * 0.06,
    lel: -0.2 - runAmount * 1.2 - Math.max(0, -strideSwing) * 0.35 * walkAmount,
    ty: strideSwing * (0.12 + runAmount * 0.08) * walkAmount,
    tp: 0.03 + runAmount * 0.17 + walkAmount * 0.04 + style.stoop + (state.sprint ?? 0) * 0.1,
    hy: -strideSwing * (0.16 + runAmount * 0.06) * walkAmount,
    crouch: runAmount * 0.04,
  };
  const weapon = humanoid.look.sword;
  frame.isArmed = weapon === 'iron' || weapon === 'rusty' || weapon === 'staff';
  frame.hasBlade = weapon === 'iron' || weapon === 'rusty';
  if (frame.hasBlade && !state.combat) {
    // at ease: the blade carried low, tip angled to the ground, the sword arm swinging less
    relaxed.sx = -strideSwing * armSwing * 0.45 + 0.02 - runAmount * 0.2;
    relaxed.el = -0.32 - runAmount * 1.1;
    relaxed.wr = 0.55 - runAmount * 0.2;
    relaxed.sz = -0.18;
  }
  let target: Pose = relaxed;
  if (state.combat && frame.isArmed) {
    // walking: keep the guard; running: the sword arm pumps with the stride, blade forward and up
    target = {
      ...IDLE_POSE,
      sx: lerp(IDLE_POSE.sx - strideSwing * armSwing * 0.3, relaxed.sx * 0.75 - 0.25, runAmount),
      sy: lerp(IDLE_POSE.sy, 0.1, runAmount),
      sz: lerp(IDLE_POSE.sz, -0.2, runAmount),
      el: lerp(IDLE_POSE.el, -1.3, runAmount),
      wr: lerp(IDLE_POSE.wr, 0.95, runAmount),
      lx: relaxed.lx,
      lz: relaxed.lz,
      lel: relaxed.lel,
      ty: lerp(IDLE_POSE.ty, relaxed.ty, walkAmount),
      hy: lerp(IDLE_POSE.hy, relaxed.hy, walkAmount),
      tp: IDLE_POSE.tp + runAmount * 0.17 + (state.sprint ?? 0) * 0.1,
      crouch: lerp(IDLE_POSE.crouch * (1 - walkAmount * 0.6), relaxed.crouch, runAmount),
      stance: IDLE_POSE.stance * (1 - walkAmount),
    };
  }
  // shield raised: forearm across the chest, shoulder turned in
  const blockAmount = state.block ?? 0;
  if (blockAmount > 0) {
    const amount = blockAmount;
    target = {
      ...target,
      lx: lerp(target.lx, 0.0, amount),
      ly: lerp(target.ly, -1.15, amount),
      lz: lerp(target.lz, 1.4, amount),
      lel: lerp(target.lel, -1.6, amount),
      ty: lerp(target.ty, 0.3, amount),
      tp: lerp(target.tp, 0.12, amount),
      crouch: lerp(target.crouch, 0.13, amount),
      stance: lerp(target.stance, 1, amount * (1 - walkAmount)),
      sx: lerp(target.sx, -0.6, amount),
      sz: lerp(target.sz, -0.35, amount),
      el: lerp(target.el, -1.3, amount),
      wr: lerp(target.wr, 0.9, amount),
    };
  }
  let nod = state.nod ?? 0;
  if (state.talk) {
    const time = humanoid.time;
    // expressive conversation: both hands gesture, head nods
    target = {
      ...target,
      lx: -0.7 + Math.sin(time * 2.6) * 0.3,
      ly: -0.3,
      lz: 0.3,
      lel: -1.1 + Math.sin(time * 3.1) * 0.25,
      tp: target.tp + Math.sin(time * 1.3) * 0.04,
      ty: Math.sin(time * 0.9) * 0.1,
    };
    if (!humanoid.sword)
      target = {
        ...target,
        sx: -0.45 + Math.sin(time * 2.1 + 1.3) * 0.3,
        sy: 0.25,
        sz: -0.3,
        el: -1.2 + Math.sin(time * 2.7) * 0.2,
      };
    nod += Math.sin(time * 4.2) * 0.06;
  }
  // sitting: hands resting on the thighs (talkers keep gesturing)
  const sitAmount = frame.sitAmount;
  if (sitAmount > 0) {
    const handsOnThighs = sitAmount * (state.talk ? 0.35 : 1);
    target = {
      ...target,
      sx: lerp(target.sx, -0.85, handsOnThighs),
      sy: lerp(target.sy, 0.2, handsOnThighs),
      sz: lerp(target.sz, -0.05, handsOnThighs),
      el: lerp(target.el, -0.75, handsOnThighs),
      lx: lerp(target.lx, -0.85, sitAmount),
      ly: lerp(target.ly, -0.2, sitAmount),
      lz: lerp(target.lz, 0.05, sitAmount),
      lel: lerp(target.lel, -0.75, sitAmount),
      tp: lerp(target.tp, 0.06 + style.stoop, sitAmount),
      hy: target.hy * (1 - sitAmount),
      crouch: target.crouch * (1 - sitAmount),
      stance: target.stance * (1 - sitAmount),
    };
  }
  // a wave hello: the free hand up, the forearm swaying
  const waveAmount = state.wave ?? 0;
  if (waveAmount > 0) {
    humanoid.waveTime += dt;
    const sway = Math.sin(humanoid.waveTime * 11);
    if (humanoid.sword)
      target = {
        ...target,
        lx: lerp(target.lx, -2.65, waveAmount),
        ly: lerp(target.ly, -0.1, waveAmount),
        lz: lerp(target.lz, 0.35 - sway * 0.22, waveAmount),
        lel: lerp(target.lel, -0.55 + sway * 0.3, waveAmount),
        tr: target.tr + 0.05 * waveAmount,
      };
    else
      target = {
        ...target,
        sx: lerp(target.sx, -2.65, waveAmount),
        sy: lerp(target.sy, 0.1, waveAmount),
        sz: lerp(target.sz, -0.35 + sway * 0.22, waveAmount),
        el: lerp(target.el, -0.55 + sway * 0.3, waveAmount),
        wr: lerp(target.wr, 0, waveAmount),
        tr: target.tr - 0.05 * waveAmount,
      };
  } else humanoid.waveTime = 0;
  // badly hurt: the free hand clutches the ribs, shoulders hunched
  const limp = frame.limp;
  if (limp > 0) {
    const clutch = limp * (1 - frame.actionWeight) * (1 - blockAmount) * (1 - waveAmount);
    target = {
      ...target,
      lx: lerp(target.lx, -0.5, clutch),
      ly: lerp(target.ly, -0.55, clutch),
      lz: lerp(target.lz, -0.12, clutch),
      lel: lerp(target.lel, -1.8, clutch),
      tp: target.tp + 0.13 * limp,
      tr: target.tr + 0.06 * limp,
      crouch: target.crouch + 0.02 * limp,
    };
    nod += 0.1 * limp * (1 - walkAmount * 0.5);
  }
  frame.blockAmount = blockAmount;
  frame.waveAmount = waveAmount;
  frame.nod = nod;
  frame.target = target;
}
