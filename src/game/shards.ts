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
import { frontierSpots } from '../world/frontier';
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
const SHARD_COUNT = 12;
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
      game.player.cooldownMultiplier *= 0.85;
    },
  ],
];

/** A high, reachable lookout on the mountain flank in direction `a` (radians). */
function findLookout(angle: number) {
  const dirX = Math.sin(angle),
    dirZ = Math.cos(angle);
  const edgeDist = edgeRadius(dirX * 200, dirZ * 200);
  for (let dist = edgeDist - 80; dist < edgeDist; dist += 1) {
    const x = dirX * dist,
      z = dirZ * dist;
    if (heightAt(x, z) > 7) return new THREE.Vector3(x, heightAt(x, z), z);
  }
  return new THREE.Vector3(
    dirX * (edgeDist - 60),
    heightAt(dirX * (edgeDist - 60), dirZ * (edgeDist - 60)),
    dirZ * (edgeDist - 60),
  );
}
const groundPoint = (x: number, z: number) => new THREE.Vector3(x, heightAt(x, z), z);

function shardSpots(): THREE.Vector3[] {
  return [
    frontierSpots.ruinsLedge ? frontierSpots.ruinsLedge.clone() : groundPoint(-236, -46), // up the Old Watch stair
    groundPoint(STONES.x, STONES.z + 13.5), // at the foot of the northernmost stone... of nine
    chapelAltar.clone().add(new THREE.Vector3(-1.2, 0, -3.6)), // beside the Hollow King's altar
    new THREE.Vector3(8.5, 0, -438.5), // among the bones of the barrow's ossuary
    groundPoint(POI.glade.x + 7, POI.glade.z + 5), // by the Whispering Woods glade
    groundPoint(POI.thornShrine.x - 9, POI.thornShrine.z + 6), // near Thornwood's altar
    groundPoint(FOREST_S.x + 14, FOREST_S.z - 12), // Bramblewood
    groundPoint(PINES_W.x - 14, PINES_W.z + 10), // the Dark Pines
    groundPoint(HAMLET.x + 20, HAMLET.z - 14), // behind Millbrook's windmill
    groundPoint(LAKE.x + LAKE.r * 1.12, LAKE.z + 6), // on Mirrormere's far shore
    groundPoint(BANDITS.x - 34, BANDITS.z + 8), // behind the Redcap stockade
    findLookout(Math.PI * 0.82), // a mountain lookout above the castle cliffs
  ]
    .slice(0, SHARD_COUNT)
    .map((spot) => (spot.y < -5 ? groundPoint(CASTLE.x, CASTLE.z + 60) : spot));
}

function buildShardMesh() {
  const group = new THREE.Group();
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
  group.add(core, shell, halo);
  return group;
}

export function buildShards() {
  shardSpots().forEach((spot) => {
    const mesh = buildShardMesh();
    mesh.position.copy(spot).setY(spot.y + 1.2);
    scene.add(mesh);
    cullable(mesh, 160);
    shards.push({ pos: spot, mesh, taken: false });
  });
}

/** Mark already-found shards after loading a save (no rewards re-applied: stats were saved). */
export function restoreShards() {
  shards.forEach((shard, i) => {
    if (quest.shards & (1 << i)) {
      shard.taken = true;
      shard.mesh.visible = false;
    }
  });
}

let elapsed = 0;
export function updateShards(dt: number) {
  elapsed += dt;
  const player = game.player;
  if (!player?.alive) return;
  shards.forEach((shard, i) => {
    if (shard.taken) return;
    shard.mesh.rotation.y += dt * 1.4;
    shard.mesh.children[0].position.y = shard.mesh.children[1].position.y = Math.sin(elapsed * 2 + i) * 0.12;
    const distance = shard.pos.distanceTo(player.position);
    if (distance < 30 && Math.random() < dt * 3)
      fx.ember(
        shard.mesh.position
          .clone()
          .add(new THREE.Vector3((Math.random() - 0.5) * 0.6, -0.3, (Math.random() - 0.5) * 0.6)),
      );
    if (distance < 1.7) {
      shard.taken = true;
      shard.mesh.visible = false;
      quest.shards |= 1 << i;
      const foundCount = shards.filter((other) => other.taken).length;
      shockwave(shard.pos, 4, new THREE.Color(4, 1.8, 0.5));
      fx.burst(shard.mesh.position.clone(), new THREE.Color(5, 2.2, 0.6), 40, 5, 0.16);
      music.stinger('shrine');
      sfx.shard();
      if (foundCount % 3 === 0) {
        const [title, sub, apply] = MILESTONES[foundCount / 3 - 1];
        apply();
        ui.banner(title, `${foundCount} of ${SHARD_COUNT} Ember Shards · ${sub}`);
      } else {
        ui.toast(`Ember Shard ${foundCount} of ${SHARD_COUNT}. ${3 - (foundCount % 3)} more for a blessing`);
      }
      saveGame();
    }
  });
}
