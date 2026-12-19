// Snapshot the knight's model on entry (every bone's transform, the Humanoid's smoothing state) and restore it on exit.
import { game } from '../state';
import { beforePhoto } from './state';

/** Every transform under the knight's model, plus the Humanoid's own smoothing state. */
export function snapshotModel() {
  const model = game.player.model;
  beforePhoto.bones = [];
  model.root.traverse((object) =>
    beforePhoto.bones.push({
      object,
      position: object.position.clone(),
      quaternion: object.quaternion.clone(),
      scale: object.scale.clone(),
      visible: object.visible,
    }),
  );
  const modelState: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(model)) {
    if (typeof value === 'number') modelState[key] = value;
    else if (key === 'pose' && value && typeof value === 'object') modelState[key] = { ...(value as object) };
  }
  beforePhoto.modelState = modelState;
  beforePhoto.isPosed = false;
}
export function restoreModel() {
  for (const bone of beforePhoto.bones) {
    bone.object.position.copy(bone.position);
    bone.object.quaternion.copy(bone.quaternion);
    bone.object.scale.copy(bone.scale);
    bone.object.visible = bone.visible;
  }
  const model = game.player.model as unknown as Record<string, unknown>;
  if (beforePhoto.modelState)
    for (const [key, value] of Object.entries(beforePhoto.modelState)) {
      if (key === 'pose') Object.assign(model[key] as object, value as object);
      else model[key] = value;
    }
  beforePhoto.isPosed = false;
}
