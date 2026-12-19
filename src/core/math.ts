// Seeded randomness and value noise, so the world looks the same every load.

export function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let mixed = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

export const rng = mulberry32(1337);
export const range = (a: number, b: number) => a + rng() * (b - a);
export const pick = <T>(arr: T[]) => arr[Math.floor(rng() * arr.length)];
export const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smoothstep = (a: number, b: number, x: number) => {
  const progress = clamp((x - a) / (b - a), 0, 1);
  return progress * progress * (3 - 2 * progress);
};
/** Smoothstep's ease in and out, for t already in 0..1 (no clamp). */
export const easeInOut = (t: number) => t * t * (3 - 2 * t);
/** Frame-rate independent smoothing factor. */
export const damp = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

/**
 * A local frame at (x, z) turned by `yaw` about +Y, like three's rotation.y: local +Z is the facing direction.
 * Returns a function from local (lx, lz) to world [x, z].
 */
export function localToWorld(x: number, z: number, yaw: number) {
  const cosYaw = Math.cos(yaw),
    sinYaw = Math.sin(yaw);
  return (lx: number, lz: number): [number, number] => [x + lx * cosYaw + lz * sinYaw, z - lx * sinYaw + lz * cosYaw];
}

/**
 * The item with the smallest distanceOf, if it is under maxDistance (ties keep the first). distanceOf returns
 * Infinity to skip an item.
 */
export function closest<T>(items: Iterable<T>, maxDistance: number, distanceOf: (item: T) => number): T | null {
  let best: T | null = null;
  for (const item of items) {
    const distance = distanceOf(item);
    if (distance < maxDistance) {
      maxDistance = distance;
      best = item;
    }
  }
  return best;
}

/** Shortest signed angle from a to b. */
export function angleDelta(a: number, b: number) {
  let delta = (b - a) % (Math.PI * 2);
  if (delta > Math.PI) delta -= Math.PI * 2;
  if (delta < -Math.PI) delta += Math.PI * 2;
  return delta;
}

function hashCell(ix: number, iz: number) {
  let h = Math.imul(ix, 374761393) + Math.imul(iz, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

export function noise2(x: number, z: number) {
  const ix = Math.floor(x),
    iz = Math.floor(z);
  const fx = x - ix,
    fz = z - iz;
  const u = fx * fx * (3 - 2 * fx),
    v = fz * fz * (3 - 2 * fz);
  const corner00 = hashCell(ix, iz),
    corner10 = hashCell(ix + 1, iz),
    corner01 = hashCell(ix, iz + 1),
    corner11 = hashCell(ix + 1, iz + 1);
  return (
    (corner00 +
      (corner10 - corner00) * u +
      (corner01 - corner00) * v +
      (corner00 - corner10 - corner01 + corner11) * u * v) *
      2 -
    1
  );
}

export function fbm(x: number, z: number, octaves = 4) {
  let sum = 0,
    amplitude = 0.5,
    frequency = 1;
  for (let i = 0; i < octaves; i++) {
    sum += noise2(x * frequency, z * frequency) * amplitude;
    frequency *= 2;
    amplitude *= 0.5;
  }
  return sum;
}

export function distToSegment(px: number, pz: number, ax: number, az: number, bx: number, bz: number) {
  const dx = bx - ax,
    dz = bz - az;
  const along = clamp(((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz), 0, 1);
  return Math.hypot(px - (ax + dx * along), pz - (az + dz * along));
}
