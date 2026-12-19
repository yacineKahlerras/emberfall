// Callouts: a big word in its own lane under the banner, one at a time, each held long enough to read.
import { hudElements } from './elements';

// callouts: one at a time, each held long enough to read
const calloutQueue: string[] = [];
export const calloutState = { timeLeft: 0 };

function showCallout(text: string) {
  hudElements.callout.textContent = text;
  hudElements.callout.classList.remove('show');
  void hudElements.callout.offsetWidth;
  hudElements.callout.classList.add('show');
  calloutState.timeLeft = 1.5;
}

/** A big word in its own lane under the banner: "LEVEL UP", "Emberblade acquired!", a boss's name. */
export function queueCallout(text: string) {
  if (calloutState.timeLeft > 0 && hudElements.callout.textContent === text) return;
  if (calloutState.timeLeft > 0.6) {
    if (!calloutQueue.includes(text)) calloutQueue.push(text);
    return;
  }
  showCallout(text);
}

export function updateCallout(dt: number) {
  if (calloutState.timeLeft > 0) {
    calloutState.timeLeft -= dt;
    if (calloutQueue.length && calloutState.timeLeft < 0.9) showCallout(calloutQueue.shift()!);
    else if (calloutState.timeLeft <= 0) hudElements.callout.classList.remove('show');
  }
}
