import * as THREE from 'three';
import { cullable } from '../core/cull';
import { scene, timeUniform } from '../core/engine';
import { staticBox } from '../core/physics';
import { sfx } from '../core/audio';
import { range, rng } from '../core/math';
import { fx, damageNumber, flashLight, glowSprite } from './fx';
import { dropOrb, dropGold } from './combat';
import { refillPotions, progress } from './progress';
import { resetCamps } from '../actors/enemies';
import { game } from './state';
import { heightAt } from '../world/layout';
import { skinMerge, staticMerge } from '../actors/merge';

/** Things the player can use with E: chests, herbs, shrines, signposts. */
export interface Interactable {
  pos: THREE.Vector3;
  radius: number;
  label: string;
  enabled: boolean;
  use(): void;
}
export const interactables: Interactable[] = [];

const wood = new THREE.MeshStandardMaterial({ color: 0x6b4a2e, roughness: 0.85 });
const woodDark = new THREE.MeshStandardMaterial({ color: 0x4a3020, roughness: 0.9 });
const iron = new THREE.MeshStandardMaterial({ color: 0x3a3a40, metalness: 0.7, roughness: 0.45 });
const gold = new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 0.9, roughness: 0.3 });

const animated: ((t: number, dt: number) => void)[] = [];

// a soft column of light that rises out of an opened chest: shared geometry, gradient fading upward
let beamGeo: THREE.CylinderGeometry | null = null,
  beamTex: THREE.CanvasTexture | null = null;
function chestBeam() {
  if (!beamGeo) {
    beamGeo = new THREE.CylinderGeometry(0.42, 0.3, 3.2, 18, 1, true).translate(0, 1.6, 0);
    const c = document.createElement('canvas');
    c.width = 4;
    c.height = 64;
    const x = c.getContext('2d')!;
    const gr = x.createLinearGradient(0, 0, 0, 64);
    gr.addColorStop(0, 'rgba(255,255,255,0)');
    gr.addColorStop(0.6, 'rgba(255,255,255,0.45)');
    gr.addColorStop(1, 'rgba(255,255,255,1)');
    x.fillStyle = gr;
    x.fillRect(0, 0, 4, 64);
    beamTex = new THREE.CanvasTexture(c);
  }
  return new THREE.Mesh(
    beamGeo,
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(1.1, 0.75, 0.32),
      alphaMap: beamTex,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    }),
  );
}
const easeOutBack = (k: number) => {
  const c = 2.2;
  return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2);
};

