import type { Activity } from "../../world/activities.ts";
import type { Point } from "../../world/map.ts";
import { box, beam, slab, triangle } from "./kit.ts";
import type { Shape } from "./kit.ts";
import { FERRY_BERTH, FERRY_LINE_UP, FERRY_OFFING } from "./layout.ts";
import { smoothstep } from "./maths.ts";
import {
  CANVAS,
  INDOORS,
  PAPER,
  TERRACOTTA,
  TERRACOTTA_DARK,
  TIMBER,
  TIMBER_DARK,
  shade,
} from "./palette.ts";

/**
 * The ferry, which comes in when Pikku goes to meet it. It is only ever
 * there for a visit: it arrives, ties up beside the jetty and leaves again.
 */

/** The share of a visit the ferry spends coming in, and the point it leaves. */
const ARRIVES_BY = 0.3;
const LEAVES_FROM = 0.82;

/** How far out the ferry is, from 1 (out of sight) to 0 (tied up). */
export const ferryDistance = (progress: number): number => {
  if (progress < ARRIVES_BY) {
    return 1 - smoothstep(progress / ARRIVES_BY);
  }

  return smoothstep((progress - LEAVES_FROM) / (1 - LEAVES_FROM));
};

export interface Ferry extends Point {
  /** The way its bow points, as an angle on the map. */
  heading: number;
}

/**
 * Where the ferry is when it is so far out, from 0 (tied up) to 1 (as far
 * out as it goes). It comes in on a curve that keeps it off the islets and
 * brings it in line with the jetty, and it backs out the same way, so its
 * bow is always towards the shore.
 */
export const ferryOn = (out: number): Ferry => {
  const near = (1 - out) ** 2;
  const round = 2 * out * (1 - out);
  const far = out ** 2;

  // The way it would be going if it were heading out.
  const outX =
    (1 - out) * (FERRY_LINE_UP.x - FERRY_BERTH.x) +
    out * (FERRY_OFFING.x - FERRY_LINE_UP.x);

  const outY =
    (1 - out) * (FERRY_LINE_UP.y - FERRY_BERTH.y) +
    out * (FERRY_OFFING.y - FERRY_LINE_UP.y);

  return {
    heading: Math.atan2(-outY, -outX),
    x: near * FERRY_BERTH.x + round * FERRY_LINE_UP.x + far * FERRY_OFFING.x,
    y: near * FERRY_BERTH.y + round * FERRY_LINE_UP.y + far * FERRY_OFFING.y,
  };
};

/** Where the ferry is, or null when there is no ferry. */
export const ferryAt = (activity: Activity, now: number): Ferry | null => {
  if (activity.kind !== "greet" || activity.endsAt === null) {
    return null;
  }

  const length = Math.max(1, activity.endsAt - activity.startedAt);

  return ferryOn(ferryDistance((now - activity.startedAt) / length));
};

const LENGTH = 7.4;
const BEAM = 2.5;

/** The shape of the deck from above: a blunt bow and a square stern. */
const outline = (grow: number): (readonly [number, number])[] => {
  const half = (BEAM / 2) * grow;
  const fore = (LENGTH / 2) * grow;

  return [
    [fore, 0],
    [fore * 0.62, half * 0.82],
    [0, half],
    [-fore, half * 0.9],
    [-fore, -half * 0.9],
    [0, -half],
    [fore * 0.62, -half * 0.82],
  ];
};

/**
 * The ferry itself, built along its own length with its bow towards +x and
 * its waterline at height zero.
 */
export const buildFerry = (into: Shape, glass: Shape): void => {
  slab(into, outline(0.86), [-0.4, 0.28], {
    side: TERRACOTTA_DARK,
    top: TERRACOTTA_DARK,
  });
  slab(into, outline(1), [0.28, 0.62], { side: PAPER, top: TIMBER });
  slab(into, outline(1.03), [0.62, 0.72], {
    side: TERRACOTTA,
    top: shade(TIMBER, 1.06),
  });

  // The cabin, with a window down each side, and its roof.
  box(into, [-0.7, 0.72, 0], [3, 1.2, 1.7], { side: CANVAS, top: CANVAS });

  for (const side of [-1, 1]) {
    box(glass, [-0.7, 1.2, side * 0.86], [2.3, 0.46, 0.04], INDOORS);
  }

  box(glass, [0.81, 1.2, 0], [0.04, 0.46, 1.2], INDOORS);
  box(into, [-0.7, 1.92, 0], [3.5, 0.12, 2.1], {
    side: TERRACOTTA_DARK,
    top: TERRACOTTA,
  });

  // A short mast with a pennant, and a bench at the bow.
  beam(into, [-1.6, 2.04, 0], [-1.6, 3.3, 0], 0.08, TIMBER_DARK);
  triangle(into, [-1.6, 3.26, 0], [-1.6, 2.9, 0], [-2.3, 3.06, 0], TERRACOTTA);
  triangle(into, [-1.6, 3.26, 0], [-2.3, 3.06, 0], [-1.6, 2.9, 0], TERRACOTTA);
  box(into, [2.1, 0.72, 0], [0.5, 0.3, 1.3], TIMBER);
};
