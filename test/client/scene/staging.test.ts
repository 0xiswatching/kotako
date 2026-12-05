import { describe, expect, it } from "vitest";

import { heightAt, inlandOf } from "../../../src/client/scene/ground.ts";
import { isOnJetty } from "../../../src/client/scene/island.ts";
import {
  HAUNTS,
  OUTLOOK,
  SEATS,
  SHED,
  CAFE,
  SPOTS,
} from "../../../src/client/scene/layout.ts";
import type { Building } from "../../../src/client/scene/layout.ts";
import { stage } from "../../../src/client/scene/staging.ts";
import type { Activity } from "../../../src/world/activities.ts";
import type { Creature } from "../../../src/world/creature.ts";
import type { Point } from "../../../src/world/map.ts";
import { PLACES, PLACE_IDS, WALK_SPEED } from "../../../src/world/map.ts";

const MINUTES = 60_000;

const creatureDoing = (activity: Activity): Creature => ({
  activity,
  at: activity.startedAt,
  bornAt: 0,
  moodBump: 0,
  needs: { belly: 1, comfort: 1, social: 1, curiosity: 1, rest: 1 },
});

const drinking = creatureDoing({
  endsAt: 3 * MINUTES,
  kind: "drink",
  placeId: "soak",
  startedAt: 0,
});

/** How long the walk from a place over to a spot takes, in milliseconds. */
const walkOver = (from: Point, to: Point): number =>
  (Math.hypot(to.x - from.x, to.y - from.y) / WALK_SPEED) * 1000;

/** Whether a point is inside a building's walls. */
const isIn = (building: Building, point: Point): boolean => {
  const dx = point.x - building.at.x;
  const dy = point.y - building.at.y;
  const forward = dx * building.front.x + dy * building.front.y;
  const across = -dx * building.front.y + dy * building.front.x;

  return (
    Math.abs(forward) < building.depth / 2 &&
    Math.abs(across) < building.width / 2
  );
};

