// Where the centre-screen messages sit, so the prompt in hud.ts can keep out of their way.
import { hudElements } from './elements';
import { bannerState } from './banner';
import { calloutState } from './callout';

/*
 * Centre-screen lanes, top to bottom, so nothing lands on anything else:
 *   compass + boss bar (top) -> zone/level banner -> callout ("LEVEL UP", "Emberblade acquired!",
 *   a boss's name) -> world prompts (hud.ts keeps them under the banner and hides them under a
 *   callout) -> toasts, stacked just above the ability bar (or above the dialog box).
 */

/** For the prompt (hud.ts): the bottom of the banner while one shows, and whether a callout is up. */
export function centreLanes() {
  return {
    banner: bannerState.timeLeft > 0 ? hudElements.banner.getBoundingClientRect().bottom : null,
    callout: calloutState.timeLeft > 0,
  };
}
