// Finding an Emberling: marking it found (and saved), and putting found spots in their final pose on load.
import { sfx } from '../../core/audio';
import { quest } from '../story';
import { secrets, type Secret } from './registry';

/** The stone tipped over or the capstone back on top, with no glint: how a found spot looks. */
function settleSecret(secret: Secret) {
  if (secret.kind === 'stone') {
    secret.movingPart.rotation.z = -2.2;
    secret.movingPart.position.y = 0.05;
  } else {
    secret.movingPart.position.set(0, secret.movingPart.userData.top + 0.11, 0);
    secret.movingPart.rotation.set(0, 0.6, 0);
  }
  if (secret.glint) secret.glint.visible = false;
}

export function revealSecret(secret: Secret, i: number) {
  if (secret.found) return;
  secret.found = true;
  secret.interactable.enabled = false;
  secret.liftTime = 0;
  quest.secrets |= 1 << i;
  sfx.pick();
}

/** Marks spirits already found in a loaded save (rewards were saved with the stats). */
export function restoreSecrets() {
  secrets.forEach((secret, i) => {
    if (quest.secrets & (1 << i)) {
      secret.found = true;
      secret.interactable.enabled = false;
      settleSecret(secret);
    }
  });
}
