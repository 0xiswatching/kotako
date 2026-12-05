import { describe, expect, it } from "vitest";

import { nearestOnTracks } from "../../../src/client/scene/ground.ts";
import { PATCH, reachIn } from "../../../src/client/scene/island.ts";
import { HEARTH_AT, SPOTS } from "../../../src/client/scene/layout.ts";
import { lushAt } from "../../../src/client/scene/meadow.ts";
import { cameraFor } from "../../../src/client/scene/sight.ts";
import type { Point } from "../../../src/world/map.ts";

const apart = (one: Point, other: Point): number =>
  Math.hypot(one.x - other.x, one.y - other.y);

describe("the fire at the Leafy Patch", () => {
  it("burns among the leaves, off the tracks, with nothing growing in it", () => {
    expect(reachIn(PATCH, HEARTH_AT)).toBeLessThan(1);
    expect(nearestOnTracks(HEARTH_AT).distance).toBeGreaterThan(8);
    expect(lushAt(HEARTH_AT)).toBeLessThan(0.05);
  });

  it("is ahead of Pikku at the spot Pikku eats from, a few steps off", () => {
    const stop = SPOTS.eat;
    const ahead = stop && apart(stop.at, stop.facing);
    const beyond = stop && apart(HEARTH_AT, stop.facing);
    const away = stop && apart(stop.at, HEARTH_AT);

    expect(away).toBeGreaterThan(10);
    expect(away).toBeLessThan(20);
    expect(beyond).toBeLessThan(ahead ?? 0);
  });

  it("is behind Pikku from where the camera stands, and not in front", () => {
    const stop = SPOTS.eat;
    const camera = stop && cameraFor(stop);
    const toPikku = stop && camera && apart(camera, stop.at);
    const toFire = camera && apart(camera, HEARTH_AT);

    expect(toFire).toBeGreaterThan(toPikku ?? Number.POSITIVE_INFINITY);
  });
});
