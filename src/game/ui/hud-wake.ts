// Tells the breathing HUD (hud.ts) that something worth the player's attention just happened.

/** Something worth the player's attention happened: the breathing HUD wakes up (hud.ts reads it). */
export const hudWake = {
  lastPingTime: 0,
  ping() {
    hudWake.lastPingTime = performance.now();
  },
};
