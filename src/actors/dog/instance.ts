// The one dog in the world: spawning it and updating it each frame.
import { Dog } from './dog';

export let dog: Dog | null = null;
export function spawnDog(x: number, z: number) {
  dog = new Dog(x, z);
  return dog;
}
export function updateDog(dt: number) {
  dog?.update(dt);
}
