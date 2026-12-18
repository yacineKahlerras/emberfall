const $ = (id: string) => document.getElementById(id)!;

const el = {
  hpFill: $('hp-fill'), hpGhost: $('hp-ghost'), hpText: $('hp-text'),
  sword: $('sword-name'),
  quest: $('quest'), questTitle: $('quest-title'), questText: $('quest-text'), questDist: $('quest-dist'),
  prompt: $('prompt'), dialog: $('dialog'), dialogName: $('dialog-name'), dialogText: $('dialog-text'),
  boss: $('boss'), bossName: $('boss-name'), bossFill: $('boss-fill'), bossGhost: $('boss-ghost'),
  banner: $('banner'), bannerTitle: $('banner-title'), bannerSub: $('banner-sub'),
  toast: $('toast'), death: $('death'), fade: $('fade'), start: $('start'), hud: $('hud'),
  lvl: $('lvl'), xpFill: $('xp-fill'), gold: $('gold'), goldN: $('gold-n'), potionN: $('potion-n'),
  victory: $('victory'), side: $('quest-side'), abilities: $('abilities'), combo: $('combo'), comboN: $('combo-n'), charge: $('charge'), chargeFill: $('charge-fill'),
};

let hpGhost = 1, bossGhost = 1;
// the purse counter rolls up to the real total instead of jumping
let goldShown = -1, goldTarget = 0, goldTick = 0;
let bannerTimer = 0, toastTimer = 0, bannerAge = 9;
const bannerQueue: [string, string][] = [];

