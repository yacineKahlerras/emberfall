// Shared e2e helpers: open the game in its own save slot with pointer lock stubbed out, wait for it to boot,
// start playing, and collect console errors along the way.
import { expect, type Page } from '@playwright/test';

/** The parts of window.game the tests use (see src/app/debug-hook.ts). */
export interface DebugHook {
  mode: string;
  player: { x: number; y: number; z: number; hp: number; alive: boolean; attacking: boolean };
  teleport(x: number, z: number, yaw?: number): void;
  spawn(kind: string, x: number, z: number, opts?: object): unknown;
  enemies(): { kind: string; state: string; hp: number; x: number; z: number }[];
  save(quiet?: boolean): void;
  setTime(t: number): void;
  game: Record<string, unknown>;
  engine: { scene: unknown };
  [key: string]: unknown;
}
declare global {
  interface Window {
    game: DebugHook;
  }
}

/** Load the page in the save slot `?win=e2e-<name>` and wait until the title screen is ready. Returns console errors. */
export async function openGame(page: Page, name: string) {
  const consoleErrors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('pageerror', (error) => consoleErrors.push(String(error)));
  // the game asks for pointer lock on click; never let a test grab the real mouse
  await page.addInitScript(() => {
    Element.prototype.requestPointerLock = function () {
      return Promise.resolve();
    } as typeof Element.prototype.requestPointerLock;
  });
  await page.goto(`/?win=e2e-${name}`);
  await page.waitForFunction(() => document.body.classList.contains('booted') && !!window.game, null, {
    timeout: 45_000,
  });
  return consoleErrors;
}

/** Click Begin (or Continue) and wait until the game is in play. */
export async function startPlaying(page: Page) {
  await page.click('#play');
  await expect.poll(() => page.evaluate(() => window.game.mode)).toBe('play');
}
