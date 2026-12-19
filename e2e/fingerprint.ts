// Counts what the scene is made of (objects by type, vertices, where things stand), so a refactor that changes
// the world shows up.
import type { Page } from '@playwright/test';

export interface SceneFingerprint {
  objectsByType: Record<string, number>;
  /** Vertices of each geometry once (instanced meshes counted once, not per instance). */
  vertices: number;
  /** Instances drawn by instanced meshes. */
  instances: number;
  /** Rounded sum of the world x and z of every mesh: catches things that moved. */
  positionSum: number;
  /** Rounded sum of the x and z of every instance in static instanced meshes (trees, rocks...). */
  staticInstancePositionSum: number;
}

const DYNAMIC_DRAW_USAGE = 35048; // THREE.DynamicDrawUsage: instances rewritten every frame (particles, critters)

export function readSceneFingerprint(page: Page): Promise<SceneFingerprint> {
  return page.evaluate((dynamicDrawUsage) => {
    type Node = {
      type: string;
      isMesh?: boolean;
      isInstancedMesh?: boolean;
      count?: number;
      instanceMatrix?: { array: ArrayLike<number>; usage: number };
      geometry?: { attributes?: { position?: { count: number } } };
      matrixWorld: { elements: number[] };
      traverse(visit: (node: Node) => void): void;
    };
    const scene = window.game.engine.scene as Node;
    const fingerprint = {
      objectsByType: {} as Record<string, number>,
      vertices: 0,
      instances: 0,
      positionSum: 0,
      staticInstancePositionSum: 0,
    };
    scene.traverse((node) => {
      fingerprint.objectsByType[node.type] = (fingerprint.objectsByType[node.type] ?? 0) + 1;
      if (!node.isMesh && node.type !== 'Points' && node.type !== 'LineSegments' && node.type !== 'Line') return;
      fingerprint.vertices += node.geometry?.attributes?.position?.count ?? 0;
      fingerprint.positionSum += node.matrixWorld.elements[12] + node.matrixWorld.elements[14];
      if (!node.isInstancedMesh || !node.instanceMatrix) return;
      fingerprint.instances += node.count ?? 0;
      if (node.instanceMatrix.usage === dynamicDrawUsage) return;
      const matrices = node.instanceMatrix.array;
      for (let i = 0; i < (node.count ?? 0); i++)
        fingerprint.staticInstancePositionSum += matrices[i * 16 + 12] + matrices[i * 16 + 14];
    });
    fingerprint.positionSum = Math.round(fingerprint.positionSum);
    fingerprint.staticInstancePositionSum = Math.round(fingerprint.staticInstancePositionSum);
    return fingerprint;
  }, DYNAMIC_DRAW_USAGE);
}
