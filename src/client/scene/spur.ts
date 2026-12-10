import { Matrix4 } from "three";

import { hashUnit } from "../../world/random.ts";
import { heightAt } from "./ground.ts";
import { rooted } from "./growth.ts";
import { METRES_PER_UNIT, SPUR, onSpur, toGround } from "./island.ts";
import { add, beam, createForm, slab } from "./kit.ts";
import type { Form, Outline, Vec } from "./kit.ts";
import {
  CORAL_ORANGE,
  CORAL_YELLOW,
  ROCK_WET,
  SEA_WHIP,
  SEA_WHIP_PALE,
  SPONGE,
  STONE_FACE,
  STONE_PALE,
  blend,
  vary,
} from "./palette.ts";
import { ledge } from "./props.ts";
import { brainCoral, tubeSponge } from "./reef.ts";
import { createPiece, setDown } from "./site.ts";
import type { Site } from "./site.ts";

/**
 * The spur at the Pass: a long ledge of the reef's own rock that runs out
 * from the wall into the gap, worn flat on top, which is where the turtle
 * rests on its way through and where Kotako sits to watch for it. It
 * stands on the sea floor all the way down, steps of rock lie against its
 * sides with a sponge or a coral on them, and sea whips grow along both
 * its edges, all bent the same way by the water that comes through. It is
 * built along its own length, which is +x, from where it leaves the reef.
 */

const START = SPUR.start * METRES_PER_UNIT;
const LENGTH = SPUR.length * METRES_PER_UNIT;
const HALF_WIDTH = SPUR.halfWidth * METRES_PER_UNIT;

/** How long each length of the spur's rock is, and how far they overlap. */
const STONE = 2.4;
const OVERLAP = 0.12;

/** How far past the flat of its top the rock reaches, at the least and most. */
const PAST: readonly [number, number] = [0.05, 0.4];

/** How far under the sea floor the rock goes, so none shows its underside. */
const SUNK = 0.6;

/** How far below the flat of the top a length of rock may lie, in metres. */
const WORN = 0.012;

const between = (low: number, high: number, chance: number): number =>
  low + (high - low) * chance;

/** How high the sea floor is under a spot on the spur. */
const bedUnder = (along: number, across: number): number =>
  heightAt(onSpur(along / METRES_PER_UNIT, across / METRES_PER_UNIT));

/** How many lengths of rock the spur is made of. */
export const STONES = Math.ceil((LENGTH - START) / STONE);

/** The outline of one length of the spur's rock, about the spur's own line. */
export const stoneOutline = (index: number): Outline => {
  const from = START + index * STONE - OVERLAP;
  const to = Math.min(LENGTH, START + (index + 1) * STONE) + OVERLAP;
  const middle = (from + to) / 2;

  const out = (turn: number): number =>
    HALF_WIDTH + between(...PAST, hashUnit(index + 41, turn));

  return [
    [from, -out(1)],
    [middle, -out(2)],
    [to, -out(3)],
    [to, out(4)],
    [middle, out(5)],
    [from, out(6)],
  ];
};

/** The rock of the spur itself, a length at a time, down to the sea floor. */
const layRock = (into: Form): void => {
  for (let index = 0; index < STONES; index += 1) {
    const outline = stoneOutline(index);

    const bed = Math.min(
      ...outline.map(([along, across]) => bedUnder(along, across))
    );

    slab(into, outline, [bed - SUNK, SPUR.top - hashUnit(index, 43) * WORN], {
      bevel: 0.09,
      side: vary(blend(STONE_FACE, ROCK_WET, 0.35), hashUnit(index, 44), 0.06),
      top: vary(STONE_PALE, hashUnit(index, 45), 0.04),
    });
  }
};

interface Step {
  /** Where it lies: how far along the spur, and to which side of it. */
  along: number;
  side: -1 | 1;
  /** How far it reaches, and how far below the top of the spur its own is. */
  reach: number;
  below: number;
}

/**
 * The steps of rock against the spur's sides. The side the turtle comes in
 * on has small ones, close in, so that it has clear water to lie in.
 */
const STEPS: readonly Step[] = [
  { along: 2.6, below: 0.5, reach: 0.95, side: 1 },
  { along: 5.4, below: 1.1, reach: 0.8, side: 1 },
  { along: 9.2, below: 0.7, reach: 1, side: 1 },
  { along: 12.6, below: 1.5, reach: 0.9, side: 1 },
  { along: 16.4, below: 0.9, reach: 0.85, side: 1 },
  { along: 3.8, below: 0.8, reach: 0.5, side: -1 },
  { along: 10.4, below: 1.2, reach: 0.45, side: -1 },
];

/** How far out from the edge of the top a step's middle lies, in metres. */
const STEP_OUT = 0.55;

