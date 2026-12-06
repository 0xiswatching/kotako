import { describe, expect, it } from "bun:test";

import { TIDE_REACH, heightAt } from "../../../src/client/scene/ground.ts";
import { createForm } from "../../../src/client/scene/kit.ts";
import {
  LANDMARK_STANDS,
  ROCK_POOLS_AT,
  SPOTS,
  hauntAt,
  offStands,
} from "../../../src/client/scene/layout.ts";
import { ROCK_WET } from "../../../src/client/scene/palette.ts";
import { ledge } from "../../../src/client/scene/props.ts";
import { ROCKS } from "../../../src/client/scene/rock-pools.ts";
import { LANDMARKS } from "../../../src/world/landmarks.ts";
import type { Point } from "../../../src/world/map.ts";

const apart = (one: Point, other: Point): number =>
  Math.hypot(one.x - other.x, one.y - other.y);

/** How high the sea stands when the pools are only just out of it. */
const UNCOVERED_AT = (LANDMARKS.pools.uncoveredBelow ?? 0) * TIDE_REACH;

describe("the rock pools", () => {
  it("are under the sea at the middle of the tide, every one of them", () => {
    for (const rock of ROCKS) {
      expect(rock.top).toBeLessThan(-0.1);
      expect(heightAt(rock.at)).toBeLessThan(rock.top + 0.001);
    }
  });

  it("stand out of the sea by the time Pikku can walk down to them", () => {
    const [biggest] = ROCKS;
    const showing = ROCKS.filter((rock) => rock.top > UNCOVERED_AT);

    expect(biggest?.top).toBeGreaterThan(UNCOVERED_AT + 0.05);
    expect(showing.length).toBeGreaterThanOrEqual(3);
    expect(ROCKS.every((rock) => rock.top > -TIDE_REACH)).toBeTruthy();
  });

  it("lie a step or two from where Pikku stands, and not under Pikku", () => {
    const stand = LANDMARK_STANDS.pools.at;

    expect(apart(ROCKS[0]?.at ?? stand, ROCK_POOLS_AT)).toBeLessThan(0.001);

    for (const rock of ROCKS) {
      const reach = (rock.radius * 1.5) / 0.2;

      expect(apart(rock.at, stand)).toBeGreaterThan(reach * 0.6);
      expect(apart(rock.at, stand)).toBeLessThan(22);
    }
  });

  it("keep clear of where Pikku paddles and watches the fish at any tide", () => {
    for (const tide of [-1, -0.6, 0, 1]) {
      const haunt = hauntAt("cove", tide);

      for (const rock of ROCKS) {
        expect(apart(rock.at, SPOTS.paddle?.at ?? rock.at)).toBeGreaterThan(14);
        expect(apart(rock.at, haunt?.from ?? rock.at)).toBeGreaterThan(14);
      }
    }

    expect(offStands(ROCK_POOLS_AT)).toBeGreaterThan(6);
  });

  it("hold a pool only where the rock is wide enough for one", () => {
    const pooled = ROCKS.filter((rock) => rock.pool > 0);

    expect(pooled.length).toBeGreaterThanOrEqual(2);

    for (const rock of pooled) {
      expect(rock.pool).toBeLessThan(rock.radius * 0.5);
    }
  });
});

describe("a ledge of stone", () => {
  it("takes the island's pale stone unless it is given another look", () => {
    const pale = createForm();
    const wet = createForm();

    ledge(pale, [0, 0, 0], [1, 0.2, 0.2], 3);
    ledge(wet, [0, 0, 0], [1, 0.2, 0.2], 3, { side: ROCK_WET, top: ROCK_WET });

    expect(wet.positions).toStrictEqual(pale.positions);
    expect(wet.colours).not.toStrictEqual(pale.colours);
    expect(Math.max(...wet.colours)).toBeLessThan(Math.max(...pale.colours));
  });
});
