import type { Point } from "../../world/map.ts";
import { hashUnit } from "../../world/random.ts";
import { heightAt } from "./ground.ts";
import { METRES_PER_UNIT, toGround } from "./island.ts";
import {
  add,
  createForm,
  disc,
  facingOut,
  facingUp,
  placedAt,
  triangle,
} from "./kit.ts";
import type { Form, Vec } from "./kit.ts";
import { LANDMARK_STANDS, ROCK_POOLS_AT } from "./layout.ts";
import { TAU } from "./maths.ts";
import {
  CORAL_ORANGE,
  CORAL_PINK,
  CORAL_YELLOW,
  LIMPET,
  POOL_WATER,
  ROCK_WET,
  ROCK_WET_FACE,
  SEAWEED,
  SEAWEED_DARK,
  TERRACOTTA,
  vary,
} from "./palette.ts";
import { ledge } from "./props.ts";
import { brainCoral, tubeSponge } from "./reef.ts";
import type { Site } from "./site.ts";
import { SURFACE_MIDDLE } from "./surface.ts";

/**
 * The tide pools, beside the Shallows: a stack of flat-topped rocks that
 * stands up off the sand as high as the top of the water, which is the top
 * of the reef. The sea is over it for most of the day. When the tide goes
 * out the tops of the rocks come through the top of the water, with water
 * left in the hollows of them, and what lives there is left out in the air.
 */

/**
 * Which way the rocks lie along the sand, as an angle on the map. They are
 * strung out across the slope and not down it.
 */
const ALONG = 0.37;

/** No rock stands higher than this against the sea at its middle height. */
const HIGHEST = -0.15;

/** How far down into the sand each rock goes, so none shows its underside. */
const SUNK = 0.5;

interface Lie {
  /** Where it lies from the middle of them: along the sand, and down it. */
  off: readonly [number, number];
  /** How far it reaches, and how far below the highest its top is, in metres. */
  size: readonly [number, number];
  /** How far across the pool in the top of it is, where it holds one. */
  pool: number;
}

const LIES: readonly Lie[] = [
  { off: [0, 0], pool: 0.4, size: [0.9, 0] },
  { off: [-1.5, 0.25], pool: 0.2, size: [0.6, 0.03] },
  { off: [1.35, -0.2], pool: 0, size: [0.7, 0.06] },
  { off: [0.55, 1], pool: 0.18, size: [0.5, 0.05] },
  { off: [-0.7, -0.75], pool: 0, size: [0.42, 0.13] },
];

/** A rock as it stands: where it is, and how high its flat top comes. */
export interface Rock {
  at: Point;
  /** How high its top is, in metres against the sea at its middle height. */
  top: number;
  radius: number;
  pool: number;
}

const rockFor = ({ off: [along, down], pool, size }: Lie): Rock => {
  const [radius, below] = size;

  const at = {
    x:
      ROCK_POOLS_AT.x +
      (along * Math.cos(ALONG) - down * Math.sin(ALONG)) / METRES_PER_UNIT,
    y:
      ROCK_POOLS_AT.y +
      (along * Math.sin(ALONG) + down * Math.cos(ALONG)) / METRES_PER_UNIT,
  };

  return { at, pool, radius, top: HIGHEST - below };
};

/** How high the top of a rock is in the picture, in metres. */
export const topOf = (rock: Rock): number => SURFACE_MIDDLE + rock.top;

/** The rocks, with the biggest of them, which Kotako looks at, first. */
export const ROCKS: readonly Rock[] = LIES.map((lie) => rockFor(lie));

/** Keeps the rolls for the pools apart from every other roll of the dice. */
const SALT = 9100;

const between = (low: number, high: number, chance: number): number =>
  low + (high - low) * chance;

/** A spot on a rock's top, some way round it and some share of the way out. */
const onTop = (
  [x, y, z]: Vec,
  reach: number,
  round: number,
  lift: number
): Vec => [x + Math.cos(round) * reach, y + lift, z + Math.sin(round) * reach];

const ARMS = 5;

/** A starfish, lying flat. */
const starfish = (into: Form, at: Vec, size: number, turn: number): void => {
  const part = createForm();

  for (let arm = 0; arm < ARMS; arm += 1) {
    const round = turn + (arm / ARMS) * TAU;
    const tip = onTop(at, size, round, 0);

    for (const side of [-1, 1]) {
      triangle(
        part,
        [at[0], at[1] + size * 0.14, at[2]],
        tip,
        onTop(at, size * 0.4, round + (side * TAU) / (ARMS * 2), 0),
        vary(TERRACOTTA, hashUnit(SALT + arm, side + 2), 0.08)
      );
    }
  }

  add(into, facingUp(part));
};

/** A limpet: a small shallow cone, stuck fast. */
const limpet = (into: Form, at: Vec, size: number, seed: number): void => {
  const part = createForm();
  const sides = 5;

  for (let side = 0; side < sides; side += 1) {
    triangle(
      part,
      [at[0], at[1] + size * 0.55, at[2]],
      onTop(at, size, (side / sides) * TAU, 0),
      onTop(at, size, ((side + 1) / sides) * TAU, 0),
      vary(LIMPET, hashUnit(seed, side), 0.1)
    );
  }

  add(into, facingOut(part));
};

