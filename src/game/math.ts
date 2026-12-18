export interface Point {
  x: number;
  y: number;
}

/** Keeps a number within `[min, max]`. */
export function limitToRange(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/** Returns a random integer in the half-open range `[min, max)`. */
export function getRandomInt(min: number, max: number): number {
  return Math.floor(min + (max - min) * Math.random());
}

/**
 * Blends linearly from `start` (`progress = 0`) to `end` (`progress = 1`).
 * A `progress` of `0.5` returns the exact midpoint.
 */
export function interpolateBetween(
  start: number,
  end: number,
  progress: number,
): number {
  return start + (end - start) * progress;
}

/** Rotates `point` around `pivot` by `angleRad` radians. */
export function rotatePointAround(
  point: Point,
  pivot: Point,
  angleRad: number,
): Point {
  if (angleRad === 0) return point;
  const dx = point.x - pivot.x;
  const dy = point.y - pivot.y;
  const cosAngle = Math.cos(angleRad);
  const sinAngle = Math.sin(angleRad);
  return {
    x: pivot.x + dx * cosAngle - dy * sinAngle,
    y: pivot.y + dx * sinAngle + dy * cosAngle,
  };
}
