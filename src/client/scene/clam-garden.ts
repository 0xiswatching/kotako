import type { Point } from "../../world/map.ts";
import { hashUnit } from "../../world/random.ts";
import type { Grass, Spat } from "../../world/year.ts";
import { rooted } from "./growth.ts";
import { PATCH } from "./island.ts";
import { add, blob, box, createForm, placedAt } from "./kit.ts";
import type { Form, Vec } from "./kit.ts";
import { CRACKING_ROCK_AT, SEATS, SPOTS } from "./layout.ts";
import { TAU } from "./maths.ts";
import {
  CLAM_LIP,
  CLAM_LIP_DEEP,
  CLAM_MEAT,
  CLAM_SHELL,
  GRASS,
  GRASS_FRESH,
  MUSSEL,
  MUSSEL_PALE,
  SEA_GRASS_FLOWER,
  SEA_GRASS_SEED,
  SHELL_EMPTY,
  ROCK_WET,
  ROCK_WET_FACE,
  blend,
  vary,
} from "./palette.ts";
import { blade, boulder, ledge } from "./props.ts";
import { createPiece, onGround, setDown } from "./site.ts";
import type { Site } from "./site.ts";

/**
 * The Clam Garden: a patch of pale sand with clams dug in all over it,
 * showing only their lips, mussels in bunches on the stones round its edge,
 * and sea grass along its far side. Near where the tracks come in is a
 * flat rock, good for cracking a shell on, with what Kotako eats laid on
 * it and a heap of empty shells beside it. The sea grass and this year's
 * young clams keep the year.
 */

const between = (low: number, high: number, chance: number): number =>
  low + (high - low) * chance;

/** A spot in the garden: how far round it, and how far out from its middle. */
const inGarden = (round: number, out: number): Point => ({
  x: PATCH.x + Math.cos(round) * out * PATCH.radiusX,
  y: PATCH.y + Math.sin(round) * out * PATCH.radiusY,
});

const apart = (one: Point, other: Point): number =>
  Math.hypot(one.x - other.x, one.y - other.y);

/**
 * A clam as it shows in the sand: the two rims of its shell, a little
 * apart, and its lips between them. It is built about its own middle,
 * a metre long, with the sand at nothing.
 */
const dugClam = (seed: number): Form => {
  const form = createForm();

  for (const side of [-1, 1]) {
    blob(form, [0, 0.02, side * 0.2], {
      colour: (roll) => vary(CLAM_SHELL, roll, 0.06),
      radius: [0.5, 0.11, 0.17],
      roughness: 0.18,
      seed: seed + side,
    });
  }

  blob(form, [0, 0.07, 0], {
    colour: (roll) => blend(CLAM_LIP, CLAM_LIP_DEEP, roll),
    radius: [0.42, 0.09, 0.13],
    roughness: 0.3,
    seed: seed + 3,
  });

  return form;
};

/** How many clams are dug into the sand, and how long one is, in metres. */
const CLAMS = 22;
const CLAM_SIZE: readonly [number, number] = [0.32, 0.56];

/** How far the clams keep from the flat rock, and from where Kotako sits. */
const OFF_ROCK = 7;
const OFF_KOTAKO = 4.5;

/** Where Kotako is to be found in the garden, which is kept clear. */
const KOTAKOS: readonly Point[] = [
  SPOTS.eat?.at ?? CRACKING_ROCK_AT,
  SEATS.clams.at,
];

/** Whether there is room in the sand at a spot for something small. */
const roomInSand = (at: Point): boolean =>
  apart(at, CRACKING_ROCK_AT) > OFF_ROCK &&
  KOTAKOS.every((kotako) => apart(at, kotako) > OFF_KOTAKO);

/** Where the clams are dug in. */
export const DUG_CLAMS: readonly Point[] = Array.from(
  { length: CLAMS },
  (_, index) =>
    inGarden(
      hashUnit(index + 801, 1) * TAU,
      Math.sqrt(hashUnit(index + 801, 2)) * 0.86
    )
).filter((at) => roomInSand(at));

