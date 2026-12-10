import { hashUnit } from "../../world/random.ts";
import { BED_AT, BED_MIDDLE, BED_RADIUS, BED_RINGS, BED_SEAM } from "./bed.ts";
import type { BedRing } from "./bed.ts";
import { POOL_LEVEL } from "./ground.ts";
import { POOL, toGround } from "./island.ts";
import {
  add,
  box,
  createForm,
  facingOut,
  facingUp,
  levelRing,
  loft,
  triangle,
} from "./kit.ts";
import type { Vec } from "./kit.ts";
import { TAU } from "./maths.ts";
import {
  CANVAS,
  CUSHION,
  CUSHION_PIPING,
  CUSHION_SIDE,
  CUSHION_UNDER,
  shade,
  vary,
} from "./palette.ts";
import type { Rgb } from "./palette.ts";
import { growTubeWorms } from "./plants.ts";
import { ledge } from "./props.ts";
import { onGround } from "./site.ts";
import type { Site } from "./site.ts";

/**
 * The smaller things that make each place what it is: the bed in the
 * Hollow and the camp round it, the stones round the pool at the Warm Seep, the
 * flag at the Drop-off and what the tide left at the Shallows.
 */

/** How many sides the cushion has, and how far its cloth is rumpled. */
const BED_SIDES = 12;
const RUMPLE = 0.012;

/** The ring of the top, counted in from the seam, that is the rim's crest. */
const CREST = 2;

/**
 * How far every other corner of the crest is pulled down, where the cloth is
 * gathered in towards the button, and how far the rest stand up between.
 */
const GATHERED = 0.045;
const PLUMPED = 0.02;

/** How far a corner of a soft ring is moved up or down from its height. */
const moved = (soft: number, side: number): number => {
  const rumple = (hashUnit(soft + 40, side) - 0.5) * 2 * RUMPLE;

  if (soft !== CREST) {
    return rumple;
  }

  return rumple + (side % 2 === 0 ? -GATHERED : PLUMPED);
};

/**
 * A ring of the cushion. A soft ring is turned half a side from the one
 * before it and pushed about a little, as stuffed cloth is. The rings of the
 * band round its side are not: a seam is sewn straight.
 */
const bedRing = (
  [x, y, z]: Vec,
  [reach, height]: BedRing,
  soft: number | null
): Vec[] => {
  const ring = levelRing(
    [x, y + height, z],
    BED_RADIUS * reach,
    BED_RADIUS * reach,
    { sides: BED_SIDES, turn: soft !== null && soft % 2 === 1 ? 0.5 : 0 }
  );

  return soft === null
    ? ring
    : ring.map(([px, py, pz], side): Vec => [px, py + moved(soft, side), pz]);
};

/** The band round the cushion's side: its underside, its cloth, its piping. */
const bedSide = (ring: number, side: number): Rgb => {
  if (ring === 0) {
    return CUSHION_UNDER;
  }

  return ring === BED_SEAM - 1
    ? CUSHION_PIPING
    : vary(CUSHION_SIDE, hashUnit(ring + 7, side), 0.03);
};

/** How much darker the cloth is down in the dip round the button. */
const DIP_SHADE = 0.87;

/** The bands of the top, counted in from the seam, that are the dip's walls. */
const DIP_FROM = 3;
const DIP_TO = 5;

const bedTop = (ring: number, side: number): Rgb => {
  const cloth = vary(CUSHION, hashUnit(ring + 50, side), 0.04);

  return ring >= DIP_FROM && ring < DIP_TO ? shade(cloth, DIP_SHADE) : cloth;
};

/** Where on the cushion's side its label is sewn, going round from the east. */
const LABEL_ROUND = (TAU * 2.5) / BED_SIDES;

export const buildBed = (site: Site): void => {
  const at = onGround(site, BED_AT);

  const side = createForm();
  loft(
    side,
    BED_RINGS.slice(0, BED_SEAM + 1).map((ring) => bedRing(at, ring, null)),
    { side: bedSide }
  );
  add(site.solid, facingOut(side));

  // The top is stretched from the seam, which is straight, in to the button.
  const rings = BED_RINGS.slice(BED_SEAM).map((ring, index) =>
    bedRing(at, ring, index === 0 ? null : index)
  );

  const top = createForm();
  loft(top, rings, { side: bedTop });
  const middle: Vec = [at[0], at[1] + BED_MIDDLE, at[2]];
  const button = rings.at(-1) ?? [];

  for (const [index, point] of button.entries()) {
    const next = button[(index + 1) % button.length];

    if (next) {
      triangle(top, middle, point, next, bedTop(rings.length, index));
    }
  }

  add(site.solid, facingUp(top));

  // A small cloth label, sewn into the side.
  const out = BED_RADIUS * Math.cos(Math.PI / BED_SIDES) + 0.002;
  box(
    site.solid,
    [
      at[0] + Math.cos(LABEL_ROUND) * out,
      at[1] + 0.075,
      at[2] + Math.sin(LABEL_ROUND) * out,
    ],
    [0.075, 0.11, 0.02],
    CANVAS,
    Math.PI / 2 - LABEL_ROUND
  );
};

/** How many stones ring the pool, and which way round is left open. */
const RIM_STONES = 13;
const OPEN_TOWARDS = -Math.PI / 2;
const OPEN_WIDTH = 0.5;

export const ringPool = (site: Site): void => {
  for (let index = 0; index < RIM_STONES; index += 1) {
    const round = ((index + hashUnit(index, 21) * 0.5) / RIM_STONES) * TAU;

    const off = Math.abs(
      Math.atan2(Math.sin(round - OPEN_TOWARDS), Math.cos(round - OPEN_TOWARDS))
    );

    if (off > OPEN_WIDTH) {
      const reach = 1.06 + hashUnit(index, 22) * 0.14;

      const spot = toGround({
        x: POOL.x + Math.cos(round) * POOL.radiusX * reach,
        y: POOL.y + Math.sin(round) * POOL.radiusY * reach,
      });

      ledge(
        site.solid,
        [spot.x, POOL_LEVEL, spot.z],
        [
          0.5 + hashUnit(index, 23) * 0.5,
          0.12 + hashUnit(index, 24) * 0.2,
          0.9,
        ],
        index + 700
      );
    }
  }

  // Tube worms along the far side, where the warm water comes up.
  for (let index = 0; index < 13; index += 1) {
    const round = 0.4 + index * 0.19 + hashUnit(index, 31) * 0.12;
    const out = 0.9 + hashUnit(index, 33) * 0.1;

    const spot = toGround({
      x: POOL.x + Math.cos(round) * POOL.radiusX * out,
      y: POOL.y + Math.sin(round) * POOL.radiusY * out,
    });

    growTubeWorms(
      site.growing,
      [spot.x, POOL_LEVEL - 0.1, spot.z],
      0.55 + hashUnit(index, 32) * 0.45,
      index + 720
    );
  }
};
