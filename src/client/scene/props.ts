import { hashUnit } from "../../world/random.ts";
import { beam, blob, slab, triangle } from "./kit.ts";
import type { Form, Outline, Vec } from "./kit.ts";
import { TAU } from "./maths.ts";
import type { Rgb } from "./palette.ts";
import {
  AGAVE,
  MOSS,
  OLIVE,
  OLIVE_DARK,
  OLIVE_PALE,
  STONE,
  STONE_FACE,
  STONE_PALE,
  TRUNK,
  blend,
  shade,
  vary,
} from "./palette.ts";

/**
 * The things the island is furnished with. Each is a few simple solids, and
 * what it is has to read from its outline alone: a leaning trunk and three
 * flat crowns make a tree, a few slabs one after another make a spur.
 */

/** A roll of the dice that is the same every time for the same seed. */
const roll = (seed: number, turn: number): number => hashUnit(seed, turn);

/** A number between two others, picked by a roll. */
const between = (low: number, high: number, chance: number): number =>
  low + (high - low) * chance;

/** How level a facet must be before moss takes to it, and how much more. */
const MOSS_FROM = 0.3;
const MOSS_OVER = 0.4;

/** A stone with its upward facets greened, as moss takes to the top. */
export const mossed = (stone: Form, share: number, seed: number): Form => {
  const colours = [...stone.colours];
  const at = stone.positions;

  for (let index = 0; index + 8 < at.length; index += 9) {
    const [
      ax = 0,
      ay = 0,
      az = 0,
      bx = 0,
      by = 0,
      bz = 0,
      cx = 0,
      cy = 0,
      cz = 0,
    ] = at.slice(index, index + 9);

    const nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay);
    const ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
    const nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    const level = ny / (Math.hypot(nx, ny, nz) || 1);

    const grown =
      Math.min(1, Math.max(0, (level - MOSS_FROM) / MOSS_OVER)) *
      share *
      between(0.55, 1, roll(seed, index));

    if (grown > 0.04) {
      const green = blend(
        [colours[index] ?? 0, colours[index + 1] ?? 0, colours[index + 2] ?? 0],
        MOSS,
        grown
      );

      for (let corner = 0; corner < 3; corner += 1) {
        colours.splice(index + corner * 3, 3, ...green);
      }
    }
  }

  return { colours, positions: stone.positions };
};

/** A boulder, part sunk into the ground. */
export const boulder = (
  into: Form,
  [x, y, z]: Vec,
  size: number,
  seed: number
): void => {
  const height = size * between(0.5, 0.8, roll(seed, 1));
  blob(into, [x, y + height * 0.25, z], {
    colour: (chance) => vary(blend(STONE, STONE_FACE, 0.4), chance, 0.07),
    radius: [
      size * between(0.8, 1.2, roll(seed, 2)),
      height,
      size * between(0.8, 1.2, roll(seed, 3)),
    ],
    roughness: 0.2,
    seed,
  });
};

/** The colours of a slab of stone: its top, and its sides. */
export interface StoneLook {
  top: Rgb;
  side: Rgb;
}

/** The island's stone, dry and in the sun. */
const LIMESTONE: StoneLook = { side: STONE_FACE, top: STONE_PALE };

/** A ledge can reach this many times further than its size, at its longest. */
export const LONGEST = 1.62;

/**
 * The outline of a ledge about a spot on the ground, as the points it has
 * its corners at. The same seed cuts the same stone every time.
 */
export const ledgeOutline = (
  [x, z]: readonly [number, number],
  radius: number,
  seed: number
): Outline => {
  const sides = 6 + Math.floor(roll(seed, 1) * 3);
  const turn = roll(seed, 2) * TAU;
  const long = between(1, 1.5, roll(seed, 3));

  return Array.from({ length: sides }, (_, index) => {
    const angle = ((index + roll(seed, 10 + index) * 0.5) / sides) * TAU;
    const reach = radius * between(0.78, 1.08, roll(seed, 30 + index));
    const along = Math.cos(angle) * reach * long;
    const across = Math.sin(angle) * reach;

    return [
      x + along * Math.cos(turn) - across * Math.sin(turn),
      z + along * Math.sin(turn) + across * Math.cos(turn),
    ] as const;
  });
};

/**
 * A slab of limestone lying flat: a ledge at the water's edge, a paver on a
 * track, a step. `sunk` is how far down into the ground it goes.
 */
export const ledge = (
  into: Form,
  [x, y, z]: Vec,
  [radius, height, sunk]: Vec,
  seed: number,
  look: StoneLook = LIMESTONE
): void => {
  slab(into, ledgeOutline([x, z], radius, seed), [y - sunk, y + height], {
    bevel: Math.min(0.1, height * 0.45),
    side: vary(look.side, roll(seed, 4), 0.05),
    top: vary(look.top, roll(seed, 5), 0.05),
  });
};