const digClams = (site: Site): void => {
  for (const [index, at] of DUG_CLAMS.entries()) {
    const [x, y, z] = onGround(site, at);

    add(
      site.solid,
      dugClam(820 + index * 5),
      placedAt(
        x,
        y,
        z,
        hashUnit(index, 811) * TAU,
        between(...CLAM_SIZE, hashUnit(index, 812))
      )
    );
  }
};

/**
 * This year's young clams. While they settle they are no bigger than a
 * grain of gravel, and there are a great many. Once grown there are fewer,
 * and each is a small fat clam.
 */
const YOUNG: Readonly<Record<Spat, { count: number; size: number }>> = {
  grown: { count: 16, size: 0.2 },
  none: { count: 0, size: 0 },
  settling: { count: 60, size: 0.05 },
};

/** Where each of the year's young clams lies. */
export const youngClams = (spat: Spat): Point[] =>
  Array.from({ length: YOUNG[spat].count }, (_, index) =>
    inGarden(
      hashUnit(index + 901, 1) * TAU,
      Math.sqrt(hashUnit(index + 901, 2)) * 0.9
    )
  ).filter((at) => roomInSand(at));

const settleYoung = (site: Site): void => {
  const { spat } = site.year;
  const { size } = YOUNG[spat];

  for (const [index, at] of youngClams(spat).entries()) {
    const [x, y, z] = onGround(site, at);
    const turn = hashUnit(index, 911) * TAU;

    if (spat === "grown") {
      add(
        site.solid,
        dugClam(920 + index * 5),
        placedAt(x, y, z, turn, size * between(0.85, 1.2, hashUnit(index, 912)))
      );
    } else {
      box(
        site.solid,
        [x, y - size * 0.3, z],
        [size, size, size * 0.8],
        vary(SHELL_EMPTY, hashUnit(index, 913), 0.08),
        turn
      );
    }
  }
};

/** One mussel: a small dark shell, standing a little on end. */
const mussel = (into: Form, [x, y, z]: Vec, size: number, seed: number) => {
  blob(into, [x, y + size * 0.5, z], {
    colour: (roll) => blend(MUSSEL, MUSSEL_PALE, roll * roll),
    radius: [size * 0.42, size * 0.7, size * 0.3],
    roughness: 0.12,
    seed,
  });
};

interface MusselStone {
  /** How far round the garden it lies, as a share of a half turn. */
  round: number;
  /** How far it reaches, in metres. */
  size: number;
}

/** The stones round the edge of the garden that mussels have taken to. */
const MUSSEL_STONES: readonly MusselStone[] = [
  { round: 0.97, size: 0.5 },
  { round: 0.8, size: 0.38 },
  { round: 0.62, size: 0.44 },
  { round: 1.99, size: 0.52 },
  { round: 0.1, size: 0.4 },
];

/** How far out from the middle of the garden those stones lie. */
const STONES_OUT = 1.08;

/** How many mussels are in a bunch. */
const BUNCH = 7;

/** Where each stone with mussels on it lies. */
export const MUSSEL_STONES_AT: readonly Point[] = MUSSEL_STONES.map((stone) =>
  inGarden(stone.round * Math.PI, STONES_OUT)
);

const setMussels = (site: Site): void => {
  for (const [index, stone] of MUSSEL_STONES.entries()) {
    const at = MUSSEL_STONES_AT[index] ?? PATCH;
    const [x, y, z] = onGround(site, at);
    boulder(site.solid, [x, y, z], stone.size, 940 + index);

    // The bunch sits on the top of the stone, a little to one side.
    const top = y + stone.size * 0.55;

    for (let each = 0; each < BUNCH; each += 1) {
      const round = ((each + hashUnit(index, 950 + each) * 0.6) / BUNCH) * TAU;
      const out = stone.size * (each === 0 ? 0 : 0.42);

      mussel(
        site.solid,
        [
          x + Math.cos(round) * out,
          top - out * 0.45,
          z + Math.sin(round) * out,
        ],
        between(0.16, 0.24, hashUnit(index, 960 + each)),
        970 + index * 11 + each
      );
    }
  }
};

