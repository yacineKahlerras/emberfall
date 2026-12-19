// Depth of field for photo mode: a bokeh pass inserted into the composer on first use.
import * as THREE from 'three';
import { BokehPass } from 'three/examples/jsm/postprocessing/BokehPass.js';
import { camera, composer, scene } from '../../core/engine';
import { photo } from './state';

// ---------------------------------------------------------------- depth of field (built on first use)
/** Bokeh that leaves sprites, particles and see-through effects out of the depth pass (they would print squares). */
class PhotoBokeh extends BokehPass {
  private hidden: THREE.Object3D[] = [];
  render(
    glRenderer: THREE.WebGLRenderer,
    writeBuffer: THREE.WebGLRenderTarget,
    readBuffer: THREE.WebGLRenderTarget,
    dt: number,
    maskActive: boolean,
  ) {
    this.hidden.length = 0;
    scene.traverseVisible((object) => {
      const material = (object as THREE.Mesh).material as THREE.Material | undefined;
      if (
        (object as THREE.Sprite).isSprite ||
        (object as THREE.Points).isPoints ||
        (object as THREE.Line).isLine ||
        (material && !Array.isArray(material) && material.transparent && !material.depthWrite)
      )
        this.hidden.push(object);
    });
    for (const object of this.hidden) object.visible = false;
    super.render(glRenderer, writeBuffer, readBuffer, dt, maskActive);
    for (const object of this.hidden) object.visible = true;
  }
}
/** internal: read by frame.ts to set the focus distance */
export let bokeh: PhotoBokeh | null = null;
export function setDepthOfField(isOn: boolean) {
  if (isOn && !bokeh) {
    bokeh = new PhotoBokeh(scene, camera, { focus: photo.focusDistance, aperture: 0.0009, maxblur: 0.009 });
    composer.insertPass(bokeh, 1); // right after the scene: blur before shafts, bloom and grade
  }
  if (bokeh) bokeh.enabled = isOn;
}