/** Treasure chest: the lid swings open, coins and light spill out, a reward drops. */
export function chest(x: number, z: number, rotY: number, reward: () => void, label = 'Open chest') {
  const y = heightAt(x, z);
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  const box = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.55, 0.65), wood);
  box.position.y = 0.3;
  g.add(box);
  for (const sx of [-0.36, 0.36]) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.57, 0.67), iron);
    band.position.set(sx, 0.3, 0);
    g.add(band);
  }
  const lid = new THREE.Group();
  lid.position.set(0, 0.57, -0.32);
  const lidMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.33, 0.33, 1.0, 12, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(Math.PI / 2),
    woodDark,
  );
  lidMesh.position.set(0, 0, 0.32);
  lidMesh.scale.set(1, 1, 0.55);
  lid.add(lidMesh);
  for (const sx of [-0.36, 0.36]) {
    const b = new THREE.Mesh(
      new THREE.CylinderGeometry(0.345, 0.345, 0.08, 12, 1, false, 0, Math.PI)
        .rotateZ(Math.PI / 2)
        .rotateX(Math.PI / 2),
      iron,
    );
    b.position.set(sx, 0, 0.32);
    b.scale.set(1, 1, 0.55);
    lid.add(b);
  }
  const lock = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.05), gold);
  lock.position.set(0, -0.02, 0.66);
  lid.add(lock);
  g.add(lid);
  const glow = glowSprite(new THREE.Color(1.6, 1.1, 0.4), 1.6);
  glow.position.y = 0.6;
  glow.visible = false;
  g.add(glow);
  g.traverse((o) => {
    o.castShadow = o.receiveShadow = true;
  });
  skinMerge(g); // box and swinging lid in one draw call (the lid group is its bone)
  scene.add(g);
  cullable(g);
  staticBox(x, y + 0.3, z, 0.5, 0.3, 0.33, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY));
  let open = 0,
    opening = false,
    age = 0,
    popped = false;
  let beam: THREE.Mesh | null = null;
  const WOBBLE = 0.28; // a beat of anticipation: the chest rattles before the lid flies up
  const it: Interactable = {
    pos: new THREE.Vector3(x, y, z),
    radius: 2.2,
    label,
    enabled: true,
    use() {
      it.enabled = false;
      opening = true;
      age = 0;
      // the knight turns to face what they're opening
      const p = game.player;
      if (p) p.yaw = Math.atan2(x - p.position.x, z - p.position.z);
      sfx.pick();
    },
  };
  interactables.push(it);
  animated.push((t, dt) => {
    if (!opening) {
      glow.visible = false;
      return;
    }
    age += dt;
    if (age < WOBBLE) {
      const k = age / WOBBLE;
      g.rotation.z = Math.sin(age * 60) * 0.035 * (1 - k * 0.5);
      g.position.y = y + Math.abs(Math.sin(age * 30)) * 0.03;
      return;
    }
    if (!popped) {
      popped = true;
      g.rotation.z = 0;
      g.position.y = y;
      glow.visible = true;
      sfx.chest();
      const c = new THREE.Vector3(x, y + 0.8, z);
      flashLight(c, new THREE.Color(1, 0.75, 0.3), 10, 0.8);
      fx.burst(c, new THREE.Color(5, 3.6, 1), 40, 4, 0.08, 6);
      beam = chestBeam();
      beam.position.y = 0.45;
      g.add(beam);
      setTimeout(reward, 300);
    }
    open = Math.min(1, open + dt * 3.2);
    lid.rotation.x = -1.9 * easeOutBack(open);
    glow.material.opacity = 0.6 + Math.sin(t * 3) * 0.2;
    if (beam) {
      const b = age - WOBBLE;
      const m = beam.material as THREE.MeshBasicMaterial;
      m.opacity = Math.min(1, b * 4) * Math.max(0, 1 - b / 2.2) * 0.5;
      beam.scale.set(1 + b * 0.25, Math.min(1, b * 3), 1 + b * 0.25);
      beam.rotation.y += dt;
      if (b > 2.2) {
        g.remove(beam);
        m.dispose();
        beam = null;
      }
    }
  });
  return it;
}