/**
 * The sea grass along the far side of the garden: tufts of long blades,
 * from the west end of it round to the east.
 */
const TUFTS = 13;
const TUFTS_FROM = 1.14;
const TUFTS_TO = 1.86;

/** How many blades a tuft has, and how tall they stand, in metres. */
const BLADES = 8;
const BLADE_TALL: readonly [number, number] = [0.5, 0.95];

/** How big a flower is, and a head of seed, in metres. */
const FLOWER_SIZE = 0.05;
const SEED_SIZE = 0.075;

/** Where each tuft of the sea grass grows. */
export const SEA_GRASS_AT: readonly Point[] = Array.from(
  { length: TUFTS },
  (_, index) =>
    inGarden(
      between(TUFTS_FROM, TUFTS_TO, (index + 0.5) / TUFTS) * Math.PI,
      between(0.98, 1.2, hashUnit(index, 981))
    )
);

/** What a blade of the grass carries at its tip, at each time of the year. */
const tipped = (part: Form, tip: Vec, grass: Grass, seed: number): void => {
  if (grass === "flower") {
    box(
      part,
      [tip[0], tip[1] - FLOWER_SIZE / 2, tip[2]],
      [FLOWER_SIZE, FLOWER_SIZE, FLOWER_SIZE],
      vary(SEA_GRASS_FLOWER, hashUnit(seed, 1), 0.06),
      hashUnit(seed, 2) * TAU
    );
  }

  if (grass === "seed") {
    blob(part, [tip[0], tip[1] - SEED_SIZE * 0.6, tip[2]], {
      colour: (roll) => vary(SEA_GRASS_SEED, roll, 0.08),
      radius: [SEED_SIZE * 0.6, SEED_SIZE, SEED_SIZE * 0.6],
      roughness: 0.1,
      seed,
    });
  }
};

const growSeaGrass = (site: Site): void => {
  const { grass } = site.year;

  for (const [index, at] of SEA_GRASS_AT.entries()) {
    const [x, y, z] = onGround(site, at);
    const part = createForm();
    const tallest = between(...BLADE_TALL, hashUnit(index, 982));

    for (let each = 0; each < BLADES; each += 1) {
      const seed = 1000 + index * 17 + each;
      const round = hashUnit(seed, 1) * TAU;
      const out = hashUnit(seed, 2) * 0.22;
      const tall = tallest * between(0.6, 1, hashUnit(seed, 3));

      // Heavy with seed, a blade hangs its head further over.
      const lean =
        between(0.08, 0.3, hashUnit(seed, 4)) + (grass === "seed" ? 0.14 : 0);

      const foot: Vec = [
        x + Math.cos(round) * out,
        y - 0.04,
        z + Math.sin(round) * out,
      ];

      const tip: Vec = [
        foot[0] + Math.cos(round) * tall * lean,
        y + tall,
        foot[2] + Math.sin(round) * tall * lean,
      ];

      blade(
        part,
        [foot, tip],
        [0.045, 0.4],
        vary(
          blend(GRASS_FRESH, GRASS, hashUnit(seed, 5)),
          hashUnit(seed, 6),
          0.1
        )
      );

      // Every other blade bears, so a tuft in flower is not all flower.
      if (each % 2 === 0) {
        tipped(part, tip, grass, seed + 7);
      }
    }

    rooted(site.growing, part, {
      foot: y,
      height: tallest,
      reach: tallest * 0.22,
    });
  }
};

/** How far the flat rock reaches, and how far it stands out of the sand. */
const ROCK_REACH = 0.42;
const ROCK_PROUD = 0.1;

