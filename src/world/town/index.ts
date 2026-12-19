/**
 * The town of Emberfall: a cobbled plaza with a fountain, rings of half-timbered houses (two you can walk
 * into), market, forge and healer's pavilion, and the farmland around it. The building pieces (house,
 * bench, fence, wheat field...) are also used by the hamlet.
 */
export { buildTown } from './build-town';
export { updateTown } from './windmill';
export { smokeSpots, fountainSpout, fountainSplash } from './markers';
export { buildHouse as house } from './house';
export { buildBench as bench, planterTree, bunting, roadArchway } from './street-props';
export { buildFence as fence, buildWheatField as wheatField, buildCropRows as cropRows } from './farm';
