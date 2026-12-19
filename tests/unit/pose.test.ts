// Guards keyframed animation data: every swing, fidget, swim key and the photo-mode victory pose must use real
// pose channel names (a silent rename once left NaN or missing channels) and sample to finite numbers.
import { describe, expect, it, vi } from 'vitest';
import { EASINGS, IDLE_POSE, POSE_KEYS, ZERO_POSE, samplePose, type Pose } from '../../src/actors/humanoid/pose';
import { SWINGS } from '../../src/actors/humanoid/swings';
import { FIDGETS } from '../../src/actors/humanoid/fidget-poses';
import { SWIM_ARM_KEYS, SWIM_LEG_KEYS } from '../../src/actors/humanoid/swim-keys';
import { animStateForPose } from '../../src/game/photo/poses';

// photo/poses imports the humanoid front door, which pulls in three.js meshes; hand it just the pure pose data
vi.mock('../../src/actors/humanoid', async () => ({
  ...(await import('../../src/actors/humanoid/pose')),
  ...(await import('../../src/actors/humanoid/swings')),
}));

const poseChannels = new Set<string>(POSE_KEYS);
const SAMPLE_TIMES = Array.from({ length: 41 }, (_, i) => i / 40);

function expectFullFinitePose(pose: Pose) {
  expect(Object.keys(pose).sort()).toEqual([...POSE_KEYS].sort());
  for (const channel of POSE_KEYS) expect(Number.isFinite(pose[channel]), channel).toBe(true);
}

describe('samplePose', () => {
  const keys = [
    { time: 0, pose: { torsoYaw: 0 } },
    { time: 0.5, pose: { torsoYaw: 1 }, ease: 'lin' as const },
    { time: 1, pose: { torsoYaw: 0 } },
  ];
  it('holds the first key before it and the last key after it', () => {
    expect(samplePose(keys, -1, ZERO_POSE).torsoYaw).toBe(0);
    expect(samplePose(keys, 2, ZERO_POSE).torsoYaw).toBe(0);
  });
  it('interpolates with the easing of the key it moves into', () => {
    expect(samplePose(keys, 0.25, ZERO_POSE).torsoYaw).toBeCloseTo(0.5, 12);
    expect(samplePose(keys, 0.75, ZERO_POSE).torsoYaw).toBeCloseTo(EASINGS.io(0.5), 12);
  });
  it('fills channels a key leaves out from the base pose', () => {
    const pose = samplePose(keys, 0.3, IDLE_POSE);
    expect(pose.rightElbow).toBe(IDLE_POSE.rightElbow);
    expectFullFinitePose(pose);
  });
  it('easings run from 0 to 1', () => {
    for (const ease of Object.values(EASINGS)) {
      expect(ease(0)).toBeCloseTo(0, 12);
      expect(ease(1)).toBeCloseTo(1, 12);
    }
  });
});

describe('SWINGS', () => {
  for (const [name, keys] of Object.entries(SWINGS)) {
    it(`${name}: known channels, ordered times in 0..1, finite samples`, () => {
      expect(keys.length).toBeGreaterThanOrEqual(1); // one key = a held pose (charge)
      for (let i = 0; i < keys.length; i++) {
        const key = keys[i];
        expect(key.time).toBeGreaterThanOrEqual(0);
        expect(key.time).toBeLessThanOrEqual(1);
        if (i > 0) expect(key.time).toBeGreaterThan(keys[i - 1].time);
        if (key.ease) expect(EASINGS).toHaveProperty(key.ease);
        for (const channel of Object.keys(key.pose)) expect(poseChannels, `${name}.${channel}`).toContain(channel);
        for (const value of Object.values(key.pose)) expect(Number.isFinite(value)).toBe(true);
      }
      for (const t of SAMPLE_TIMES) expectFullFinitePose(samplePose(keys, t, IDLE_POSE));
    });
  }
});

describe('FIDGETS', () => {
  for (const [name, keys] of Object.entries(FIDGETS)) {
    it(`${name}: known channels and finite head offsets`, () => {
      for (const key of keys) {
        for (const channel of Object.keys(key.pose)) expect(poseChannels, `${name}.${channel}`).toContain(channel);
        for (const value of [key.headYaw, key.headPitch, key.headRoll]) {
          if (value !== undefined) expect(Number.isFinite(value)).toBe(true);
        }
      }
    });
  }
});

describe('swim keys', () => {
  // swim.ts reads exactly these names back out of the sampled keys
  it('arm keys use shoulderX, shoulderZ, elbow', () => {
    for (const key of SWIM_ARM_KEYS) {
      expect(Object.keys(key).sort()).toEqual(['elbow', 'shoulderX', 'shoulderZ', 'time']);
      for (const value of Object.values(key)) expect(Number.isFinite(value)).toBe(true);
    }
  });
  it('leg keys use x, z, k, f', () => {
    for (const key of SWIM_LEG_KEYS) {
      expect(Object.keys(key).sort()).toEqual(['f', 'k', 'time', 'x', 'z']);
      for (const value of Object.values(key)) expect(Number.isFinite(value)).toBe(true);
    }
  });
  it('one stroke starts at 0, ends at 1 and loops seamlessly', () => {
    for (const keys of [SWIM_ARM_KEYS, SWIM_LEG_KEYS]) {
      expect(keys[0].time).toBe(0);
      expect(keys[keys.length - 1].time).toBe(1);
      expect({ ...keys[0], time: 1 }).toEqual(keys[keys.length - 1]);
    }
  });
});

describe('photo-mode victory pose', () => {
  it('is a full pose with only real channels and finite values', () => {
    const state = animStateForPose('victory');
    expect(state.actionWeight).toBe(1);
    expectFullFinitePose(state.action!);
  });
  it('raises the sword (snapshot of the sampled pose)', () => {
    expect(animStateForPose('victory').action).toMatchSnapshot();
  });
});
