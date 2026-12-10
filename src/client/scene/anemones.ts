import type { Point } from "../../world/map.ts";
import { hashUnit } from "../../world/random.ts";
import type { Anemones } from "../../world/year.ts";
import { rooted } from "./growth.ts";
import {
  add,
  beam,
  blob,
  createForm,
  facingOut,
  levelRing,
  loft,
  placedAt,
} from "./kit.ts";
import type { Form, Vec } from "./kit.ts";
import { TAU } from "./maths.ts";
import {
  ANEMONE_ARM,
  ANEMONE_ARM_DEEP,
  ANEMONE_BUD,
  ANEMONE_FOOT,
  ANEMONE_TIP,
  blend,
  shade,
  vary,
} from "./palette.ts";
import { boulder } from "./props.ts";
import { onGround } from "./site.ts";
import type { Site } from "./site.ts";

/**
 * The anemone field, west of the middle of the reef: a dozen anemones in
 * rows, each on a stone of its own. They keep the year. In spring they bud,
 * and small new ones stand between the old; through the summer they are
 * wide open; in autumn some have drawn in and the rest are thinner; and
 * through the winter every one is drawn in tight, like a knob.
 */

/** Where the rows run, and where the anemones stand along them, on the map. */
const ROWS = [298, 322, 346, 370] as const;
const ALONG = [356, 380, 404] as const;

/** How far one may stand out of line, in map units. */
const OUT_OF_LINE = 2.5;

/** Where each anemone stands. */
export const ANEMONES_AT: readonly Point[] = ROWS.flatMap((y, row) =>
  ALONG.map((x, column) => {
    const seed = row * 3 + column;

    return {
      x: x + (hashUnit(seed, 301) - 0.5) * 2 * OUT_OF_LINE,
      y: y + (hashUnit(seed, 302) - 0.5) * 2 * OUT_OF_LINE,
    };
  })
);

/** Where the small new ones stand in spring: between the old, along the rows. */
export const BUDS_AT: readonly Point[] = ROWS.flatMap((y, row) =>
  ALONG.slice(1).map((x, column) => {
    const seed = row * 2 + column;
    const [first = x] = ALONG;

    return {
      x: (x + (ALONG[column] ?? first)) / 2 + (hashUnit(seed, 311) - 0.5) * 6,
      y: y + (hashUnit(seed, 312) - 0.5) * 8,
    };
  })
);

const between = (low: number, high: number, chance: number): number =>
  low + (high - low) * chance;

/** How big a full-grown anemone is across its arms, least and most, in metres. */
const GROWN: readonly [number, number] = [0.62, 0.8];

/** How big a new one is, in metres. */
const BUD: readonly [number, number] = [0.2, 0.28];

/** How big the stone under a full-grown one is, for its own size. */
const STONE = 1.05;

/** How many sides an anemone's foot has. */
const SIDES = 7;

/** How an anemone holds itself: its arms out, or all of it drawn in. */
export type Held = "open" | "thin" | "drawn-in";

/** How many arms an anemone has in its outer ring and its inner, by how it is held. */
const ARMS: Readonly<Record<Held, readonly [number, number]>> = {
  "drawn-in": [0, 0],
  open: [11, 6],
  thin: [7, 3],
};

/**
 * How each anemone of the field is held at each time of the year. In
 * autumn they are not all alike: by a roll of its own, one has drawn in
 * and another is only thinner.
 */
export const heldIn = (anemones: Anemones, chance: number): Held => {
  if (anemones === "closed") {
    return "drawn-in";
  }

  if (anemones === "thinning") {
    return chance < 0.42 ? "drawn-in" : "thin";
  }

  return "open";
};

/** The foot of an anemone: a short fat column, a little wider at its top. */
const foot = (into: Form, size: number, tall: number, seed: number): void => {
  const colour = vary(ANEMONE_FOOT, hashUnit(seed, 1), 0.06);
  const part = createForm();

  loft(
    part,
    [
      levelRing([0, -0.06, 0], size * 0.46, size * 0.46, { sides: SIDES }),
      levelRing([0, tall * 0.55, 0], size * 0.4, size * 0.4, { sides: SIDES }),
      levelRing([0, tall, 0], size * 0.52, size * 0.52, { sides: SIDES }),
    ],
    {
      end: shade(colour, 1.08),
      side: (ring, side) =>
        shade(colour, ring === 0 ? 0.92 : 1 - (side % 2) * 0.04),
    }
  );
  add(into, facingOut(part));
};

