// Guards the combat loop end to end: an enemy spawned in front of the knight takes sword hits until it dies.
import { expect, test } from '@playwright/test';
import { openGame, startPlaying } from './boot';

test('attacking a spawned slime kills it (health down to 0)', async ({ page }) => {
  const consoleErrors = await openGame(page, 'combat');
  await startPlaying(page);
  // face -Z (yaw = PI) and put a slime two metres ahead
  const slimeIndex = await page.evaluate(() => {
    const { x, z } = window.game.player;
    window.game.teleport(x, z, Math.PI);
    window.game.spawn('slime', x, z - 2, { elite: false });
    return window.game.enemies().length - 1;
  });
  const readSlime = () => page.evaluate((index) => window.game.enemies()[index], slimeIndex);
  const fresh = await readSlime();
  expect(fresh.kind).toBe('slime');
  expect(fresh.hp).toBeGreaterThan(0);

  const hpSeen: number[] = [];
  await expect
    .poll(
      async () => {
        await page.keyboard.press('f'); // attack (the keyboard alternative to a left click)
        const slime = await readSlime();
        hpSeen.push(slime.hp);
        return slime.state;
      },
      { timeout: 15_000, intervals: [350] },
    )
    .toBe('dead');
  // it took more than one hit, each hit lowered its health, and it ended at or below 0 (overkill is not clamped)
  expect(hpSeen.some((hp) => hp > 0 && hp < fresh.hp)).toBe(true);
  expect((await readSlime()).hp).toBeLessThanOrEqual(0);
  expect(consoleErrors).toEqual([]);
});
