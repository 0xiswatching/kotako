import type { ActivityKind } from "../../world/activities.ts";
import type { Creature } from "../../world/creature.ts";
import { poseAt } from "../../world/creature.ts";
import type { Point } from "../../world/map.ts";
import { smoothstep } from "./colours.ts";

/**
 * Where to draw Pikku. The world only knows which place Pikku is at; the map
 * adds a little staging on top, so Pikku steps down to the water to paddle
 * and curls up in the nest to sleep. None of this changes the world.
 */

export type Stance = "walking" | "standing" | "curled";

export interface Staged extends Point {
  /** Which way Pikku faces: 1 is right, -1 is left. */
  facing: 1 | -1;
  stance: Stance;
  kind: ActivityKind;
}

/** The spot on the map where some activities happen, away from the track. */
export const SPOTS: Readonly<Partial<Record<ActivityKind, Point>>> = {
  drink: { x: 507, y: 402 },
  eat: { x: 384, y: 206 },
  greet: { x: 890, y: 607 },
  nap: { x: 198, y: 300 },
  paddle: { x: 300, y: 590 },
  sleeping: { x: 198, y: 300 },
};

/** How long Pikku takes to step over to a spot, and back again. */
export const SETTLE_MS = 1600;

const RESTFUL: ReadonlySet<ActivityKind> = new Set(["nap", "sleeping"]);

export const stage = (creature: Creature, at: number): Staged => {
  const { activity } = creature;
  const { kind } = activity;
  const pose = poseAt(creature, at);
  const spot = SPOTS[kind];

  if (pose.moving) {
    return { ...pose, kind, stance: "walking" };
  }
  if (!spot) {
    return { facing: 1, kind, stance: "standing", x: pose.x, y: pose.y };
  }

  const sinceStart = at - activity.startedAt;
  const untilEnd = activity.endsAt === null ? Infinity : activity.endsAt - at;
  const settled = smoothstep(Math.min(sinceStart, untilEnd) / SETTLE_MS);
  const leaving = untilEnd < sinceStart;
  const towards = leaving ? pose.x - spot.x : spot.x - pose.x;
  const resting: Stance = RESTFUL.has(kind) ? "curled" : "standing";

  return {
    facing: towards < 0 ? -1 : 1,
    kind,
    stance: settled < 1 ? "walking" : resting,
    x: pose.x + (spot.x - pose.x) * settled,
    y: pose.y + (spot.y - pose.y) * settled,
  };
};