/** How big a shell of the meal is, and one of the heap, in metres. */
const MEAL_SHELL = 0.15;
const HEAP_SHELL = 0.12;

/** How many empty shells are in the heap. */
const HEAPED = 11;

/** Half of a clam's shell, lying hollow side up, about its own middle. */
const halfShell = (into: Form, [x, y, z]: Vec, size: number, seed: number) => {
  blob(into, [x, y + size * 0.2, z], {
    colour: (roll) => vary(SHELL_EMPTY, roll, 0.07),
    radius: [size, size * 0.3, size * 0.78],
    roughness: 0.14,
    seed,
  });
};

/**
 * Where each shell of the heap lies, from the middle of it: the first few
 * on the sand in a ring and the rest on top of them, as a heap settles.
 */
const heapedAt = (shell: number): Vec => {
  const roll = hashUnit(shell + 611, 1);

  if (shell < 6) {
    const round = ((shell + roll * 0.5) / 6) * TAU;

    return [Math.cos(round) * 0.2, 0, Math.sin(round) * 0.2];
  }

  if (shell < 10) {
    const round = ((shell + roll * 0.5) / 4) * TAU;

    return [Math.cos(round) * 0.1, 0.07, Math.sin(round) * 0.1];
  }

  return [0, 0.14, 0];
};

/**
 * The flat rock Kotako eats at, set down where its front arms come to: a
 * clam lies open on it with what is inside showing, and two mussels beside
 * that. The heap of empty shells is on the sand beyond the rock from
 * Kotako.
 */
const setRock = (site: Site): void => {
  const piece = createPiece();

  ledge(piece.solid, [0, 0, 0], [ROCK_REACH, ROCK_PROUD, 0.3], 1101, {
    side: ROCK_WET_FACE,
    top: ROCK_WET,
  });

  // The open clam: its two halves side by side, one with the meat in it.
  halfShell(piece.solid, [-0.08, ROCK_PROUD, -0.13], MEAL_SHELL, 1102);
  halfShell(piece.solid, [-0.04, ROCK_PROUD, 0.13], MEAL_SHELL, 1103);
  blob(piece.solid, [-0.04, ROCK_PROUD + MEAL_SHELL * 0.36, 0.13], {
    colour: (roll) => vary(CLAM_MEAT, roll, 0.06),
    radius: [MEAL_SHELL * 0.6, MEAL_SHELL * 0.3, MEAL_SHELL * 0.45],
    roughness: 0.1,
    seed: 1104,
  });

  mussel(piece.solid, [0.2, ROCK_PROUD - 0.02, -0.08], 0.12, 1105);
  mussel(piece.solid, [0.19, ROCK_PROUD - 0.02, 0.12], 0.1, 1106);

  // The heap, on the sand on the side away from Kotako.
  for (let shell = 0; shell < HEAPED; shell += 1) {
    const [x, y, z] = heapedAt(shell);

    halfShell(
      piece.solid,
      [0.78 + x, y, z],
      HEAP_SHELL * between(0.8, 1.15, hashUnit(shell, 1110)),
      1111 + shell
    );
  }

  // With nowhere to eat from, it is as if Kotako ate from where the rock is,
  // and the rock is not turned at all.
  const eatenFrom = SPOTS.eat?.at ?? CRACKING_ROCK_AT;

  // Turned so that the heap lies beyond the rock from Kotako. A turn about
  // the upright takes east round towards the north.
  const turn = Math.atan2(
    eatenFrom.y - CRACKING_ROCK_AT.y,
    CRACKING_ROCK_AT.x - eatenFrom.x
  );

  setDown(site, piece, onGround(site, CRACKING_ROCK_AT), turn);
};

/** Lays the Clam Garden out, as it is at the site's time of year. */
export const tendGarden = (site: Site): void => {
  digClams(site);
  settleYoung(site);
  setMussels(site);
  growSeaGrass(site);
  setRock(site);
};