/** Glowing herb / berry bush that heals a little when picked, and grows back. */
export function herb(x: number, z: number, kind: 'herb' | 'berries' | 'mushroom') {
  const y = heightAt(x, z);
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const colors = { herb: [0x5aa83a, 0xb8f0ff], berries: [0x3f7a2a, 0xd0304a], mushroom: [0xe8dcc0, 0x7ad0ff] }[kind];
  const leafMat = new THREE.MeshStandardMaterial({ color: colors[0], roughness: 0.8 });
  const fruitMat = new THREE.MeshStandardMaterial({
    color: colors[1],
    roughness: 0.4,
    emissive: colors[1],
    emissiveIntensity: kind === 'berries' ? 0.25 : 0.9,
  });
  if (kind === 'mushroom') {
    for (let i = 0; i < 4; i++) {
      const s = range(0.6, 1.2);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03 * s, 0.045 * s, 0.22 * s, 6), leafMat);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.11 * s, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), fruitMat);
      const ox = range(-0.25, 0.25),
        oz = range(-0.25, 0.25);
      stem.position.set(ox, 0.11 * s, oz);
      cap.position.set(ox, 0.2 * s, oz);
      g.add(stem, cap);
    }
  } else {
    for (let i = 0; i < 7; i++) {
      const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.45, 4).translate(0, 0.22, 0), leafMat);
      leaf.rotation.set(range(-0.6, 0.6), rng() * 6, range(-0.6, 0.6));
      g.add(leaf);
    }
    for (let i = 0; i < (kind === 'berries' ? 9 : 4); i++) {
      const f = new THREE.Mesh(new THREE.SphereGeometry(kind === 'berries' ? 0.045 : 0.06, 8, 6), fruitMat);
      f.position.set(range(-0.18, 0.18), range(0.2, 0.42), range(-0.18, 0.18));
      g.add(f);
    }
  }
  staticMerge(g); // leaves and fruit: one mesh
  const glow = glowSprite(new THREE.Color(colors[1]).multiplyScalar(0.5), 1.2);
  glow.position.y = 0.35;
  g.add(glow);
  scene.add(g);
  cullable(g);
  let regrow = 0;
  const it: Interactable = {
    pos: new THREE.Vector3(x, y, z),
    radius: 1.6,
    label: kind === 'herb' ? 'Pick moonleaf' : kind === 'berries' ? 'Pick berries' : 'Gather glowcaps',
    enabled: true,
    use() {
      it.enabled = false;
      g.visible = false;
      regrow = 60;
      sfx.pick();
      game.player.heal(kind === 'herb' ? 30 : 15);
      fx.burst(it.pos.clone().setY(y + 0.4), new THREE.Color(colors[1]).multiplyScalar(3), 16, 2.5, 0.07, -1);
    },
  };
  interactables.push(it);
  animated.push((t, dt) => {
    if (regrow > 0 && (regrow -= dt) <= 0) {
      it.enabled = true;
      g.visible = true;
    }
    glow.material.opacity = 0.5 + Math.sin(t * 2 + x) * 0.3;
  });
}

/** Every shrine in the world: once found, you can travel between them from the map. */
export const shrines: { pos: THREE.Vector3; name: string; found: boolean }[] = [];

/** Standing stone shrine: restores health and empowers the blade for a while. */
export function shrine(x: number, z: number, name = 'Wayshrine') {
  shrines.push({ pos: new THREE.Vector3(x, heightAt(x, z), z), name, found: false });
  const y = heightAt(x, z);
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const stone = new THREE.MeshStandardMaterial({ color: 0x8a8a90, roughness: 0.9, flatShading: true });
  const rune = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.2, 2.6, 4), toneMapped: false });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.6, 0.3, 8), stone);
  base.position.y = 0.15;
  const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.6, 2.4, 0.4), stone);
  pillar.position.y = 1.5;
  pillar.rotation.y = 0.2;
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.5, 4), stone);
  cap.position.y = 2.95;
  cap.rotation.y = Math.PI / 4 + 0.2;
  g.add(base, pillar, cap);
  for (let i = 0; i < 4; i++) {
    const r = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.3, 0.02), rune);
    r.position.set(Math.sin(0.2) * 0.21 + (i % 2 ? 0.1 : -0.1) * Math.cos(0.2), 1.0 + i * 0.4, Math.cos(0.2) * 0.21);
    r.rotation.y = 0.2;
    r.rotation.z = i % 2 ? 0.4 : -0.4;
    g.add(r);
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const s = new THREE.Mesh(new THREE.DodecahedronGeometry(0.25, 0), stone);
    s.position.set(Math.cos(a) * 1.9, 0.15, Math.sin(a) * 1.9);
    g.add(s);
  }
  const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 2), rune);
  orb.position.y = 3.6;
  const halo = glowSprite(new THREE.Color(0.4, 0.9, 1.6), 3);
  halo.position.y = 3.6;
  g.add(orb, halo);
  g.traverse((o) => {
    if ((o as THREE.Mesh).isMesh && (o as THREE.Mesh).material === stone) o.castShadow = o.receiveShadow = true;
  });
  staticMerge(g, { keep: (m) => m === orb }); // stones in one mesh, runes in another
  scene.add(g);
  cullable(g);
  staticBox(x, y + 1.5, z, 0.3, 1.5, 0.3);
  let cd = 0;
  const it: Interactable = {
    pos: new THREE.Vector3(x, y, z),
    radius: 2.6,
    label: 'Pray at the shrine',
    enabled: true,
    use() {
      it.enabled = false;
      cd = 45;
      sfx.heal();
      game.player.heal(999);
      fx.heal(game.player.position);
      flashLight(new THREE.Vector3(x, y + 3, z), new THREE.Color(0.5, 0.9, 1.6), 20, 1);
      fx.burst(new THREE.Vector3(x, y + 3.6, z), new THREE.Color(1.2, 2.6, 4), 50, 5, 0.1, -1);
      damageNumber(game.player.position.clone().add(new THREE.Vector3(0, 2.4, 0)), 'Blessed', 'heal');
      if (progress.potions < progress.maxPotions)
        damageNumber(game.player.position.clone().add(new THREE.Vector3(0, 2.9, 0)), 'Flask refilled', 'heal');
      refillPotions();
      game.player.bless(30);
      // resting here stirs the fallen: camps refill while you're away
      resetCamps();
      onShrine?.(it.pos);
    },
  };
  interactables.push(it);
  animated.push((t, dt) => {
    if (cd > 0 && (cd -= dt) <= 0) it.enabled = true;
    orb.position.y = 3.6 + Math.sin(t * 1.5) * 0.15;
    orb.rotation.y = t;
    halo.position.y = orb.position.y;
    halo.material.opacity = it.enabled ? 0.8 + Math.sin(t * 2) * 0.2 : 0.2;
  });
}

