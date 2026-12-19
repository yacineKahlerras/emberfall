// The combat readouts on the ability bar: cooldown sweeps, the charge meter, the shield slot and the combo counter.
import { hudElements } from './elements';

const shownCooldowns: number[] = [];
const shieldSlot = hudElements.abilities.querySelector('.shield-slot')!;
let shownCharge = -1;

/** Cooldown sweep on each ability slot: k = remaining fraction (0 = ready). */
export function showAbilities(cds: number[], charge: number, blocking: boolean) {
  const slots = hudElements.abilities.children;
  for (let i = 0; i < cds.length; i++) {
    const cooldownLeft = Math.round(cds[i] * 400) / 400; // ~1° of sweep: skip writes that would not show
    if (shownCooldowns[i] === cooldownLeft) continue;
    shownCooldowns[i] = cooldownLeft;
    const slot = slots[i + 1] as HTMLElement;
    slot.style.setProperty('--cd', String(cooldownLeft));
    slot.classList.toggle('ready', cooldownLeft <= 0);
  }
  (slots[0] as HTMLElement).classList.toggle('active', charge > 0);
  shieldSlot.classList.toggle('active', blocking);
  if (charge === shownCharge) return;
  shownCharge = charge;
  hudElements.charge.classList.toggle('hidden', charge <= 0);
  hudElements.chargeFill.style.width = `${charge * 100}%`;
  hudElements.charge.classList.toggle('full', charge >= 1);
}

export function showCombo(n: number) {
  hudElements.combo.classList.toggle('show', n >= 2);
  if (n >= 2 && hudElements.comboN.textContent !== String(n)) {
    hudElements.comboN.textContent = String(n);
    hudElements.combo.classList.remove('pop');
    void hudElements.combo.offsetWidth;
    hudElements.combo.classList.add('pop');
  }
}
