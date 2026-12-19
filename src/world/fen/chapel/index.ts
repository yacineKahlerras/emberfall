/**
 * The Drowned Chapel: a gothic chapel sinking into the fen. Its roof has fallen in, the side walls
 * are broken down to their window sills in places, but the stained glass that remains still glows a
 * cold sea-green. The nave (about 11 x 19 m, stone floor above the water) is the boss arena:
 * it is kept clear; everything else hugs the walls.
 */

export { CHAPEL_FLOOR, CHAPEL_STEPS_FOOT, chapelAltar, chapelEntrance } from './layout';
export { registerChapelKeepOut, buildChapel } from './build';
export { updateChapel } from './light';
