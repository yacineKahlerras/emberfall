/**
 * Emberlings: tiny ember spirits hiding all over the valley, a small reward for
 * poking at things. A mossy stone that glints now and then has one underneath; a
 * cairn with its top stone knocked off wants finishing. Every find is a little
 * chime and a sparkle, and every ten make the knight a bit hardier.
 */
export { SECRET_COUNT, secrets, countSecretsFound as secretsFound } from './registry';
export { buildSecrets } from './build';
export { restoreSecrets } from './reveal';
export { updateSecrets } from './update';
