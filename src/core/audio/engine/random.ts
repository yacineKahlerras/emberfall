// Randomness for playback: variant picks that never repeat, pitch and level jitter.
// ---------- anti-repeat ----------
const lastPick = new Map<string, number>();
/** A variant index in [0,n) never equal to the previous one for this key. */
export function pickVariant(key: string, count: number) {
  if (count <= 1) return 0;
  const last = lastPick.get(key) ?? -1;
  let i = Math.floor(Math.random() * (count - 1));
  if (i >= last && last >= 0) i++;
  lastPick.set(key, i);
  return i;
}
export const jitter = (amount: number) => 1 + (Math.random() * 2 - 1) * amount;
export const randomBetween = (low: number, buffer: number) => low + Math.random() * (buffer - low);
