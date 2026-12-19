// The equipped blade's name on the HUD, with its whetstone tier ("Iron Sword +2").
import { hudElements } from './elements';

const sword = { name: 'Iron Sword', honed: 0 };

export function showSwordName(name: string, glow: boolean) {
  sword.name = name;
  hudElements.sword.textContent = sword.honed ? `${name} +${sword.honed}` : name;
  hudElements.sword.classList.toggle('glow', glow);
}

/** Whetstone tiers show on the blade's name: "Iron Sword +2". */
export function showHonedTier(n: number) {
  sword.honed = n;
  hudElements.sword.textContent = n ? `${sword.name} +${n}` : sword.name;
}