describe("staging Pikku in the scene", () => {
  it("walks along the track, facing the way it goes", () => {
    const walking = creatureDoing({
      endsAt: 60_000,
      kind: "walking",
      placeId: "soak",
      route: ["soak", "cafe"],
      startedAt: 0,
    });

    const staged = stage(walking, 30_000);

    expect(staged.stance).toBe("walking");
    expect(staged.at.x).toBeGreaterThan(PLACES.soak.x);
    expect(staged.at.x).toBeLessThan(PLACES.cafe.x);
    expect(Math.cos(staged.heading)).toBeGreaterThan(0.8);
  });

  it("stands at the place, looking at what the place is for", () => {
    const idling = creatureDoing({
      endsAt: null,
      kind: "idle",
      placeId: "soak",
      startedAt: 0,
    });

    const staged = stage(idling, 5000);

    expect(staged.at).toStrictEqual(PLACES.soak);
    expect(staged.stance).toBe("standing");
    expect(Math.sin(staged.heading)).toBeGreaterThan(0.9);
    expect(OUTLOOK.soak.y).toBeGreaterThan(PLACES.soak.y);
  });

  it("walks over to the water at a walking pace, then drinks facing it", () => {
    const spot = SPOTS.drink?.at ?? PLACES.soak;
    const travel = walkOver(PLACES.soak, spot);

    const setting = stage(drinking, travel / 2);
    const settled = stage(drinking, travel + 1);

    expect(setting.stance).toBe("walking");
    expect(setting.at.y).toBeGreaterThan(PLACES.soak.y);
    expect(setting.at.y).toBeLessThan(spot.y);
    expect(settled).toMatchObject({ at: spot, stance: "standing" });
    expect(Math.sin(settled.heading)).toBeGreaterThan(0.8);
  });

  it("walks back to the place before the drink is over", () => {
    const spot = SPOTS.drink?.at ?? PLACES.soak;
    const travel = walkOver(PLACES.soak, spot);

    const leaving = stage(drinking, 3 * MINUTES - travel / 2);

    expect(leaving.stance).toBe("walking");
    expect(leaving.at.y).toBeLessThan(spot.y);
    expect(Math.sin(leaving.heading)).toBeLessThan(-0.8);
  });

  it("goes over to the animals and sits facing them", () => {
    const watching = creatureDoing({
      endsAt: 5 * MINUTES,
      kind: "watching",
      placeId: "soak",
      startedAt: 0,
    });

    const haunt = HAUNTS.soak ?? { at: PLACES.soak, from: PLACES.soak };
    const sat = stage(watching, 2 * MINUTES);

    const towards = Math.atan2(
      haunt.at.y - haunt.from.y,
      haunt.at.x - haunt.from.x
    );

    expect(stage(watching, 1000).stance).toBe("walking");
    expect(sat).toMatchObject({ at: haunt.from, stance: "standing" });
    expect(Math.cos(sat.heading - towards)).toBeCloseTo(1);
    expect(stage(watching, 5 * MINUTES - 1000).stance).toBe("walking");
  });

  it("stays put to watch where there is nothing to go over to", () => {
    const watching = creatureDoing({
      endsAt: 5 * MINUTES,
      kind: "watching",
      placeId: "jetty",
      startedAt: 0,
    });

    expect(stage(watching, 2 * MINUTES).at).toStrictEqual(PLACES.jetty);
  });

  it("goes over to the Cafe's table to wait, and sits facing it", () => {
    const waiting = creatureDoing({
      endsAt: 5 * MINUTES,
      kind: "waiting",
      placeId: "cafe",
      startedAt: 0,
    });

    const seat = SEATS.cafe;
    const sat = stage(waiting, 2 * MINUTES);

    const towards = Math.atan2(
      seat.facing.y - seat.at.y,
      seat.facing.x - seat.at.x
    );

    expect(stage(waiting, 1000).stance).toBe("walking");
    expect(sat).toMatchObject({ at: seat.at, stance: "standing" });
    expect(Math.cos(sat.heading - towards)).toBeCloseTo(1);
    expect(stage(waiting, 5 * MINUTES - 1000).stance).toBe("walking");
  });

  it("waits at the seat of whichever place it is at", () => {
    const sat = PLACE_IDS.map((placeId) => {
      const waiting = creatureDoing({
        endsAt: 10 * MINUTES,
        kind: "waiting",
        placeId,
        startedAt: 0,
      });

      return stage(waiting, 5 * MINUTES).at;
    });

    expect(sat).toStrictEqual(PLACE_IDS.map((id) => SEATS[id].at));
  });

  it("comes in under cover when it rains, and sits down there", () => {
    const idle = creatureDoing({
      endsAt: null,
      kind: "idle",
      placeId: "lookout",
      startedAt: 0,
    });

    const dry = stage(idle, 5 * MINUTES);
    const wet = stage(idle, 5 * MINUTES, true);

    expect(dry).toMatchObject({ at: PLACES.lookout, stance: "standing" });
    expect(stage(idle, 1000, true).stance).toBe("walking");
    expect(wet).toMatchObject({ at: SEATS.lookout.at, stance: "sat" });
  });

  it("sits under every cover there is, and stays out where there is none", () => {
    const sat = PLACE_IDS.filter((placeId) => {
      const idle = creatureDoing({
        endsAt: null,
        kind: "idle",
        placeId,
        startedAt: 0,
      });

      const staged = stage(idle, 5 * MINUTES, true);

      return staged.stance === "sat" && staged.at === SEATS[placeId].at;
    });

    const out = PLACE_IDS.filter((placeId) => {
      const idle = creatureDoing({
        endsAt: null,
        kind: "idle",
        placeId,
        startedAt: 0,
      });

      return stage(idle, 5 * MINUTES, true).at === PLACES[placeId];
    });

    expect(sat).toStrictEqual(PLACE_IDS.filter((id) => SEATS[id].covered));
    expect(out).toStrictEqual(PLACE_IDS.filter((id) => !SEATS[id].covered));
  });

  it("looks at the view and hears the radio from under cover in the rain", () => {
    const gazing = creatureDoing({
      endsAt: 10 * MINUTES,
      kind: "gaze",
      placeId: "lookout",
      startedAt: 0,
    });

    const listening = creatureDoing({
      endsAt: 10 * MINUTES,
      kind: "listen",
      placeId: "cafe",
      startedAt: 0,
    });

    expect(stage(gazing, 5 * MINUTES).at).toStrictEqual(SPOTS.gaze?.at);
    expect(stage(gazing, 5 * MINUTES, true)).toMatchObject({
      at: SEATS.lookout.at,
      stance: "sat",
    });
    expect(stage(gazing, 10 * MINUTES - 1000, true).stance).toBe("walking");
    expect(stage(listening, 5 * MINUTES, true)).toMatchObject({
      at: SEATS.cafe.at,
      stance: "sat",
    });
  });

  it("leaves the rest of what Pikku does where it is done, rain or no rain", () => {
    const moved = (
      [
        ["drink", "soak"],
        ["eat", "patch"],
        ["paddle", "cove"],
        ["greet", "jetty"],
        ["tinker", "shed"],
        ["inspecting", "lookout"],
        ["watching", "soak"],
        ["waiting", "cafe"],
        ["sleeping", "hollow"],
      ] as const
    ).filter(([kind, placeId]) => {
      const doing = creatureDoing({
        endsAt: 30 * MINUTES,
        kind,
        placeId,
        startedAt: 0,
      });

      const dry = stage(doing, 15 * MINUTES);
      const wet = stage(doing, 15 * MINUTES, true);

      return dry.at !== wet.at || dry.stance !== wet.stance;
    });

    expect(moved).toStrictEqual([]);
  });

  it("curls up on the bed to sleep", () => {
    const sleeping = creatureDoing({
      endsAt: 8 * 60 * MINUTES,
      kind: "sleeping",
      placeId: "hollow",
      startedAt: 0,
    });

    const staged = stage(sleeping, 60 * MINUTES);

    expect(staged.stance).toBe("curled");
    expect(staged.at).toStrictEqual(SPOTS.sleeping?.at);
  });

  it("never spends more than a third of a short task getting there", () => {
    const brief = creatureDoing({
      endsAt: 9000,
      kind: "paddle",
      placeId: "cove",
      startedAt: 0,
    });

    expect(stage(brief, 3001).at).toStrictEqual(SPOTS.paddle?.at);
    expect(stage(brief, 5999).stance).toBe("standing");
  });
});

