// Which function builds each species' body.
import type { Critter } from '../critter';
import { Species } from '../species';
import { buildChicken, buildCow, buildGoat, buildHorse, buildPig, buildSheep } from './farm';
import { buildCat, buildDog } from './pets';
import { buildDeer, buildDuck, buildFox, buildPigeon, buildRabbit, buildSquirrel } from './wild';

export const SPECIES_BODY_BUILDERS: Record<Species, (critter: Critter) => void> = {
  chicken: buildChicken,
  sheep: buildSheep,
  cow: buildCow,
  dog: buildDog,
  deer: buildDeer,
  cat: buildCat,
  pig: buildPig,
  goat: buildGoat,
  horse: buildHorse,
  rabbit: buildRabbit,
  duck: buildDuck,
  pigeon: buildPigeon,
  squirrel: buildSquirrel,
  fox: buildFox,
};
