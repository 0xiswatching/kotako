import type { Activity } from "../../world/activities.ts";
import type { Point } from "../../world/map.ts";
import { blob, triangle } from "./kit.ts";
import type { Form } from "./kit.ts";
import { FERRY_BERTH, FERRY_LINE_UP, FERRY_OFFING } from "./layout.ts";
import { smoothstep } from "./maths.ts";
import {
  EYE,
  TURTLE_BELLY,
  TURTLE_SHELL,
  TURTLE_SKIN,
  vary,
} from "./palette.ts";

/**
 * The turtle, which comes through the Pass when Kotako goes to watch it go
 * by. The picture has it move as the island's ferry did, whose names it
 * keeps: it glides in, hangs a while off the end of the spur, turns
 * about and goes out again.
 */

/** The share of a visit the ferry spends coming in, and the point it leaves. */
const ARRIVES_BY = 0.3;
const LEAVES_FROM = 0.76;

/**
 * Leaving has three parts, given here as shares of the time it takes. The
 * ferry backs off its berth until it is clear of the spur, swings round,
 * and goes out bow first. It begins to swing before it has stopped backing
 * and is going ahead before the swing is done, so the three run together.
 */
const BACKED_OFF_BY = 0.26;
const SWINGS_FROM = 0.14;
const SWUNG_BY = 0.46;
const AHEAD_FROM = 0.34;

/** How far out it backs before it swings, as a share of the way out. */
const SWINGS_AT = 0.16;

/** The share of its way out it spends getting up to speed. */
const GATHERS_WAY = 0.2;

/** Slow away and then steady, from 0 to 1 as `share` goes from 0 to 1. */
const underWay = (share: number): number => {
  const steady = 1 - GATHERS_WAY / 2;

  return share < GATHERS_WAY
    ? share ** 2 / (2 * GATHERS_WAY) / steady
    : (share - GATHERS_WAY / 2) / steady;
};

/** How much of its leaving the ferry has done, from 0 to 1. */
const leavingAt = (progress: number): number =>
  Math.min(1, Math.max(0, (progress - LEAVES_FROM) / (1 - LEAVES_FROM)));

/** How far out the ferry is, from 1 (out of sight) to 0 (tied up). */
export const ferryDistance = (progress: number): number => {
  if (progress < ARRIVES_BY) {
    return 1 - smoothstep(progress / ARRIVES_BY);
  }

  const leaving = leavingAt(progress);

  if (leaving < AHEAD_FROM) {
    return SWINGS_AT * smoothstep(leaving / BACKED_OFF_BY);
  }

  return (
    SWINGS_AT +
    (1 - SWINGS_AT) * underWay((leaving - AHEAD_FROM) / (1 - AHEAD_FROM))
  );
};

export interface Ferry extends Point {
  /** The way its bow points, as an angle on the map. */
  heading: number;
}

/**
 * Where the ferry is when it is so far out, from 0 (tied up) to 1 (as far
 * out as it goes), and the way it points coming in. It comes in on a curve
 * that keeps it off the islets and brings it in line with the spur, and it
 * goes out the same way.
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

/**
 * Where the ferry is and the way it points, so far through a visit, from 0
 * to 1. Coming in and tied up, its bow is towards the shore. Leaving, it
 * backs away like that, and then swings its bow round to the open sea. It
 * swings the way the course out bends, so the turn runs on into the course.
 */
export const ferryThrough = (progress: number): Ferry => {
  const comingIn = ferryOn(ferryDistance(progress));
  const leaving = leavingAt(progress);

  const swung = smoothstep((leaving - SWINGS_FROM) / (SWUNG_BY - SWINGS_FROM));

  return { ...comingIn, heading: comingIn.heading + Math.PI * swung };
};

/** Where the ferry is, or null when there is no ferry. */
export const ferryAt = (activity: Activity, now: number): Ferry | null => {
  if (activity.kind !== "greet" || activity.endsAt === null) {
    return null;
  }

  const length = Math.max(1, activity.endsAt - activity.startedAt);

  return ferryThrough((now - activity.startedAt) / length);
};

/** How long the turtle is from its nose to its tail, in metres. */
export const FERRY_LENGTH = 3.4;
const LENGTH = FERRY_LENGTH;

/** How far out each of its long front flippers reaches. */
const FLIPPER = 1.75;

/** A flat piece of it, seen from above and from below. */
const fin = (
  into: Form,
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  c: readonly [number, number, number]
): void => {
  triangle(into, a, b, c, TURTLE_SKIN);
  triangle(into, a, c, b, TURTLE_BELLY);
};

/**
 * The turtle itself, built along its own length with its head towards +x
 * and swimming at height zero. The eyes go in a form of their own, since
 * they catch the light where the rest of it does not. The picture still
 * calls it the ferry, which is what came in here on the island (see
 * `drawn.ts`).
 */
export const buildFerry = (into: Form, eyes: Form): void => {
  const half = LENGTH / 2;

  // The shell: domed above, and flat and pale underneath.
  blob(into, [-0.15, 0.08, 0], {
    colour: (roll) => vary(TURTLE_SHELL, roll, 0.12),
    radius: [half * 0.66, 0.36, half * 0.52],
    roughness: 0.03,
    seed: 71,
  });
  blob(into, [-0.15, -0.1, 0], {
    colour: () => TURTLE_BELLY,
    radius: [half * 0.6, 0.16, half * 0.45],
    roughness: 0,
    seed: 72,
  });

  // The head, out in front on a short neck.
  blob(into, [half - 0.3, 0.06, 0], {
    colour: (roll) => vary(TURTLE_SKIN, roll, 0.06),
    radius: [0.3, 0.2, 0.22],
    roughness: 0.02,
    seed: 73,
  });

  for (const side of [-1, 1]) {
    blob(eyes, [half - 0.2, 0.12, side * 0.19], {
      colour: () => EYE,
      radius: [0.05, 0.05, 0.035],
      roughness: 0,
      seed: 74,
    });
    // A long flipper at each shoulder, swept back, and a short one behind.
    fin(
      into,
      [0.75, 0, side * 0.55],
      [0.2, 0, side * 0.7],
      [-0.35, -0.12, side * FLIPPER]
    );
    fin(
      into,
      [-0.95, 0, side * 0.5],
      [-1.2, 0, side * 0.3],
      [-1.5, -0.06, side * 0.85]
    );
  }

  // A stub of a tail.
  fin(into, [-1.2, 0, 0.12], [-1.2, 0, -0.12], [-half, -0.04, 0]);
};
