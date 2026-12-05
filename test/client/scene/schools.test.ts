import { describe, expect, it } from "vitest";

import { heightAt } from "../../../src/client/scene/ground.ts";
import { onJetty } from "../../../src/client/scene/island.ts";
import { FERRY_BERTH, HAUNTS } from "../../../src/client/scene/layout.ts";
import {
  COVE_SCHOOLS,
  FISH_COUNT,
  FISH_KINDS,
  SCHOOLS,
  swim,
  swimmerAt,
} from "../../../src/client/scene/schools.ts";
import { offIslets, stoneOver } from "../../../src/client/scene/shoreline.ts";
import type { Point } from "../../../src/world/map.ts";

const between = (one: Point, other: Point): number =>
  Math.hypot(one.x - other.x, one.y - other.y);

/** The jetty's planks, end to end, four map units apart. */
const PLANKS = Array.from({ length: 25 }, (_, plank) => onJetty(plank * 4, 0));

/** How long the fish are watched for, and how often, in seconds. */
const WATCHED = 300;
const EVERY = 0.37;

/** What was seen of the fish in all that time. */
interface Seen {
  /** The shallowest and the deepest water any fish was over, in metres. */
  shallowest: number;
  deepest: number;
  /** The least water any fish had under it while it swam, in metres. */
  scraping: number;
  /** The least it had between it and the stone of the shore, in metres. */
  grazing: number;
  /** How near any fish came to the jetty, its berth and the islets. */
  jetty: number;
  berth: number;
  islets: number;
  /** How high the highest leap went, and how steep the steepest was. */
  highest: number;
  steepest: number;
  /** How many times a fish was seen, and how many of them out of the sea. */
  sightings: number;
  leaping: number;
}

const watch = (): Seen => {
  const seen: Seen = {
    berth: Number.POSITIVE_INFINITY,
    deepest: Number.NEGATIVE_INFINITY,
    grazing: Number.POSITIVE_INFINITY,
    highest: Number.NEGATIVE_INFINITY,
    islets: Number.POSITIVE_INFINITY,
    jetty: Number.POSITIVE_INFINITY,
    leaping: 0,
    scraping: Number.POSITIVE_INFINITY,
    shallowest: Number.POSITIVE_INFINITY,
    sightings: 0,
    steepest: 0,
  };

  for (let seconds = 0; seconds < WATCHED; seconds += EVERY) {
    for (const fish of swim(seconds)) {
      const depth = -heightAt(fish.at);
      seen.sightings += 1;
      seen.shallowest = Math.min(seen.shallowest, depth);
      seen.deepest = Math.max(seen.deepest, depth);
      seen.berth = Math.min(seen.berth, between(fish.at, FERRY_BERTH));
      seen.islets = Math.min(seen.islets, offIslets(fish.at));
      seen.highest = Math.max(seen.highest, fish.lift);
      seen.steepest = Math.max(seen.steepest, Math.abs(fish.pitch));

      for (const plank of PLANKS) {
        seen.jetty = Math.min(seen.jetty, between(fish.at, plank));
      }

      if (fish.lift > 0) {
        seen.leaping += 1;
      } else {
        seen.scraping = Math.min(seen.scraping, depth + fish.lift);
        seen.grazing = Math.min(seen.grazing, fish.lift - stoneOver(fish.at));
      }
    }
  }

  return seen;
};

const SEEN = watch();

/** The furthest any fish gets in one frame, over a stretch of time. */
const furthestInAFrame = (seconds: number): number => {
  const frame = 1 / 60;
  let most = 0;
  let before = swim(0);

  for (let at = frame; at < seconds; at += frame) {
    const now = swim(at);

    for (const [index, fish] of now.entries()) {
      most = Math.max(most, between(fish.at, before[index]?.at ?? fish.at));
    }

    before = now;
  }

  return most;
};

describe("the schools of fish", () => {
  it("are of every kind, all round the island", () => {
    expect(new Set(SCHOOLS.map((school) => school.kind))).toStrictEqual(
      new Set(FISH_KINDS)
    );
    expect(SCHOOLS).toHaveLength(16);
    expect(Math.min(...SCHOOLS.map((school) => school.count))).toBe(3);
    expect(Math.max(...SCHOOLS.map((school) => school.count))).toBe(11);
    expect(FISH_COUNT).toBe(117);
  });

  it("swim in the sea, with water under them wherever they go", () => {
    // The deepest of them swims 0.28 m down, and is a few fingers deep.
    expect(SEEN.shallowest).toBeGreaterThan(0.35);
    expect(SEEN.scraping).toBeGreaterThan(0.1);
  });

  it("keep near the shore, and out past the stone that lies along it", () => {
    // The biggest fish is 0.13 m deep in the body, so this is clear water.
    expect(SEEN.grazing).toBeGreaterThan(0.15);
    expect(SEEN.deepest).toBeLessThan(1.8);
  });

  it("keep clear of the jetty, the ferry's berth and the islets", () => {
    expect(SEEN.jetty).toBeGreaterThan(20);
    expect(SEEN.berth).toBeGreaterThan(40);
    expect(SEEN.islets).toBeGreaterThan(40);
  });

  it("are the Cove's own where Pikku sits with them", () => {
    const haunt = HAUNTS.cove ?? { at: { x: 0, y: 0 }, reach: 0 };
    let furthest = 0;

    for (let seconds = 0; seconds < WATCHED; seconds += EVERY) {
      for (const school of COVE_SCHOOLS) {
        for (let index = 0; index < school.count; index += 1) {
          const fish = swimmerAt(school, index, seconds);
          furthest = Math.max(furthest, between(fish.at, haunt.at));
        }
      }
    }

    expect(COVE_SCHOOLS).toHaveLength(2);
    expect(new Set(COVE_SCHOOLS.map((school) => school.kind)).size).toBe(2);
    expect(furthest).toBeLessThanOrEqual(haunt.reach);
  });
});

describe("how the fish get about", () => {
  it("is under the water, but for a leap now and then", () => {
    expect(SEEN.leaping).toBeGreaterThan(0);
    expect(SEEN.leaping / SEEN.sightings).toBeLessThan(0.01);
    expect(SEEN.highest).toBeGreaterThan(0.2);
    expect(SEEN.highest).toBeLessThan(0.4);
  });

  it("is level, and nose up or down only in a leap", () => {
    const level = swim(40).every((fish) => fish.lift > 0 || fish.pitch === 0);

    expect(level).toBeTruthy();
    expect(SEEN.steepest).toBeGreaterThan(0.5);
    expect(SEEN.steepest).toBeLessThan(1.2);
  });

  it("is headed the way each one is going", () => {
    const off = SCHOOLS.flatMap((school) =>
      Array.from({ length: school.count }, (_, index) => {
        const here = swimmerAt(school, index, 40);
        const next = swimmerAt(school, index, 40.05);
        const going = Math.atan2(next.at.y - here.at.y, next.at.x - here.at.x);

        return Math.abs(Math.sin(going - here.heading));
      })
    );

    expect(Math.max(...off)).toBeLessThan(0.12);
  });

  it("is never a jump from one frame to the next", () => {
    // A map unit is 0.2 m: this is under five metres a second.
    expect(furthestInAFrame(120)).toBeLessThan(0.4);
  });

  it("is the same whenever it is asked, from the time alone", () => {
    expect(swim(321.5)).toStrictEqual(swim(321.5));
    expect(swim(321.5)).not.toStrictEqual(swim(322));
  });
});