interface TreeLook {
  /** How tall it stands, in metres. */
  height: number;
  /** Which way it leans, as an angle on the ground, and how far. */
  towards: number;
  lean: number;
  seed: number;
}

const crown = (into: Form, at: Vec, radius: number, seed: number): void => {
  blob(into, at, {
    colour: (chance) =>
      vary(blend(OLIVE_DARK, chance > 0.5 ? OLIVE_PALE : OLIVE, 0.7), chance),
    detail: 1,
    radius: [radius, radius * 0.32, radius * 0.9],
    roughness: 0.14,
    seed,
  });
};

/** A tree: a leaning trunk and three flat crowns. */
export const tree = (
  into: Form,
  [x, y, z]: Vec,
  { height, towards, lean, seed }: TreeLook
): void => {
  const out = (reach: number, turn = 0): readonly [number, number] => [
    Math.cos(towards + turn) * reach,
    Math.sin(towards + turn) * reach,
  ];

  const [kneeX, kneeZ] = out(height * 0.46 * Math.tan(lean));
  const knee: Vec = [x + kneeX, y + height * 0.46, z + kneeZ];
  const [topX, topZ] = out(height * 0.8 * Math.tan(lean * 1.5));
  const top: Vec = [x + topX, y + height * 0.8, z + topZ];
  const girth = height * 0.105;
  const bark = vary(TRUNK, roll(seed, 1), 0.08);
  beam(into, [x, y - 0.3, z], knee, [girth, girth * 0.7], bark, 5);
  beam(into, knee, top, [girth * 0.7, girth * 0.46], shade(bark, 0.96), 5);

  const spread = height * 0.44;
  const [mainX, mainZ] = out(spread * 0.25);
  crown(
    into,
    [top[0] + mainX, top[1] + spread * 0.14, top[2] + mainZ],
    spread,
    seed + 1
  );

  for (const [index, side] of [1, -1].entries()) {
    const [sideX, sideZ] = out(
      spread * between(0.8, 1.05, roll(seed, 5 + index)),
      side * between(1.1, 1.9, roll(seed, 7 + index))
    );

    const at: Vec = [
      knee[0] + sideX,
      knee[1] + height * between(0.08, 0.2, roll(seed, 9 + index)),
      knee[2] + sideZ,
    ];

    beam(into, knee, at, [girth * 0.5, girth * 0.3], shade(bark, 0.94), 4);
    crown(
      into,
      [at[0], at[1] + spread * 0.12, at[2]],
      spread * between(0.52, 0.7, roll(seed, 11 + index)),
      seed + 2 + index
    );
  }
};

/**
 * A leaf with a fold down its middle, seen from both sides. `part` is how
 * far along it is widest: near its foot for a spike, half way for a leaf.
 */
export const blade = (
  into: Form,
  [base, tip]: readonly [Vec, Vec],
  [width, part]: readonly [number, number],
  colour: Rgb
): void => {
  const along: Vec = [tip[0] - base[0], tip[1] - base[1], tip[2] - base[2]];
  const flat = Math.hypot(along[0], along[2]) || 1;
  const side: Vec = [(-along[2] / flat) * width, 0, (along[0] / flat) * width];

  const wide = (sign: number): Vec => [
    base[0] + along[0] * part + side[0] * sign,
    base[1] + along[1] * part - width * 0.5,
    base[2] + along[2] * part + side[2] * sign,
  ];

  const left = wide(1);
  const right = wide(-1);
  const dark = shade(colour, 0.86);
  triangle(into, base, left, tip, colour);
  triangle(into, base, tip, left, dark);
  triangle(into, base, tip, right, colour);
  triangle(into, base, right, tip, dark);
};

/** A tuft of stiff, pointed leaves fanning out from the ground. */
export const agave = (
  into: Form,
  [x, y, z]: Vec,
  size: number,
  seed: number,
  colour: Rgb = AGAVE
): void => {
  const leaves = 6 + Math.floor(roll(seed, 1) * 3);

  for (let index = 0; index < leaves; index += 1) {
    const round = ((index + roll(seed, 10 + index) * 0.6) / leaves) * TAU;
    const up = between(0.6, 1.25, roll(seed, 20 + index));
    const reach = size * between(0.75, 1.1, roll(seed, 30 + index));
    blade(
      into,
      [
        [x, y - 0.04, z],
        [
          x + Math.cos(round) * Math.cos(up) * reach,
          y + Math.sin(up) * reach,
          z + Math.sin(round) * Math.cos(up) * reach,
        ],
      ],
      [size * 0.11, 0.36],
      vary(colour, roll(seed, 40 + index), 0.1)
    );
  }
};

export interface RoofLook {
  /** How wide it is along its ridge, and how deep front to back. */
  width: number;
  depth: number;
  /** How high its eaves and its ridge are. */
  eaves: number;
  ridge: number;
}
