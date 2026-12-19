/** A polyline walked by distance: position and direction at any distance along it. */

import type { WalkPoint } from './route';

export class WalkPath {
  cumulativeLength: number[] = [0];
  constructor(public points: WalkPoint[]) {
    for (let i = 1; i < points.length; i++)
      this.cumulativeLength.push(
        this.cumulativeLength[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]),
      );
  }
  get totalLength() {
    return this.cumulativeLength[this.cumulativeLength.length - 1];
  }
  /** Position (x, z) and unit direction (tangentX, tangentZ) at `distance` metres along the path. */
  pointAt(distance: number) {
    distance = Math.max(0, Math.min(this.totalLength, distance));
    let i = 0;
    while (i < this.points.length - 2 && this.cumulativeLength[i + 1] < distance) i++;
    const [ax, az] = this.points[i],
      [bx, bz] = this.points[i + 1];
    const segmentLength = this.cumulativeLength[i + 1] - this.cumulativeLength[i],
      progress = (distance - this.cumulativeLength[i]) / segmentLength;
    return {
      x: ax + (bx - ax) * progress,
      z: az + (bz - az) * progress,
      tangentX: (bx - ax) / segmentLength,
      tangentZ: (bz - az) / segmentLength,
    };
  }
}
