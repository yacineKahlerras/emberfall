/** All of the fen's mist: the flat carpet first, then the upright banks. */

import { buildMistBanks } from './mist-banks';
import { buildMistSheets } from './mist-sheets';

export function buildMist() {
  buildMistSheets();
  buildMistBanks();
}