describe("the spots Pikku steps over to", () => {
  it("are on dry ground, except the two that are out over the water", () => {
    const wet = Object.entries(SPOTS)
      .filter(([, spot]) => heightAt(spot.at) < 0.3)
      .map(([kind]) => kind);

    expect(wet).toStrictEqual(["greet", "paddle"]);
  });

  it("put Pikku on the jetty to meet the ferry, and in the shallows to paddle", () => {
    const greet = SPOTS.greet?.at ?? PLACES.jetty;
    const paddle = SPOTS.paddle?.at ?? PLACES.cove;

    expect(isOnJetty(greet)).toBeTruthy();
    expect(inlandOf(paddle)).toBeLessThan(0);
    expect(heightAt(paddle)).toBeGreaterThan(-0.7);
  });

  it("are all outside the walls of the Cafe", () => {
    const inside = Object.entries(SPOTS)
      .filter(([, spot]) => isIn(CAFE, spot.at))
      .map(([kind]) => kind);

    expect(inside).toStrictEqual([]);
  });

  it("put Pikku just inside the open front of the Shed to make things", () => {
    const making = SPOTS.making?.at ?? PLACES.shed;

    expect(isIn(SHED, making)).toBeTruthy();
    expect(isIn(SHED, PLACES.shed)).toBeFalsy();
  });
});