/** Wooden signpost you can read. */
export function signpost(x: number, z: number, rotY: number, text: string) {
  const y = heightAt(x, z);
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 2.2, 6), woodDark);
  post.position.y = 1.1;
  const board = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.4, 0.06), wood);
  board.position.set(0.3, 1.7, 0);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.25, 3).rotateZ(-Math.PI / 2).scale(1, 1, 0.3), wood);
  tip.position.set(0.97, 1.7, 0);
  g.add(post, board, tip);
  g.traverse((o) => {
    o.castShadow = true;
  });
  staticMerge(g);
  scene.add(g);
  cullable(g);
  interactables.push({
    pos: new THREE.Vector3(x, y, z),
    radius: 2,
    label: 'Read sign',
    enabled: true,
    use() {
      onRead?.(text);
    },
  });
}
let onRead: ((text: string, title?: string) => void) | null = null;
let onShrine: ((pos: THREE.Vector3) => void) | null = null;
export function setShrineHandler(fn: (pos: THREE.Vector3) => void) {
  onShrine = fn;
}
export function setReadHandler(fn: (text: string, title?: string) => void) {
  onRead = fn;
}
export const readText = (text: string, title?: string) => onRead?.(text, title);

/** Run something every gameplay frame alongside the interactables (rest.ts uses it for the campfire ritual). */
export function everyFrame(fn: (t: number, dt: number) => void) {
  animated.push(fn);
}

export function updateInteractables(dt: number) {
  const t = timeUniform.value;
  for (const a of animated) a(t, dt);
}

/** Rewards. */
export const rewards = {
  orbs: (pos: THREE.Vector3, n: number) => () => {
    for (let i = 0; i < n; i++) dropOrb(pos);
  },
  /** A pile of coins and, optionally, a few flask charges. */
  loot:
    (pos: THREE.Vector3, gold: number, potions = 0) =>
    () => {
      const at = pos.clone().setY(heightAt(pos.x, pos.z));
      dropGold(at, gold);
      for (let i = 0; i < potions; i++) dropOrb(at, 'potion');
    },
  vitality: (amount: number) => () => {
    game.player.maxHp += amount;
    game.player.heal(999);
    damageNumber(game.player.position.clone().add(new THREE.Vector3(0, 2.4, 0)), `+${amount} max health`, 'heal');
  },
  might: (k: number) => () => {
    game.player.damageMult *= k;
    damageNumber(
      game.player.position.clone().add(new THREE.Vector3(0, 2.4, 0)),
      `+${Math.round((k - 1) * 100)}% damage`,
      'crit',
    );
  },
};
