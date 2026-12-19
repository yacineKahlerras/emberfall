// Guards the world's layout: what the scene is made of right after boot, compared with a stored snapshot, so an
// accidental change to the world (a moved tree, a lost mesh, a shifted rng call) fails the test.
// After a deliberate world change, refresh the snapshot: UPDATE_FINGERPRINT=1 npm run test:e2e -- fingerprint
import { expect, test } from '@playwright/test';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { openGame } from './boot';
import { readSceneFingerprint, type SceneFingerprint } from './fingerprint';

const SNAPSHOT_FILE = 'e2e/scene-fingerprint.json';
// Grass tiles and particles change a little from run to run; the layout itself must not.
const VERTEX_TOLERANCE = 0.01;
const INSTANCE_TOLERANCE = 0.02;
const POSITION_TOLERANCE = 2; // metres, over a sum of thousands of positions (a moved tree shifts it far more)

test('the scene after boot matches the stored fingerprint', async ({ page }) => {
  await openGame(page, 'fingerprint');
  const current = await readSceneFingerprint(page);
  if (process.env.UPDATE_FINGERPRINT || !existsSync(SNAPSHOT_FILE)) {
    writeFileSync(SNAPSHOT_FILE, JSON.stringify(current, null, 2) + '\n');
    test.info().annotations.push({ type: 'note', description: `wrote ${SNAPSHOT_FILE}` });
    return;
  }
  const stored: SceneFingerprint = JSON.parse(readFileSync(SNAPSHOT_FILE, 'utf8'));
  expect(current.objectsByType).toEqual(stored.objectsByType);
  expect(Math.abs(current.vertices - stored.vertices) / stored.vertices).toBeLessThanOrEqual(VERTEX_TOLERANCE);
  expect(Math.abs(current.instances - stored.instances) / stored.instances).toBeLessThanOrEqual(INSTANCE_TOLERANCE);
  expect(Math.abs(current.positionSum - stored.positionSum)).toBeLessThanOrEqual(POSITION_TOLERANCE);
  expect(Math.abs(current.staticInstancePositionSum - stored.staticInstancePositionSum)).toBeLessThanOrEqual(
    POSITION_TOLERANCE,
  );
});
