const $ = (id: string) => document.getElementById(id)!;

const el = {
  hpFill: $('hp-fill'),
  hpGhost: $('hp-ghost'),
  hpText: $('hp-text'),
  sword: $('sword-name'),
  quest: $('quest'),
  questTitle: $('quest-title'),
  questText: $('quest-text'),
  questDist: $('quest-dist'),
  prompt: $('prompt'),
  dialog: $('dialog'),
  dialogName: $('dialog-name'),
  dialogText: $('dialog-text'),
  boss: $('boss'),
  bossName: $('boss-name'),
  bossFill: $('boss-fill'),
  bossGhost: $('boss-ghost'),
  banner: $('banner'),
  bannerTitle: $('banner-title'),
  bannerSub: $('banner-sub'),
  toasts: $('toasts'),
  callout: $('callout'),
  death: $('death'),
  fade: $('fade'),
  start: $('start'),
  hud: $('hud'),
  lvl: $('lvl'),
  xpFill: $('xp-fill'),
  gold: $('gold'),
  goldN: $('gold-n'),
  potionN: $('potion-n'),
  victory: $('victory'),
  side: $('quest-side'),
  abilities: $('abilities'),
  combo: $('combo'),
  comboN: $('combo-n'),
  charge: $('charge'),
  chargeFill: $('charge-fill'),
};

let hpGhost = 1,
  bossGhost = 1;
// last-written values, so per-frame calls only touch the DOM when something changes
let hpW = -1,
  hpTxt = '',
  ghostW = -1;
const cdShown: number[] = [];
let questKey = '',
  distTxt = '';
/** Interact prompt: its text, icon and (optional) world anchor; hud.ts places it on screen. */
export const promptState = {
  text: null as string | null,
  pos: null as { x: number; y: number; z: number } | null,
  kind: 'hand',
};
/** Something worth the player's attention happened: the breathing HUD wakes up (hud.ts reads it). */
export const hudWake = {
  t: 0,
  ping() {
    hudWake.t = performance.now();
  },
};

const PROMPT_ICONS: Record<string, string> = {
  talk: '<path d="M4 5 h16 a2 2 0 0 1 2 2 v8 a2 2 0 0 1 -2 2 h-9 l-5 4 v-4 h-2 a2 2 0 0 1 -2 -2 v-8 a2 2 0 0 1 2 -2 Z M8 11 h.01 M12 11 h.01 M16 11 h.01"/>',
  hand: '<path d="M8 13 V5.5 a1.5 1.5 0 0 1 3 0 V11 M11 10.5 V4 a1.5 1.5 0 0 1 3 0 V11 M14 10.5 V5 a1.5 1.5 0 0 1 3 0 V12 M17 9 a1.5 1.5 0 0 1 3 0 V14 c0 4 -3 7 -7 7 c-3 0 -4.5 -1.5 -6.5 -4 L3.5 12.5 a1.6 1.6 0 0 1 2.5 -2 L8 13"/>',
  chest:
    '<path d="M3 10 h18 v10 h-18 Z M3 10 c0 -4 2 -6 9 -6 c7 0 9 2 9 6 M10.5 10 v4 h3 v-4 M3 14 h7.5 M13.5 14 h7.5"/>',
  fish: '<path d="M14 3 v10 a5 5 0 0 1 -10 0 v-2 l3 2 M14 3 a2 2 0 1 1 0.01 0 M17 6 l3 -3"/>',
  horse: '<path d="M6 21 v-6 c0 -4 2 -7 5 -9 l1 -3 l2 3 c3 1 5 3 6 6 l-2 2 l-3 -2 l-2 3 v6 M9 11 c1 -1 2 -1 3 0"/>',
  pray: '<path d="M12 2 C14 7 18 8 16.5 13.5 C15.5 17 13 18.5 12 20 C11 18.5 8.5 17 7.5 13.5 C6 8 10 7 12 2 Z M12 12 c1 2 1.5 3 0 5 c-1.5 -2 -1 -3 0 -5 M4 22 h16"/>',
  read: '<path d="M6 3 h11 a2 2 0 0 1 2 2 v14 a2 2 0 0 1 -2 2 h-11 a2 2 0 0 1 -2 -2 v-14 a2 2 0 0 1 2 -2 Z M8 8 h7 M8 12 h7 M8 16 h4"/>',
  gather: '<path d="M5 19 C5 10 10 5 20 4 C19 14 14 19 5 19 Z M5 19 L13 11 M4 21 l1 -2"/>',
  stairs: '<path d="M3 20 h4 v-4 h4 v-4 h4 v-4 h4 v-4 h2 M3 20 h18"/>',
};
function promptKind(text: string): string {
  const t = text.toLowerCase();
  if (t.includes('talk')) return 'talk';
  if (t.includes('chest') || t.includes('open') || t.includes('unlock')) return 'chest';
  if (t.includes('fish')) return 'fish';
  if (t.includes('mount') || t.includes('ride')) return 'horse';
  if (t.includes('pray') || t.includes('kneel') || t.includes('altar') || t.includes('shrine')) return 'pray';
  if (t.includes('read') || t.includes('board') || t.includes('sign')) return 'read';
  if (t.includes('pick') || t.includes('gather')) return 'gather';
  if (t.includes('descend') || t.includes('climb')) return 'stairs';
  return 'hand';
}
const promptIco = document.createElement('i');
promptIco.className = 'pr-ico';
const promptText = document.createElement('span');
promptText.className = 'pr-text';
const promptBox = document.createElement('div');
promptBox.className = 'pr-box';
promptBox.append(promptIco, promptText);

