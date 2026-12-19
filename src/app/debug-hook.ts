// window.game: the debug hook automated tests use to teleport, spawn enemies, set the time and weather, and read
// back game state. Its keys are relied on by test scripts, so keep them stable.
import { camera, grade, bloom, scene, renderer, sun, composer } from '../core/engine';
import { range } from '../core/math';
import { dog } from '../actors/dog';
import { horseDebug } from '../actors/horse';
import { spawnEnemy } from '../actors/enemies';
import { forceWeather, weather } from '../world/weather';
import { daylight, setTimeOfDay, GOLDEN_HOUR } from '../world/atmosphere';
import { reactiveDebug } from '../world/reactive';
import { secrets } from '../game/secrets';
import { shards } from '../game/shards';
import { propsDebug } from '../game/breakables';
import { game } from '../game/state';
import { quest } from '../game/story';
import { snapCamera, cameraState } from '../game/camera';
import { progress } from '../game/progress';
import { saveGame } from '../game/save';
import { debugView } from './debug-view';

// Debug hook for automated testing.
export function installDebugHook() {
  (window as unknown as Record<string, unknown>).game = {
    /** Debug: park the camera at (x,y,z) looking at (tx,ty,tz); call with no args to release. */
    view(x?: number, y?: number, z?: number, tx = 0, ty = 0, tz = 0) {
      debugView.on = x !== undefined;
      if (debugView.on) {
        camera.position.set(x!, y!, z!);
        camera.lookAt(tx, ty, tz);
      }
    },
    game,
    quest,
    cam: cameraState,
    engine: { bloom, scene, renderer, sun, grade, camera, composer },
    get dog() {
      return dog;
    },
    horse: horseDebug,
    props: propsDebug,
    reactive: reactiveDebug,
    day: daylight,
    setTime: setTimeOfDay,
    golden: () => setTimeOfDay(GOLDEN_HOUR),
    get secrets() {
      return secrets.map((secret) => [Math.round(secret.pos.x), Math.round(secret.pos.z), secret.kind, secret.found]);
    },
    weather,
    forceWeather,
    progress,
    save: saveGame,
    get mode() {
      return game.mode;
    },
    get player() {
      const player = game.player;
      return {
        x: player.position.x,
        y: player.position.y,
        z: player.position.z,
        hp: player.hp,
        alive: player.alive,
        attacking: player.attacking,
      };
    },
    shards: () =>
      shards.map((shard) => [+shard.pos.x.toFixed(1), +shard.pos.y.toFixed(1), +shard.pos.z.toFixed(1), shard.taken]),
    enemies: () =>
      game.enemies.map((enemy) => ({
        kind: enemy.kind,
        state: enemy.state,
        hp: Math.round(enemy.hp),
        x: Math.round(enemy.position.x),
        z: Math.round(enemy.position.z),
      })),
    teleport(x: number, z: number, yaw = Math.PI) {
      game.player.teleport(x, z, yaw);
      cameraState.yaw = yaw;
      snapCamera();
    },
    setQuest(stage: number) {
      quest.stage = stage;
    },
    spawn: (kind: Parameters<typeof spawnEnemy>[0], x: number, z: number, opts = {}) => spawnEnemy(kind, x, z, opts),
    rand: range,
  };
}
