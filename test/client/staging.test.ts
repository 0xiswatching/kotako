import { describe, expect, it } from "vitest";

import { SETTLE_MS, SPOTS, stage } from "../../src/client/map/staging.ts";
import type { Activity } from "../../src/world/activities.ts";
import type { Creature } from "../../src/world/creature.ts";
import { PLACES } from "../../src/world/map.ts";

const creatureDoing = (activity: Activity): Creature => ({
  activity,
  at: activity.startedAt,
  bornAt: 0,
  moodBump: 0,
  needs: { belly: 1, comfort: 1, company: 1, curiosity: 1, rest: 1 },
});

const paddling = creatureDoing({
  endsAt: 30_000,
  kind: "paddle",
  placeId: "cove",
  startedAt: 0,
});

describe("staging Pikku on the map", () => {
  it("hops along the track while walking", () => {
    const walking = creatureDoing({
      endsAt: 20_000,
      kind: "walking",
      placeId: "hollow",
      route: ["hollow", "patch"],
      startedAt: 0,
    });

    const staged = stage(walking, 10_000);

    expect(staged.stance).toBe("walking");
    expect(staged.x).toBeGreaterThan(PLACES.hollow.x);
    expect(staged.x).toBeLessThan(PLACES.patch.x);
  });

  it("stands at the place when there is nowhere special to be", () => {
    const tinkering = creatureDoing({
      endsAt: 30_000,
      kind: "tinker",
      placeId: "shed",
      startedAt: 0,
    });

    const staged = stage(tinkering, 10_000);

    expect(staged).toMatchObject({
      stance: "standing",
      x: PLACES.shed.x,
      y: PLACES.shed.y,
    });
  });

  it("starts at the place, then steps down to the water to paddle", () => {
    const start = stage(paddling, 0);
    const settled = stage(paddling, SETTLE_MS);

    expect(start).toMatchObject({ x: PLACES.cove.x, y: PLACES.cove.y });
    expect(settled).toMatchObject({ ...SPOTS.paddle, stance: "standing" });
  });

  it("hops on the way over and on the way back", () => {
    expect(stage(paddling, SETTLE_MS / 2).stance).toBe("walking");
    expect(stage(paddling, 30_000 - SETTLE_MS / 2).stance).toBe("walking");
  });

  it("is back at the place by the time it finishes", () => {
    const staged = stage(paddling, 30_000);

    expect(staged).toMatchObject({ x: PLACES.cove.x, y: PLACES.cove.y });
  });

  it("curls up in the nest to sleep", () => {
    const asleep = creatureDoing({
      endsAt: 600_000,
      kind: "sleeping",
      placeId: "hollow",
      startedAt: 0,
    });

    expect(stage(asleep, 300_000)).toMatchObject({
      ...SPOTS.sleeping,
      stance: "curled",
    });
  });
});
