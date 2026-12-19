import * as THREE from 'three';
import { scene } from '../core/engine';
import { cullable } from '../core/cull';
import { sfx, music } from '../core/audio';
import {
  CASTLE,
  FOREST_E,
  FOREST_S,
  HAMLET,
  LAKE,
  PINES_W,
  POI,
  STONES,
  BANDITS,
  edgeRadius,
  heightAt,
} from '../world/layout';
import { frontierSpots as FS } from '../world/frontier';
import { chapelAltar } from '../world/fen';
import { fx, shockwave } from './fx';
import { upgradeFlask } from './progress';
import { quest } from './story';
import { game } from './state';
import { ui } from './ui';
import { saveGame } from './save';

/**
 * Ember Shards: twelve glowing fragments hidden around the valley, on ledges,
 * lookouts and in the deep woods. Every third one found makes the knight
 * permanently stronger. Their light carries a long way, so you can spot them
 * from a distance and work out how to reach them.
 */
const TOTAL = 12;
interface Shard {
  pos: THREE.Vector3;
  mesh: THREE.Group;
  taken: boolean;
}
export const shards: Shard[] = [];
const MILESTONES: [string, string, () => void][] = [
  [
    'Ember-touched',
    '+15 max health',
    () => {
      game.player.maxHp += 15;
      game.player.heal(15);
    },
  ],
  ['Ember-blooded', 'Your flask holds one more draught', () => upgradeFlask()],
  [
    'Ember-sworn',
    '+8% damage',
    () => {
      game.player.damageMult *= 1.08;
    },
  ],
  [
    'Emberheart',
    '+25 max health, abilities recharge 15% faster',
    () => {
      game.player.maxHp += 25;
      game.player.heal(25);
      game.player.cdMult *= 0.85;
    },
  ],
];

/** A high, reachable lookout on the mountain flank in direction `a` (radians). */
function lookout(a: number) {
  const dx = Math.sin(a),
    dz = Math.cos(a);
  const R = edgeRadius(dx * 200, dz * 200);
  for (let r = R - 80; r < R; r += 1) {
    const x = dx * r,
      z = dz * r;
    if (heightAt(x, z) > 7) return new THREE.Vector3(x, heightAt(x, z), z);
  }
  return new THREE.Vector3(dx * (R - 60), heightAt(dx * (R - 60), dz * (R - 60)), dz * (R - 60));
}
const ground = (x: number, z: number) => new THREE.Vector3(x, heightAt(x, z), z);

function spots(): THREE.Vector3[] {
  return [
    FS.ruinsLedge ? FS.ruinsLedge.clone() : ground(-236, -46), // up the Old Watch stair
    ground(STONES.x, STONES.z + 13.5), // at the foot of the northernmost stone... of nine
    chapelAltar.clone().add(new THREE.Vector3(-1.2, 0, -3.6)), // beside the Hollow King's altar
    new THREE.Vector3(8.5, 0, -438.5), // among the bones of the barrow's ossuary
    ground(POI.glade.x + 7, POI.glade.z + 5), // by the Whispering Woods glade
    ground(POI.thornShrine.x - 9, POI.thornShrine.z + 6), // near Thornwood's altar
    ground(FOREST_S.x + 14, FOREST_S.z - 12), // Bramblewood
    ground(PINES_W.x - 14, PINES_W.z + 10), // the Dark Pines
    ground(HAMLET.x + 20, HAMLET.z - 14), // behind Millbrook's windmill
    ground(LAKE.x + LAKE.r * 1.12, LAKE.z + 6), // on Mirrormere's far shore
    ground(BANDITS.x - 34, BANDITS.z + 8), // behind the Redcap stockade
    lookout(Math.PI * 0.82), // a mountain lookout above the castle cliffs
  ]
    .slice(0, TOTAL)
    .map((p) => (p.y < -5 ? ground(CASTLE.x, CASTLE.z + 60) : p));
}

function shardMesh() {
  const g = new THREE.Group();
  const core = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.22, 0).scale(1, 1.9, 1),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 2.2, 0.6), toneMapped: false }),
  );
  const shell = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.34, 0).scale(1, 1.7, 1),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(1.6, 0.55, 0.15),
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  const halo = new THREE.Mesh(
    new THREE.RingGeometry(0.5, 0.62, 24).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(2.4, 1, 0.3),
      transparent: true,
      opacity: 0.4,
      depthWrite: false,
      toneMapped: false,
      side: THREE.DoubleSide,
    }),
  );
  halo.position.y = -0.95;
  g.add(core, shell, halo);
  return g;
}

export function buildShards() {
  spots().forEach((p) => {
    const mesh = shardMesh();
    mesh.position.copy(p).setY(p.y + 1.2);
    scene.add(mesh);
    cullable(mesh, 160);
    shards.push({ pos: p, mesh, taken: false });
  });
}

/** Mark already-found shards after loading a save (no rewards re-applied: stats were saved). */
export function restoreShards() {
  shards.forEach((s, i) => {
    if (quest.shards & (1 << i)) {
      s.taken = true;
      s.mesh.visible = false;
    }
  });
}

let t = 0;
export function updateShards(dt: number) {
  t += dt;
  const p = game.player;
  if (!p?.alive) return;
  shards.forEach((s, i) => {
    if (s.taken) return;
    s.mesh.rotation.y += dt * 1.4;
    s.mesh.children[0].position.y = s.mesh.children[1].position.y = Math.sin(t * 2 + i) * 0.12;
    const d = s.pos.distanceTo(p.position);
    if (d < 30 && Math.random() < dt * 3)
      fx.ember(
        s.mesh.position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.6, -0.3, (Math.random() - 0.5) * 0.6)),
      );
    if (d < 1.7) {
      s.taken = true;
      s.mesh.visible = false;
      quest.shards |= 1 << i;
      const n = shards.filter((x) => x.taken).length;
      shockwave(s.pos, 4, new THREE.Color(4, 1.8, 0.5));
      fx.burst(s.mesh.position.clone(), new THREE.Color(5, 2.2, 0.6), 40, 5, 0.16);
      music.stinger('shrine');
      sfx.shard();
      if (n % 3 === 0) {
        const [title, sub, apply] = MILESTONES[n / 3 - 1];
        apply();
        ui.banner(title, `${n} of ${TOTAL} Ember Shards · ${sub}`);
      } else {
        ui.toast(`Ember Shard ${n} of ${TOTAL}. ${3 - (n % 3)} more for a blessing`);
      }
      saveGame();
    }
  });
}