// the purse counter rolls up to the real total instead of jumping
let goldShown = -1,
  goldTarget = 0,
  goldTick = 0;
let bannerTimer = 0,
  bannerAge = 9;
const bannerQueue: [string, string][] = [];

/*
 * Centre-screen lanes, top to bottom, so nothing lands on anything else:
 *   compass + boss bar (top) -> zone/level banner -> callout ("LEVEL UP", "Emberblade acquired!",
 *   a boss's name) -> world prompts (hud.ts keeps them under the banner and hides them under a
 *   callout) -> toasts, stacked just above the ability bar (or above the dialog box).
 */
// toasts: up to three at once, newest at the bottom; more wait their turn
const TOAST_MAX = 3,
  TOAST_LIFE = 3.4;
const toasts: { el: HTMLElement; text: string; t: number }[] = [];
const toastQueue: string[] = [];
function pushToast(text: string) {
  const e = document.createElement('div');
  e.className = 'toast';
  e.textContent = text;
  el.toasts.appendChild(e);
  void e.offsetWidth;
  e.classList.add('show');
  toasts.push({ el: e, text, t: TOAST_LIFE });
}
function dropToast(i: number) {
  const [t] = toasts.splice(i, 1);
  t.el.classList.remove('show');
  t.el.classList.add('gone');
  setTimeout(() => t.el.remove(), 400);
}
// callouts: one at a time, each held long enough to read
const calloutQueue: string[] = [];
let calloutT = 0;
function showCallout(text: string) {
  el.callout.textContent = text;
  el.callout.classList.remove('show');
  void el.callout.offsetWidth;
  el.callout.classList.add('show');
  calloutT = 1.5;
}

