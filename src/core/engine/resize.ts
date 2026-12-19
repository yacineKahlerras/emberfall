// Keeps the camera, renderer and post-processing chain matched to the window size.
import { camera, renderer } from './renderer';
import { composer } from './postProcessing';

addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
});
