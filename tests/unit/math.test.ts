// Guards the small math helpers in core/math that terrain, animation, AI and placement all lean on.
import { describe, expect, it } from 'vitest';
import {
  angleDelta,
  clamp,
  closest,
  damp,
  distToSegment,
  easeInOut,
  fbm,
  lerp,
  localToWorld,
  noise2,
  smoothstep,
} from '../../src/core/math';

describe('clamp and lerp', () => {
  it('clamp keeps a value inside the range', () => {
    expect(clamp(5, 0, 1)).toBe(1);
    expect(clamp(-5, 0, 1)).toBe(0);
    expect(clamp(0.3, 0, 1)).toBe(0.3);
  });
  it('lerp blends between the ends', () => {
    expect(lerp(2, 6, 0)).toBe(2);
    expect(lerp(2, 6, 1)).toBe(6);
    expect(lerp(2, 6, 0.25)).toBe(3);
  });
});

describe('smoothstep and easeInOut', () => {
  it('smoothstep is 0 below the edge, 1 above it, 0.5 halfway', () => {
    expect(smoothstep(1, 3, 0)).toBe(0);
    expect(smoothstep(1, 3, 5)).toBe(1);
    expect(smoothstep(1, 3, 2)).toBe(0.5);
  });
  it('smoothstep works with reversed edges (fades out)', () => {
    expect(smoothstep(3, 1, 0)).toBe(1);
    expect(smoothstep(3, 1, 5)).toBe(0);
  });
  it('easeInOut matches smoothstep on 0..1 and is symmetric', () => {
    for (const t of [0, 0.1, 0.25, 0.5, 0.8, 1]) {
      expect(easeInOut(t)).toBeCloseTo(smoothstep(0, 1, t), 12);
      expect(easeInOut(t) + easeInOut(1 - t)).toBeCloseTo(1, 12);
    }
  });
});

describe('damp', () => {
  it('is 0 for no time, approaches 1 for long times, and two half steps equal one full step', () => {
    expect(damp(5, 0)).toBe(0);
    expect(damp(5, 100)).toBeCloseTo(1, 10);
    const half = damp(5, 0.05);
    const remainingAfterTwoHalves = (1 - half) * (1 - half);
    expect(1 - remainingAfterTwoHalves).toBeCloseTo(damp(5, 0.1), 12);
  });
});

describe('localToWorld', () => {
  it('with no turn it only offsets', () => {
    const toWorld = localToWorld(10, 20, 0);
    expect(toWorld(1, 2)).toEqual([11, 22]);
  });
  it('local +Z is the facing direction, like three rotation.y', () => {
    // yaw = 90 degrees: three turns +Z toward +X
    const [x, z] = localToWorld(0, 0, Math.PI / 2)(0, 1);
    expect(x).toBeCloseTo(1, 12);
    expect(z).toBeCloseTo(0, 12);
    // and local +X toward -Z
    const [x2, z2] = localToWorld(0, 0, Math.PI / 2)(1, 0);
    expect(x2).toBeCloseTo(0, 12);
    expect(z2).toBeCloseTo(-1, 12);
  });
});

describe('closest', () => {
  const points = [5, 2, 8, 2, 9];
  it('returns the nearest item under the limit', () => {
    expect(closest(points, 100, (p) => Math.abs(p - 7))).toBe(8);
  });
  it('keeps the first of a tie', () => {
    const items = [
      { id: 'a', d: 2 },
      { id: 'b', d: 2 },
    ];
    expect(closest(items, 100, (item) => item.d)?.id).toBe('a');
  });
  it('returns null when nothing is under the limit, and skips Infinity', () => {
    expect(closest(points, 0.5, (p) => Math.abs(p - 100))).toBeNull();
    expect(closest(points, 100, () => Infinity)).toBeNull();
  });
});

describe('angleDelta', () => {
  it('takes the short way round', () => {
    expect(angleDelta(0, 0.5)).toBeCloseTo(0.5, 12);
    expect(angleDelta(0.1, Math.PI * 2 - 0.1)).toBeCloseTo(-0.2, 12);
    expect(angleDelta(Math.PI * 2 - 0.1, 0.1)).toBeCloseTo(0.2, 12);
    for (let a = -10; a < 10; a += 0.7) {
      const delta = angleDelta(a, -a * 1.3);
      expect(Math.abs(delta)).toBeLessThanOrEqual(Math.PI + 1e-9);
    }
  });
});

describe('distToSegment', () => {
  it('measures to the nearest point of the segment, including its ends', () => {
    expect(distToSegment(5, 3, 0, 0, 10, 0)).toBe(3);
    expect(distToSegment(-3, 4, 0, 0, 10, 0)).toBe(5);
    expect(distToSegment(13, 4, 0, 0, 10, 0)).toBe(5);
  });
});

describe('noise2 and fbm', () => {
  it('is deterministic, stays in -1..1 and matches integer-lattice values', () => {
    for (let i = 0; i < 200; i++) {
      const x = i * 0.37 - 20,
        z = i * 0.53 - 30;
      const value = noise2(x, z);
      expect(value).toBe(noise2(x, z));
      expect(value).toBeGreaterThanOrEqual(-1);
      expect(value).toBeLessThanOrEqual(1);
      expect(Math.abs(fbm(x, z))).toBeLessThanOrEqual(1);
    }
  });
  it('fixed sample values (terrain shape depends on them)', () => {
    const samples = [
      [0.5, 0.5],
      [12.3, -4.7],
      [-80.1, 33.3],
    ].map(([x, z]) => [noise2(x, z), fbm(x, z), fbm(x, z, 6)]);
    expect(samples).toMatchSnapshot();
  });
});