const sword = { name: 'Iron Sword', honed: 0 };
export const ui = {
  showHud(v: boolean) { el.hud.classList.toggle('hidden', !v); },
  hideStart() { el.start.classList.add('hidden'); },
  side(text: string | null) {
    el.side.classList.toggle('hidden', !text);
    if (text) el.side.textContent = text;
  },
  /** Cooldown sweep on each ability slot: k = remaining fraction (0 = ready). */
  abilities(cds: number[], charge: number, blocking: boolean) {
    const slots = el.abilities.children;
    for (let i = 0; i < cds.length; i++) {
      const s = slots[i + 1] as HTMLElement;
      s.style.setProperty('--cd', String(cds[i]));
      s.classList.toggle('ready', cds[i] <= 0);
    }
    (slots[0] as HTMLElement).classList.toggle('active', charge > 0);
    el.abilities.querySelector('.shield-slot')!.classList.toggle('active', blocking);
    el.charge.classList.toggle('hidden', charge <= 0);
    el.chargeFill.style.width = `${charge * 100}%`;
    el.charge.classList.toggle('full', charge >= 1);
  },
  combo(n: number) {
    el.combo.classList.toggle('show', n >= 2);
    if (n >= 2 && el.comboN.textContent !== String(n)) {
      el.comboN.textContent = String(n);
      el.combo.classList.remove('pop'); void el.combo.offsetWidth; el.combo.classList.add('pop');
    }
  },
  health(hp: number, max: number) {
    const k = Math.max(0, hp / max);
    el.hpFill.style.width = `${k * 100}%`;
    hpGhost = Math.max(k, hpGhost - 0.008);
    el.hpGhost.style.width = `${hpGhost * 100}%`;
    el.hpText.textContent = `${Math.ceil(Math.max(0, hp))} / ${max}`;
    el.hpFill.classList.toggle('low', k < 0.3);
  },
  swordName(name: string, glow: boolean) {
    sword.name = name;
    el.sword.textContent = sword.honed ? `${name} +${sword.honed}` : name;
    el.sword.classList.toggle('glow', glow);
  },
  /** Whetstone tiers show on the blade's name: "Iron Sword +2". */
  honed(n: number) {
    sword.honed = n;
    el.sword.textContent = n ? `${sword.name} +${n}` : sword.name;
  },
  quest(title: string, text: string, dist: number | null) {
    el.questTitle.textContent = title;
    el.questText.textContent = text;
    el.questDist.textContent = dist == null ? '' : `${Math.round(dist)} m away`;
  },
  questFlash() { el.quest.classList.remove('flash'); void el.quest.offsetWidth; el.quest.classList.add('flash'); },
  prompt(text: string | null) {
    el.prompt.classList.toggle('hidden', !text);
    if (text) el.prompt.innerHTML = text;
  },
  dialog(name: string | null, text = '') {
    el.dialog.classList.toggle('hidden', !name);
    if (name) {
      el.dialogName.textContent = name;
      el.dialogText.textContent = text;
    }
  },
  boss(name: string | null, k = 1) {
    el.boss.classList.toggle('hidden', !name);
    if (!name) { bossGhost = 1; return; }
    el.bossName.textContent = name;
    el.bossFill.style.width = `${k * 100}%`;
    bossGhost = Math.max(k, bossGhost - 0.004);
    el.bossGhost.style.width = `${bossGhost * 100}%`;
  },
  banner(title: string, sub: string) {
    // a banner already on screen gets at least 1.6 s before the next replaces it
    if (bannerTimer > 0 && bannerAge < 1.6) {
      if (!bannerQueue.some((b) => b[0] === title)) bannerQueue.push([title, sub]);
      return;
    }
    bannerAge = 0;
    el.bannerTitle.textContent = title;
    el.bannerSub.textContent = sub;
    el.banner.classList.remove('show');
    void el.banner.offsetWidth;
    el.banner.classList.add('show');
    bannerTimer = 3.5;
  },
  toast(text: string) {
    el.toast.textContent = text;
    el.toast.classList.add('show');
    toastTimer = 3;
  },
  death(v: boolean) { el.death.classList.toggle('show', v); },
  fade(v: boolean) { el.fade.classList.toggle('show', v); },
  victory(v: boolean) { el.victory.classList.toggle('hidden', !v); },
  /** Level, experience, gold and flask charges. */
  progress(level: number, xpK: number, gold: number, potions: number, maxPotions: number) {
    if (el.lvl.textContent !== String(level)) {
      const first = el.lvl.textContent === '';
      el.lvl.textContent = String(level);
      if (!first) { el.lvl.classList.remove('pop'); void el.lvl.offsetWidth; el.lvl.classList.add('pop'); }
    }
    el.xpFill.style.width = `${xpK * 100}%`;
    if (gold !== goldTarget || goldShown < 0) {
      if (goldShown < 0 || gold < goldShown) {
        goldShown = gold; // first draw or spending: snap
        el.goldN.textContent = String(gold);
      }
      goldTarget = gold;
    }
    const slot = el.potionN.parentElement!;
    const before = Number(el.potionN.dataset.n ?? potions);
    el.potionN.textContent = maxPotions > 0 ? String(potions) : '';
    el.potionN.dataset.n = String(potions);
    slot.classList.toggle('empty', potions <= 0);
    slot.classList.toggle('ready', potions > 0);
    if (potions > before) { slot.classList.remove('flash'); void slot.offsetWidth; slot.classList.add('flash'); }
  },
  /** Draining sweep over the potion slot while drinking. */
  potionCd(k: number) { (el.potionN.parentElement as HTMLElement).style.setProperty('--cd', String(k)); },
  update(dt: number) {
    if (goldShown >= 0 && goldShown < goldTarget) {
      // count up: quick for a fistful, still brisk for a boss hoard
      goldTick -= dt;
      if (goldTick <= 0) {
        const left = goldTarget - goldShown;
        goldShown += Math.max(1, Math.ceil(left / 8));
        goldTick = 0.035;
        el.goldN.textContent = String(goldShown);
        el.gold.classList.remove('pop'); void el.gold.offsetWidth; el.gold.classList.add('pop');
      }
      el.gold.classList.add('rolling');
    } else el.gold.classList.remove('rolling');
    bannerAge += dt;
    if (bannerQueue.length && bannerAge >= 1.6) { const [t, s] = bannerQueue.shift()!; ui.banner(t, s); }
    else if (bannerTimer > 0 && (bannerTimer -= dt) <= 0) el.banner.classList.remove('show');
    if (toastTimer > 0 && (toastTimer -= dt) <= 0) el.toast.classList.remove('show');
  },
};