/** One arm: fat at its root, bent out and up, with a pale round tip. */
const arm = (
  into: Form,
  from: Vec,
  [round, out, up]: readonly [number, number, number],
  girth: number,
  seed: number
): void => {
  const colour = blend(ANEMONE_ARM_DEEP, ANEMONE_ARM, hashUnit(seed, 2));

  const knee: Vec = [
    from[0] + Math.cos(round) * out * 0.45,
    from[1] + up * 0.6,
    from[2] + Math.sin(round) * out * 0.45,
  ];

  const tip: Vec = [
    from[0] + Math.cos(round) * out,
    from[1] + up,
    from[2] + Math.sin(round) * out,
  ];

  beam(into, from, knee, [girth, girth * 0.82], colour, 4);
  beam(into, knee, tip, [girth * 0.82, girth * 0.6], shade(colour, 1.05), 4);
  blob(into, tip, {
    colour: (chance) => vary(ANEMONE_TIP, chance, 0.04),
    radius: [girth * 0.95, girth * 0.95, girth * 0.95],
    roughness: 0.06,
    seed,
  });
};

/** An anemone as it is built, before it is set down. */
export interface Anemone {
  /** What of it stands still. */
  still: Form;
  /** What of it moves in the water. */
  moving: Form;
  /** How high the top of its foot is, in metres. */
  top: number;
}

/**
 * An anemone, about the middle of its foot, as two forms: what stands
 * still and what moves in the water. Drawn in, it is its foot with a soft
 * round knob on it, and nothing of it moves.
 */
export const anemone = (size: number, held: Held, seed: number): Anemone => {
  const still = createForm();
  const moving = createForm();
  const tall = size * (held === "drawn-in" ? 0.42 : 0.55);
  foot(still, size, tall, seed);

  if (held === "drawn-in") {
    blob(still, [0, tall + size * 0.2, 0], {
      colour: (chance) =>
        vary(blend(ANEMONE_ARM_DEEP, ANEMONE_FOOT, 0.35), chance, 0.05),
      detail: 1,
      radius: [size * 0.56, size * 0.4, size * 0.56],
      roughness: 0.08,
      seed: seed + 3,
    });
    // The tips of its arms, just showing where it has closed over them.
    blob(still, [0, tall + size * 0.56, 0], {
      colour: (chance) => vary(ANEMONE_BUD, chance, 0.04),
      radius: [size * 0.16, size * 0.09, size * 0.16],
      roughness: 0.06,
      seed: seed + 4,
    });

    return { moving, still, top: tall };
  }

  const [outer, inner] = ARMS[held];
  const girth = size * 0.085;

  for (let index = 0; index < outer; index += 1) {
    const round = ((index + hashUnit(seed, 10 + index) * 0.5) / outer) * TAU;
    const reach = size * between(0.5, 0.62, hashUnit(seed, 30 + index));

    arm(
      moving,
      [Math.cos(round) * size * 0.4, tall - 0.02, Math.sin(round) * size * 0.4],
      [round, reach, size * between(0.42, 0.6, hashUnit(seed, 50 + index))],
      girth,
      seed + 70 + index
    );
  }

  for (let index = 0; index < inner; index += 1) {
    const round =
      ((index + 0.5 + hashUnit(seed, 90 + index) * 0.4) / inner) * TAU;

    arm(
      moving,
      [
        Math.cos(round) * size * 0.16,
        tall - 0.02,
        Math.sin(round) * size * 0.16,
      ],
      [
        round,
        size * 0.2,
        size * between(0.62, 0.78, hashUnit(seed, 110 + index)),
      ],
      girth,
      seed + 130 + index
    );
  }

  return { moving, still, top: tall };
};

/** Sets one anemone down at a spot, its arms free to move. */
const setAnemone = (
  site: Site,
  [x, y, z]: Vec,
  size: number,
  held: Held,
  seed: number
): void => {
  const { moving, still, top } = anemone(size, held, seed);
  const matrix = placedAt(x, y, z, hashUnit(seed, 5) * TAU);
  const placed = createForm();
  add(site.solid, still, matrix);
  add(placed, moving, matrix);
  rooted(site.growing, placed, {
    foot: y + top,
    height: size * 0.75,
    reach: size * 0.16,
  });
};

/** Grows the anemone field, as it is at the site's time of year. */
export const growAnemones = (site: Site): void => {
  const { anemones } = site.year;

  for (const [index, at] of ANEMONES_AT.entries()) {
    const size = between(...GROWN, hashUnit(index, 321));
    const [x, ground, z] = onGround(site, at);
    const stone = size * STONE;
    boulder(site.solid, [x, ground, z], stone, 330 + index);

    setAnemone(
      site,
      [x, ground + stone * 0.42, z],
      size,
      heldIn(anemones, hashUnit(index, 322)),
      340 + index * 7
    );
  }

  if (anemones === "budding") {
    for (const [index, at] of BUDS_AT.entries()) {
      setAnemone(
        site,
        onGround(site, at),
        between(...BUD, hashUnit(index, 323)),
        "open",
        440 + index * 7
      );
    }
  }
};
