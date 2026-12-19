// Where Redcap Hollow sits: its centre, palisade radius and gate direction, plus helpers for points around the camp.
import { BANDITS } from '../../layout';
import { yawToward } from '../props';

export const { x: BX, z: BZ } = BANDITS;
export const RP = BANDITS.r - 4; // palisade radius
/** Gate faces the road to Millbrook (east-south-east). */
export const G = Math.atan2(150 - BZ, -142 - BX);
export const pos = (a: number, r: number): [number, number] => [BX + Math.cos(a) * r, BZ + Math.sin(a) * r];
export const toFire = (x: number, z: number) => yawToward(x, z, BX, BZ);
/** Half the gate opening in the palisade, as an angle around the camp centre. */
export const gapHalf = 3.3 / RP;