/** Weed lying flat on the rock where the water left it: a few blades. */
const weed = (into: Form, at: Vec, reach: number, seed: number): void => {
  const part = createForm();
  const towards = hashUnit(seed, 1) * TAU;
  const blades = 4;

  for (let blade = 0; blade < blades; blade += 1) {
    const round = towards + (blade - (blades - 1) / 2) * 0.42;
    const long = reach * between(0.7, 1.1, hashUnit(seed, 10 + blade));
    const wide = 0.045;

    triangle(
      part,
      onTop(at, wide, round + TAU / 4, 0),
      onTop(at, wide, round - TAU / 4, 0),
      onTop(at, long, round + (hashUnit(seed, 20 + blade) - 0.5) * 0.3, 0),
      blade % 2 === 0 ? SEAWEED : SEAWEED_DARK
    );
  }

  add(into, facingUp(part));
};

/** How far above the rock what lies on it is drawn, to be seen clear of it. */
const LAID = 0.006;

/** The pool in the top of a rock, and the starfish in the biggest of them. */
const fill = (into: Form, middle: Vec, rock: Rock, seed: number): void => {
  if (rock.pool === 0) {
    return;
  }

  const round = hashUnit(seed, 2) * TAU;
  const pool = onTop(middle, rock.radius * 0.18, round, 0);

  disc(
    into,
    [pool[0], pool[1] + 0.002, pool[2]],
    [rock.pool, LAID],
    { side: ROCK_WET_FACE, top: POOL_WATER },
    7
  );

  if (rock === ROCKS[0]) {
    starfish(
      into,
      onTop(pool, rock.pool * 0.35, round + 2, LAID * 2),
      0.11,
      round
    );
  }
};

/** What has taken to the top of a rock, round the edge of any pool in it. */
const dress = (into: Form, middle: Vec, rock: Rock, seed: number): void => {
  const clear = Math.max(rock.pool + 0.08, rock.radius * 0.3);
  const edge = rock.radius * 0.72;

  for (let index = 0; index < 3; index += 1) {
    const round = hashUnit(seed, 30 + index) * TAU;

    limpet(
      into,
      onTop(middle, between(clear, edge, hashUnit(seed, 40 + index)), round, 0),
      between(0.03, 0.045, hashUnit(seed, 50 + index)),
      seed + index
    );
  }

  weed(
    into,
    onTop(middle, clear, hashUnit(seed, 60) * TAU, LAID),
    edge - clear + 0.12,
    seed + 7
  );
};

/** How thick the lip at the top of each step of a rock is, in metres. */
const LIP = 0.12;

interface Step {
  /** How much wider than the rock's top it is. */
  wider: number;
  /** How far up the rock its own top is, from the sand to the rock's top. */
  up: number;
  /** How far it is set away from where Kotako stands, in metres. */
  away: number;
}

/**
 * The steps each rock climbs by, from the sand up: each is narrower than
 * the one under it, so the stack stands like a small hill and not a wall.
 * They are set back from where Kotako stands to look at them, the lowest
 * the furthest, so that Kotako has sand to stand on.
 */
const STEPS: readonly Step[] = [
  { away: 0.7, up: 0.36, wider: 1.5 },
  { away: 0.35, up: 0.7, wider: 1.22 },
];

/** Which way is away from where Kotako stands, on the ground. */
const awayFromKotako = (): readonly [number, number] => {
  const stand = LANDMARK_STANDS.pools.at;
  const east = ROCK_POOLS_AT.x - stand.x;
  const south = ROCK_POOLS_AT.y - stand.y;
  const far = Math.hypot(east, south);

  return [east / far, south / far];
};

/** What has grown on the lowest step of each rock, in turn. */
const GROWN = [
  (seed: number): Form => brainCoral(seed, CORAL_YELLOW),
  (seed: number): Form => tubeSponge(seed, CORAL_ORANGE),
  (seed: number): Form => brainCoral(seed, CORAL_PINK),
] as const;

/** Stands the rocks on the sand, with their pools and what lives in them. */
export const layRockPools = (site: Site): void => {
  const [east, south] = awayFromKotako();

  for (const [index, rock] of ROCKS.entries()) {
    const { x, z } = toGround(rock.at);
    const seed = SALT + index * 17;
    const top = topOf(rock);
    const sand = heightAt(rock.at);
    let foot = sand - SUNK;

    // The steps are the reef's own pale stone: only the top is wet.
    for (const [number, step] of STEPS.entries()) {
      const level = sand + (top - sand) * step.up;

      const at: Vec = [
        x + east * step.away,
        level - LIP,
        z + south * step.away,
      ];

      ledge(
        site.solid,
        at,
        [rock.radius * step.wider, LIP, level - LIP - foot],
        seed + 1 + number
      );
      foot = level - LIP;

      if (number === 0) {
        // On the side of the step that is away from Kotako.
        const round =
          Math.atan2(south, east) + (hashUnit(seed, 71) - 0.5) * 1.6;

        const out = rock.radius * (step.wider + 1.22) * 0.5;
        const grow = GROWN[index % GROWN.length] ?? GROWN[0];

        add(
          site.solid,
          grow(seed + 5),
          placedAt(
            at[0] + Math.cos(round) * out,
            level,
            at[2] + Math.sin(round) * out,
            hashUnit(seed, 72) * TAU,
            0.55
          )
        );
      }
    }

    ledge(
      site.solid,
      [x, top - LIP, z],
      [rock.radius, LIP, top - LIP - foot],
      seed,
      { side: ROCK_WET_FACE, top: ROCK_WET }
    );
    fill(site.solid, [x, top, z], rock, seed);
    dress(site.solid, [x, top, z], rock, seed);
  }
};
