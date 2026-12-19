/** Which shape builder makes each kind of marker. */

import type { StoneKind } from './kinds';
import type { TonedPart } from './shape-helpers';
import {
  brokenParts,
  gothicParts,
  roundParts,
  scrollParts,
  shardParts,
  smallParts,
  tabletParts,
} from './headstone-shapes';
import {
  celticParts,
  chestParts,
  columnParts,
  crossParts,
  obeliskParts,
  pedestalParts,
  vaultParts,
} from './monument-shapes';

const PART_BUILDERS: Record<StoneKind, () => TonedPart[]> = {
  round: roundParts,
  small: smallParts,
  gothic: gothicParts,
  tablet: tabletParts,
  scroll: scrollParts,
  cross: crossParts,
  celtic: celticParts,
  obelisk: obeliskParts,
  broken: brokenParts,
  shard: shardParts,
  column: columnParts,
  chest: chestParts,
  pedestal: pedestalParts,
  vault: vaultParts,
};

/** The pieces of one marker of this kind, each with its tone. */
export function kindParts(kind: StoneKind): TonedPart[] {
  return PART_BUILDERS[kind]();
}
