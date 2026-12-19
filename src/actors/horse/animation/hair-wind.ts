// Mane and tail hair in the wind: the world's wind pushes it, the run streams it back and makes it flutter.
import { gustAt, wind as worldWind } from '../../../world/wind';
import { hairSwayUniforms } from '../baked-materials';
import type { Horse } from '../horse';
import { GaitFrame } from './gait';

export function blowHair(horse: Horse, gait: GaitFrame, shake: number) {
  const { gaitSpeed, movingBlend, gallopWeight, trotWeight } = gait;
  // mane and tail: the world's wind (and its gusts) pushes the hair downwind, the run streams it back and makes it flutter
  const windDir = worldWind.dir,
    gust = worldWind.strength * (0.35 + gustAt(horse.position.x, horse.position.z) * 1.2);
  const windSide = (windDir.x * Math.cos(horse.yaw) - windDir.y * Math.sin(horse.yaw)) * gust;
  horse.mane.rotation.z =
    Math.sin(horse.animTime * 11) * 0.05 * (trotWeight + gallopWeight) -
    gallopWeight * 0.12 +
    shake * 0.25 +
    Math.sin(horse.animTime * 2.3) * 0.02 * gust -
    windSide * 0.05;
  const forwardX = Math.sin(horse.yaw),
    forwardZ = Math.cos(horse.yaw),
    streamBack = gaitSpeed * 0.011,
    flutter = 0.012 + gaitSpeed * 0.0028 + gust * 0.02;
  hairSwayUniforms.uPush.value.set(
    windDir.x * gust * 0.075 - forwardX * streamBack,
    gaitSpeed * 0.003,
    windDir.y * gust * 0.075 - forwardZ * streamBack,
  );
  hairSwayUniforms.uFlut.value.set(
    forwardZ * flutter + windDir.x * gust * 0.02,
    0.004 * movingBlend,
    -forwardX * flutter + windDir.y * gust * 0.02,
  );
  hairSwayUniforms.uT.value = horse.animTime;
}
