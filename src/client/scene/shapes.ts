import type { Point } from "../../world/map.ts";

/** Geometry for laying out the map's scenery. */

const midpoint = (a: Point, b: Point): Point => ({
  x: (a.x + b.x) / 2,
  y: (a.y + b.y) / 2,
});

/** How many straight pieces each corner of a rounded loop is made of. */
const SAMPLES_PER_CORNER = 10;

/**
 * A closed, rounded outline drawn inside the given corners, as a list of
 * points close enough together to look smooth.
 */
export const roundedLoop = (corners: readonly Point[]): Point[] => {
  const loop: Point[] = [];

  for (const [index, corner] of corners.entries()) {
    const previous = corners.at(index - 1);
    const next = corners[(index + 1) % corners.length];

    if (!(previous && next)) {
      continue;
    }

    const from = midpoint(previous, corner);
    const to = midpoint(corner, next);

    for (let step = 0; step < SAMPLES_PER_CORNER; step += 1) {
      const t = step / SAMPLES_PER_CORNER;
      const a = (1 - t) ** 2;
      const b = 2 * (1 - t) * t;
      const c = t ** 2;
      loop.push({
        x: a * from.x + b * corner.x + c * to.x,
        y: a * from.y + b * corner.y + c * to.y,
      });
    }
  }

  return loop;
};

/** Whether a point is inside a closed loop of points. */
export const isInside = (loop: readonly Point[], point: Point): boolean => {
  let inside = false;

  for (const [index, a] of loop.entries()) {
    const b = loop.at(index - 1);

    if (!b) {
      continue;
    }

    const straddles = a.y > point.y !== b.y > point.y;

    if (
      straddles &&
      point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x
    ) {
      inside = !inside;
    }
  }

  return inside;
};

const distanceToSegment = (point: Point, a: Point, b: Point): number => {
  const lengthSquared = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;

  const along =
    lengthSquared === 0
      ? 0
      : ((point.x - a.x) * (b.x - a.x) + (point.y - a.y) * (b.y - a.y)) /
        lengthSquared;

  const t = Math.min(1, Math.max(0, along));

  return Math.hypot(
    point.x - (a.x + (b.x - a.x) * t),
    point.y - (a.y + (b.y - a.y) * t)
  );
};

/** How far a point is from the nearest part of a line through points. */
export const distanceToLine = (
  line: readonly Point[],
  point: Point,
  closed = false
): number => {
  let nearest = Infinity;

  for (const [index, b] of line.entries()) {
    const a = index === 0 && closed ? line.at(-1) : line[index - 1];

    if (a) {
      nearest = Math.min(nearest, distanceToSegment(point, a, b));
    }
  }

  return nearest;
};

/** Whether a point is inside an oval. */
export const isInOval = (
  point: Point,
  centre: Point,
  radiusX: number,
  radiusY: number
): boolean =>
  ((point.x - centre.x) / radiusX) ** 2 +
    ((point.y - centre.y) / radiusY) ** 2 <=
  1;