/** What has grown on each of the bigger steps, in turn. */
const GROWN = [
  (seed: number): Form => tubeSponge(seed, SPONGE),
  (seed: number): Form => brainCoral(seed, CORAL_YELLOW),
  (seed: number): Form => tubeSponge(seed, CORAL_ORANGE),
] as const;

/** A step has to reach this far for anything to have grown on it. */
const GROWN_FROM = 0.7;

const laySteps = (into: Form): void => {
  for (const [index, step] of STEPS.entries()) {
    const across = step.side * (HALF_WIDTH + STEP_OUT);
    const top = SPUR.top - step.below;
    const bed = bedUnder(step.along, across);

    ledge(
      into,
      [step.along, top - 0.3, across],
      [step.reach, 0.3, Math.max(0.3, top - 0.3 - bed + SUNK)],
      1200 + index,
      {
        side: blend(STONE_FACE, ROCK_WET, 0.5),
        top: blend(STONE_PALE, ROCK_WET, 0.2),
      }
    );

    if (step.reach >= GROWN_FROM) {
      const grow = GROWN[index % GROWN.length] ?? GROWN[0];

      add(
        into,
        grow(1220 + index),
        new Matrix4()
          .makeScale(0.6, 0.6, 0.6)
          .setPosition(step.along, top, across + step.side * 0.15)
      );
    }
  }
};

/** How far apart the sea whips stand along each edge, in metres. */
const WHIP_GAP = 2.3;

/** How far in from the edge of the top a sea whip is rooted. */
const WHIP_IN = 0.12;

/** How tall a sea whip stands, shortest and tallest, in metres. */
const WHIP_TALL: readonly [number, number] = [0.75, 1.3];

/** How far a sea whip is bent over, all of them the same way. */
const WHIP_BENT = 0.3;

/** How far a sea whip moves in a full current, as a share of its height. */
const WHIP_SWAY = 0.2;

/** How far along the spur Kotako stands to meet the turtle, in map units. */
export const MEETING_ALONG = 72;

/** How far along the spur the sea whips keep from there, in metres. */
const OFF_MEETING = 2.4;
const MEETING = MEETING_ALONG * METRES_PER_UNIT;

export interface Whip {
  /** Where it is rooted: how far along the spur, and across it. */
  along: number;
  across: number;
  height: number;
}

/**
 * The sea whips, along both edges of the top. None stands between Kotako
 * and the turtle it has come to meet, which lies off the side that is
 * across the spur the other way.
 */
export const WHIPS: readonly Whip[] = [-1, 1].flatMap((side) => {
  const found: Whip[] = [];

  for (let along = START + 0.9; along < LENGTH - 0.4; along += WHIP_GAP) {
    const seed = Math.round(along * 10) + side * 7;
    const at = along + (hashUnit(seed, 51) - 0.5) * 0.8;

    if (side > 0 || Math.abs(at - MEETING) > OFF_MEETING) {
      found.push({
        across: side * (HALF_WIDTH - WHIP_IN),
        along: at,
        height: between(...WHIP_TALL, hashUnit(seed, 52)),
      });
    }
  }

  return found;
});

/** How many lengths a sea whip is drawn in. */
const WHIP_LENGTHS = 3;

/** One sea whip, about its own foot: a thin stem that bends over as it climbs. */
const whip = (height: number, seed: number): Form => {
  const form = createForm();
  const colour = blend(SEA_WHIP, SEA_WHIP_PALE, hashUnit(seed, 53));
  let at: Vec = [0, -0.05, 0];

  for (let length = 1; length <= WHIP_LENGTHS; length += 1) {
    const up = length / WHIP_LENGTHS;

    const to: Vec = [
      height * WHIP_BENT * up * up,
      height * up,
      (hashUnit(seed, 54 + length) - 0.5) * 0.06,
    ];

    const girth = 0.05 * (1.15 - up * 0.6);
    beam(form, at, to, [girth, girth * 0.8], vary(colour, up, 0.08), 4);
    at = to;
  }

  return form;
};

/** Builds the spur, and sets it down where it leaves the reef. */
export const buildSpur = (site: Site): void => {
  const piece = createPiece();
  layRock(piece.solid);
  laySteps(piece.solid);

  const origin = toGround(onSpur(0, 0));
  setDown(site, piece, [origin.x, 0, origin.z], -SPUR.angle);

  // What grows is set down by itself, as it moves in the current.
  const turned = new Matrix4()
    .makeRotationY(-SPUR.angle)
    .setPosition(origin.x, 0, origin.z);

  for (const [index, { along, across, height }] of WHIPS.entries()) {
    const placed = createForm();

    add(
      placed,
      whip(height, 1300 + index),
      new Matrix4()
        .copy(turned)
        .multiply(new Matrix4().makeTranslation(along, SPUR.top, across))
    );
    rooted(site.growing, placed, {
      foot: SPUR.top,
      height,
      reach: height * WHIP_SWAY,
      stiff: 0.1,
    });
  }
};
