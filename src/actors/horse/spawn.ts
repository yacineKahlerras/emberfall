// Creates Bramble at the camp.
import { HORSE_HOME } from './constants';
import { Horse } from './horse';
import { setHorse } from './instance';
import { mount } from './riding';

export function buildHorse() {
  const created = new Horse(HORSE_HOME.x, HORSE_HOME.z, () => mount());
  setHorse(created);
  created.teleport(HORSE_HOME.x, HORSE_HOME.z, HORSE_HOME.yaw);
  return created;
}