const sword = { name: 'Iron Sword', honed: 0 };
export const ui = {
  showHud(v: boolean) {
    el.hud.classList.toggle('hidden', !v);
  },
  hideStart() {
    el.start.classList.add('hidden');
  },
  side(text: string | null) {
    el.side.classList.toggle('hidden', !text);
    if (text) el.side.textContent = text;
  },
  /** Cooldown sweep on each ability slot: k = remaining fraction (0 = ready). */
  abilities(cds: number[], charge: number, blocking: boolean) {
    const slots = el.abilities.children;
    for (let i = 0; i < cds.length; i++) {
      const k = Math.round(cds[i] * 400) / 400; // ~1° of sweep: skip writes that would not show
      if (cdShown[i] === k) continue;
      cdShown[i] = k;
      const s = slots[i + 1] as HTMLElement;
      s.style.setProperty('--cd', String(k));
      s.classList.toggle('ready', k <= 0);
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
      el.combo.classList.remove('pop');
      void el.combo.offsetWidth;
      el.combo.classList.add('pop');
    }
  },
  health(hp: number, max: number) {
    const k = Math.max(0, hp / max);
    if (k !== hpW) {
      if (k < hpW) hudWake.ping(); // hurt: the HUD comes back
      hpW = k;
      el.hpFill.style.width = `${k * 100}%`;
      el.hpFill.classList.toggle('low', k < 0.3);
    }
    hpGhost = Math.max(k, hpGhost - 0.008);
    if (hpGhost !== ghostW) {
      ghostW = hpGhost;
      el.hpGhost.style.width = `${hpGhost * 100}%`;
    }
    const txt = `${Math.ceil(Math.max(0, hp))} / ${max}`;
    if (txt !== hpTxt) {
      hpTxt = txt;
      el.hpText.textContent = txt;
    }
    el.hud.classList.toggle('hurt', k < 0.999);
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
    const key = `${title}\n${text}`;
    if (key !== questKey) {
      if (questKey) hudWake.ping(); // a new objective: show it
      questKey = key;
      el.questTitle.textContent = title;
      el.questText.textContent = text;
    }
    const d = dist == null ? '' : `${Math.round(dist)} m away`;
    if (d !== distTxt) {
      distTxt = d;
      el.questDist.textContent = d;
    }
  },
  questFlash() {
    hudWake.ping();
    el.quest.classList.remove('flash');
    void el.quest.offsetWidth;
    el.quest.classList.add('flash');
  },
  /**
   * The "E  Talk to Maren" prompt. Pass `worldPos` (the target's feet or centre) and it floats
   * over the target instead of sitting mid-screen. The icon is read from the label.
   */
  prompt(text: string | null, worldPos?: { x: number; y: number; z: number } | null) {
    promptState.pos = worldPos ?? null;
    if (text === promptState.text) return;
    const was = promptState.text;
    promptState.text = text;
    el.prompt.classList.toggle('hidden', !text);
    if (!text) return;
    if (!promptBox.parentNode) {
      el.prompt.textContent = '';
      el.prompt.appendChild(promptBox);
    }
    const kind = promptKind(text.replace(/<[^>]+>/g, ''));
    if (kind !== promptState.kind || !promptIco.innerHTML) {
      promptState.kind = kind;
      promptIco.innerHTML = `<svg viewBox="0 0 24 24">${PROMPT_ICONS[kind]}</svg>`;
    }
    promptText.innerHTML = text;
    if (!was) {
      promptBox.classList.remove('in');
      void promptBox.offsetWidth;
      promptBox.classList.add('in');
    }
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
    if (!name) {
      bossGhost = 1;
      return;
    }
    el.bossName.textContent = name;
    el.bossFill.style.width = `${k * 100}%`;
    bossGhost = Math.max(k, bossGhost - 0.004);
    el.bossGhost.style.width = `${bossGhost * 100}%`;
  },
  /** Level-up beat on the HUD: the coin rings out and the health bar glows full. */
  levelUp() {
    hudWake.ping();
    for (const e of [el.lvl, el.hpFill.parentElement!]) {
      e.classList.remove('lvlup');
      void e.offsetWidth;
      e.classList.add('lvlup');
    }
  },
  banner(title: string, sub: string) {
    // a banner already on screen gets at least 1.6 s before the next replaces it
    if (bannerTimer > 0 && bannerAge < 1.6) {
      if (!bannerQueue.some((b) => b[0] === title)) bannerQueue.push([title, sub]);
      return;
    }
    bannerAge = 0;
    el.banner.classList.toggle('level', /^Level \d+$/.test(title));
    el.bannerTitle.textContent = title;
    el.bannerSub.textContent = sub;
    el.banner.classList.remove('show');
    void el.banner.offsetWidth;
    el.banner.classList.add('show');
    bannerTimer = 3.5;
  },
  toast(text: string) {
    const same = toasts.find((t) => t.text === text);
    if (same) {
      same.t = TOAST_LIFE;
      return;
    } // already up: keep it there longer
    if (toastQueue.includes(text)) return;
    if (toasts.length < TOAST_MAX) pushToast(text);
    else toastQueue.push(text);
  },
  /** Take down toasts (shown or waiting) whose text starts with `prefix`, once they no longer apply. */
  clearToast(prefix: string) {
    for (let i = toasts.length - 1; i >= 0; i--) if (toasts[i].text.startsWith(prefix)) dropToast(i);
    for (let i = toastQueue.length - 1; i >= 0; i--) if (toastQueue[i].startsWith(prefix)) toastQueue.splice(i, 1);
  },
  /** A big word in its own lane under the banner: "LEVEL UP", "Emberblade acquired!", a boss's name. */
  callout(text: string) {
    if (calloutT > 0 && el.callout.textContent === text) return;
    if (calloutT > 0.6) {
      if (!calloutQueue.includes(text)) calloutQueue.push(text);
      return;
    }
    showCallout(text);
  },
  /** For the prompt (hud.ts): the bottom of the banner while one shows, and whether a callout is up. */
  lanes() {
    return { banner: bannerTimer > 0 ? el.banner.getBoundingClientRect().bottom : null, callout: calloutT > 0 };
  },
  death(v: boolean) {
    el.death.classList.toggle('show', v);
  },
  fade(v: boolean) {
    el.fade.classList.toggle('show', v);
  },
  victory(v: boolean) {
    el.victory.classList.toggle('hidden', !v);
  },
  /** Level, experience, gold and flask charges. */
  progress(level: number, xpK: number, gold: number, potions: number, maxPotions: number) {
    if (el.lvl.textContent !== String(level)) {
      const first = el.lvl.textContent === '';
      el.lvl.textContent = String(level);
      if (!first) {
        el.lvl.classList.remove('pop');
        void el.lvl.offsetWidth;
        el.lvl.classList.add('pop');
      }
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
    if (potions > before) {
      slot.classList.remove('flash');
      void slot.offsetWidth;
      slot.classList.add('flash');
    }
  },
  /** Draining sweep over the potion slot while drinking. */
  potionCd(k: number) {
    (el.potionN.parentElement as HTMLElement).style.setProperty('--cd', String(k));
  },
  update(dt: number) {
    if (goldShown >= 0 && goldShown < goldTarget) {
      // count up: quick for a fistful, still brisk for a boss hoard
      goldTick -= dt;
      if (goldTick <= 0) {
        const left = goldTarget - goldShown;
        goldShown += Math.max(1, Math.ceil(left / 8));
        goldTick = 0.035;
        el.goldN.textContent = String(goldShown);
        el.gold.classList.remove('pop');
        void el.gold.offsetWidth;
        el.gold.classList.add('pop');
      }
      el.gold.classList.add('rolling');
    } else el.gold.classList.remove('rolling');
    bannerAge += dt;
    if (bannerQueue.length && bannerAge >= 1.6) {
      const [t, s] = bannerQueue.shift()!;
      ui.banner(t, s);
    } else if (bannerTimer > 0 && (bannerTimer -= dt) <= 0) el.banner.classList.remove('show');
    // toasts: the oldest leaves first; a full lane makes it leave a little sooner
    for (let i = toasts.length - 1; i >= 0; i--)
      if ((toasts[i].t -= dt * (toastQueue.length && i === 0 ? 1.6 : 1)) <= 0) dropToast(i);
    while (toastQueue.length && toasts.length < TOAST_MAX) pushToast(toastQueue.shift()!);
    if (calloutT > 0) {
      calloutT -= dt;
      if (calloutQueue.length && calloutT < 0.9) showCallout(calloutQueue.shift()!);
      else if (calloutT <= 0) el.callout.classList.remove('show');
    }
  },
};

// ---------- title screen: embers drifting up behind the card ----------
{
  const layer = document.getElementById('title-embers');
  if (layer) {
    let seed = 3;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 34; i++) {
      const e = document.createElement('i');
      const s = 2 + rnd() * 3.5;
      e.style.cssText =
        `left:${(rnd() * 100).toFixed(1)}%;width:${s.toFixed(1)}px;height:${s.toFixed(1)}px;` +
        `--dx:${((rnd() - 0.5) * 160).toFixed(0)}px;--o:${(0.35 + rnd() * 0.6).toFixed(2)};` +
        `animation-duration:${(7 + rnd() * 9).toFixed(1)}s,${(1.4 + rnd() * 2).toFixed(1)}s;animation-delay:${(-rnd() * 16).toFixed(1)}s,${(-rnd() * 3).toFixed(1)}s`;
      layer.appendChild(e);
    }
  }
}
