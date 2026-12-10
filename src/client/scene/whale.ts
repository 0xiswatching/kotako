import { BufferAttribute, BufferGeometry, Mesh } from "three";
import type { Material } from "three";

import { face } from "./fish.ts";
import { add, blob, createForm, facingOut, loft, triangle } from "./kit.ts";
import type { Form, Vec } from "./kit.ts";
import { TAU, clamp, mix } from "./maths.ts";
import type { Rgb } from "./palette.ts";
import {
  CATCHLIGHT,
  EYE,
  WHALE_BACK,
  WHALE_BACK_DEEP,
  WHALE_BELLY,
  WHALE_BLUSH,
  WHALE_GROOVE,
  shade,
} from "./palette.ts";

/**
 * The whale that goes by over the reef, and the calf that keeps at its side.
 * It is a round, soft thing: a blue back, a belly the cream of a shell with
 * a groove down each side of it, a small dark eye over the corner of a mouth
 * that turns up, and pink in its cheek. It swims a slow figure of eight high
 * over the whole reef, so that it comes by over the middle every few
 * minutes and over each end in turn, and the water it is seen through hides
 * it when it is far off, as it does everything. A round is a whole number
 * of them to the day, so that it is where it was at the same hour tomorrow.
 *
 * Both of them are one mesh, and every corner of it is moved each frame, as
 * the fish are: that is how the tail beats and the flippers row.
 */

/** How long the whale is, and its calf, nose to flukes, in metres. */
export const WHALE_LONG = 10;
export const CALF_LONG = 4.4;

/** How long one round of the reef takes it, in seconds. */
export const WHALE_ROUND = 300;

/** How far east and west of the reef's middle its round goes, and north and south. */
const ROUND_ACROSS = 74;
const ROUND_DOWN = 40;

/** How high its middle swims, and how far it rises and falls about that. */
const ROUND_HIGH = 9;
const ROUND_SWELL = 1.2;

/** How many times it rises and falls in a round. */
const SWELLS = 3;

/** One of the two of them, at a time. Lengths are in metres. */
export interface Whale {
  /** Where its middle is, in the scene. */
  at: Vec;
  /** The way it swims, as an angle on the map: 0 is east, and it turns south. */
  heading: number;
  /** How far its nose is up or down, and how far it leans into its turn. */
  pitch: number;
  roll: number;
  /** How long it is. */
  long: number;
  /** How far through its stroke it is, as an angle. */
  stroke: number;
}

/** Which of the two a whale is. */
export const WHALES = ["mother", "calf"] as const;

export type WhaleName = (typeof WHALES)[number];

/** How fast each of them beats its tail, as an angle a second. */
const BEAT: Readonly<Record<WhaleName, number>> = { calf: 1.9, mother: 1.05 };

/**
 * Where the calf keeps beside its mother: this far behind her on the round,
 * in seconds, this far out to her side and this far below her.
 */
const CALF_BEHIND = 1.5;
const CALF_ASIDE = 3.6;
const CALF_BELOW = 1.5;

/** How far the calf wanders from its place, and how slowly. */
const CALF_STRAYS = 0.7;
const CALF_WANDER = 0.23;

/** Where the round is at a time. It is a figure of eight, lying east to west. */
const roundAt = (seconds: number): Vec => {
  const turn = (seconds / WHALE_ROUND) * TAU;

  return [
    Math.sin(turn) * ROUND_ACROSS,
    ROUND_HIGH + Math.sin(turn * SWELLS) * ROUND_SWELL,
    Math.sin(turn * 2) * ROUND_DOWN,
  ];
};

/** How far ahead it is looked for, to tell which way it is going. */
const AHEAD = 0.5;

/** How far it leans for how fast it turns, and the most that it leans. */
const LEAN = 4;
const MOST_LEAN = 0.3;

const headingAt = (seconds: number): number => {
  const [x, , z] = roundAt(seconds);
  const [nextX, , nextZ] = roundAt(seconds + AHEAD);

  return Math.atan2(nextZ - z, nextX - x);
};

/** The shortest turn from one way to another. */
const turned = (from: number, to: number): number =>
  Math.atan2(Math.sin(to - from), Math.cos(to - from));

/**
 * Where one of the two is, and how it is turned. `round` is how far into its
 * round the whale is, in seconds, and `seconds` the time its tail beats to
 * and its calf wanders by, which is the same unless it is given.
 */
export const whaleAt = (
  who: WhaleName,
  round: number,
  seconds = round
): Whale => {
  const calf = who === "calf";
  const when = calf ? round - CALF_BEHIND : round;
  const [x, y, z] = roundAt(when);
  const [aheadX, aheadY, aheadZ] = roundAt(when + AHEAD);
  const heading = headingAt(when);
  const turning = turned(heading, headingAt(when + AHEAD)) / AHEAD;

  const aside = calf
    ? CALF_ASIDE + Math.sin(seconds * CALF_WANDER) * CALF_STRAYS
    : 0;

  const below = calf
    ? CALF_BELOW + Math.sin(seconds * CALF_WANDER * 1.7) * CALF_STRAYS
    : 0;

  return {
    at: [
      x - Math.sin(heading) * aside,
      y - below,
      z + Math.cos(heading) * aside,
    ],
    heading,
    long: calf ? CALF_LONG : WHALE_LONG,
    pitch: Math.atan2(aheadY - y, Math.hypot(aheadX - x, aheadZ - z)),
    roll: clamp(turning * LEAN, -MOST_LEAN, MOST_LEAN),
    stroke: seconds * BEAT[who],
  };
};

/**
 * The whale's body from its tail to its nose, for a whale one metre long:
 * how far along it each ring is, how far the ring reaches up and to the
 * side, and how far its middle is above the line through the whale.
 */
const RINGS: readonly (readonly [
  along: number,
  high: number,
  wide: number,
  lifted: number,
])[] = [
  [-0.47, 0.028, 0.024, 0.03],
  [-0.37, 0.056, 0.048, 0.024],
  [-0.24, 0.105, 0.098, 0.012],
  [-0.09, 0.155, 0.16, 0.002],
  [0.08, 0.185, 0.195, -0.004],
  [0.24, 0.188, 0.198, -0.006],
  [0.37, 0.165, 0.176, -0.004],
  [0.455, 0.118, 0.13, 0],
  [0.5, 0.045, 0.055, 0.004],
];

/** How many sides the body has, going round it. */
const SIDES = 10;

/** The rings in front of this one have the grooves of its throat. */
const THROAT_FROM = 2;

/** Where on the body's skin a spot is, by how far along and how far round. */
const skin = (along: number, round: number, proud = 1): Vec => {
  let ring: readonly [number, number, number] = [0, 0, 0];

  for (const [index, [from, high, wide, lifted]] of RINGS.entries()) {
    const [to, highTo, wideTo, liftedTo] = RINGS[index + 1] ?? [
      from,
      high,
      wide,
      lifted,
    ];

    if (along >= from && along <= to) {
      const share = to === from ? 0 : (along - from) / (to - from);
      ring = [
        mix(high, highTo, share),
        mix(wide, wideTo, share),
        mix(lifted, liftedTo, share),
      ];
    }
  }

  return [
    along,
    ring[2] + Math.cos(round) * ring[0] * proud,
    Math.sin(round) * ring[1] * proud,
  ];
};

/** An angle round the body, given in degrees down from the top of its back. */
const down = (degrees: number): number => (degrees / 360) * TAU;

/**
 * How much lighter than its colours its belly is drawn. It is lit only by
 * what comes up off the sand, which is little, and it is the pale of it
 * that is seen from underneath.
 */
const BELLY_LIT = 1.4;
const BELLY = shade(WHALE_BELLY, BELLY_LIT);
const GROOVE = shade(WHALE_GROOVE, BELLY_LIT);

/**
 * The colour of a facet of the body, by its ring and its side. The top of
 * the back is the deepest blue, the flanks down to the middle are blue, and
 * what is under that is the belly, with a groove down each side of it from
 * the chin back.
 */
const skinColour = (ring: number, side: number): Rgb => {
  // Side 9 is the facet along the top, and side 4 the one along the bottom.
  const fromTop = Math.min(side + 1, SIDES - 1 - side);

  if (fromTop === 0) {
    return WHALE_BACK_DEEP;
  }

  if (fromTop <= 2) {
    return WHALE_BACK;
  }

  return fromTop === 4 && ring >= THROAT_FROM ? GROOVE : BELLY;
};

/**
 * A flat piece that is one colour from above and another from below, such
 * as a flipper: blue as the back is, and pale underneath.
 */
const blade = (into: Form, a: Vec, b: Vec, c: Vec): void => {
  // Which way round its corners go seen from above settles which is which.
  const up = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
  const [over, under] = up > 0 ? [WHALE_BACK, BELLY] : [BELLY, WHALE_BACK];

  triangle(into, a, b, c, over);
  triangle(into, a, c, b, under);
};

/** A flat piece that is the same colour from both sides. */
const patch = (into: Form, a: Vec, b: Vec, c: Vec, colour: Rgb): void => {
  triangle(into, a, b, c, colour);
  triangle(into, a, c, b, colour);
};

/** How far off the skin what is drawn on it stands, as a share of its girth. */
const PROUD = 1.035;

/** Where the eye is: how far along the whale, and how far round from its back. */
const EYE_ALONG = 0.335;
const EYE_ROUND = 74;

/** The mouth, from the chin back to its corner, which turns up under the eye. */
const MOUTH: readonly (readonly [along: number, round: number])[] = [
  [0.492, 97],
  [0.46, 102],
  [0.425, 104],
  [0.39, 102],
  [0.365, 96],
  [0.35, 88],
];

/** How wide the line of the mouth is, as an angle round the body. */
const LIP = 3.2;

/** The eye, the mouth, and the pink in its cheek, on one side of its head. */
const cheek = (form: Form, side: 1 | -1): void => {
  const dark = shade(WHALE_BACK_DEEP, 0.42);

  for (const [index, [along, round]] of MOUTH.entries()) {
    const next = MOUTH[index + 1];

    if (next) {
      const a = skin(along, side * down(round - LIP), PROUD);
      const b = skin(along, side * down(round + LIP), PROUD);
      const c = skin(next[0], side * down(next[1] + LIP), PROUD);
      const d = skin(next[0], side * down(next[1] - LIP), PROUD);

      patch(form, a, b, c, dark);
      patch(form, a, c, d, dark);
    }
  }

  const eye = createForm();
  const [x, y, z] = skin(EYE_ALONG, side * down(EYE_ROUND));

  blob(eye, [x, y, z], {
    colour: () => EYE,
    radius: [0.025, 0.028, 0.014],
    roughness: 0,
    seed: 5,
  });

  add(form, facingOut(eye));

  // The light in its eye, up and forward of the middle of it.
  patch(
    form,
    [x + 0.02, y + 0.012, z + side * 0.016],
    [x + 0.004, y + 0.022, z + side * 0.017],
    [x + 0.006, y + 0.003, z + side * 0.017],
    CATCHLIGHT
  );

  // The pink of its cheek, under the eye and behind the corner of its mouth.
  const blush = (along: number, round: number): Vec =>
    skin(along, side * down(round), PROUD);

  patch(form, blush(0.32, 90), blush(0.29, 98), blush(0.262, 90), WHALE_BLUSH);
  patch(form, blush(0.32, 90), blush(0.262, 90), blush(0.291, 83), WHALE_BLUSH);
};

/** How far out from the whale's middle a flipper's tip is, and its flukes'. */
const FLIPPER_TIP = 0.36;
const FLUKE_TIP = 0.21;

/** One whale a metre long, its nose towards +x and its middle at the origin. */
export const whaleForm = (): Form => {
  const body = createForm();

  loft(
    body,
    RINGS.map(([along]) =>
      Array.from({ length: SIDES }, (_, side): Vec =>
        skin(along, ((side + 0.5) / SIDES) * TAU)
      )
    ),
    { end: WHALE_BACK, side: skinColour, start: WHALE_BACK }
  );

  const form = facingOut(body);

  // The little fin on its back.
  const [, ridge] = skin(-0.2, 0);

  patch(
    form,
    [-0.13, ridge + 0.012, 0],
    [-0.27, ridge - 0.012, 0],
    [-0.25, ridge + 0.05, 0],
    WHALE_BACK_DEEP
  );

  for (const side of [1, -1] as const) {
    cheek(form, side);

    // A flipper: a paddle out from low on its side, swept back.
    const front = skin(0.25, side * down(120), 0.9);
    const back = skin(0.12, side * down(120), 0.9);
    const elbow: Vec = [0.15, -0.16, side * 0.3];
    const tip: Vec = [0, -0.21, side * FLIPPER_TIP];

    blade(form, front, elbow, back);
    blade(form, elbow, tip, back);

    // Half of its flukes: out from the end of its tail, and swept back too.
    const root: Vec = [-0.44, 0.03, 0];
    const notch: Vec = [-0.515, 0.03, 0];
    const lead: Vec = [-0.47, 0.03, side * 0.11];
    const end: Vec = [-0.575, 0.03, side * FLUKE_TIP];

    blade(form, root, lead, notch);
    blade(form, lead, end, notch);
  }

  return form;
};

/** How far the flukes beat up and down, as a share of the whale's length. */
const BEATS = 0.075;

/** How far down the body the beat has got by the flukes, as an angle. */
const WAVE = 1.7;

/** How far the tips of its flippers row, as a share of its length. */
const ROWS = 0.05;

/** How far its whole body rises and falls with each beat. */
const HEAVES = 0.012;

/** Behind this far along it, nothing out at the side is a flipper. */
const FLIPPERS_FROM = -0.1;

/** How far out the body itself reaches, past which is flipper. */
const BODY_WIDE = 0.2;

/** A whale in the mesh: which of them it is, and where its numbers begin. */
interface Drawn {
  who: WhaleName;
  from: number;
}

/**
 * Writes one whale into the mesh: its tail bent to its beat, its flippers
 * rowed, and the whole of it turned and set where it is.
 */
export const place = (
  still: Float32Array,
  from: number,
  { at, heading, long, pitch, roll, stroke }: Whale,
  positions: Float32Array
): void => {
  const nose = Math.sin(pitch);
  const level = Math.cos(pitch);
  const south = Math.sin(heading);
  const east = Math.cos(heading);
  const tipped = Math.sin(roll);
  const upright = Math.cos(roll);
  const heave = Math.sin(stroke - 0.6) * HEAVES;

  for (let corner = 0; corner < still.length; corner += 3) {
    const along = still[corner] ?? 0;
    const side = still[corner + 2] ?? 0;
    // The beat grows from nothing at its middle to its whole reach at the flukes.
    const back = clamp(-along / 0.575, 0, 1);

    const rowed =
      along > FLIPPERS_FROM
        ? clamp((Math.abs(side) - BODY_WIDE) / (FLIPPER_TIP - BODY_WIDE), 0, 1)
        : 0;

    const high =
      (still[corner + 1] ?? 0) +
      heave +
      BEATS * back * back * Math.sin(stroke - back * WAVE) +
      ROWS * rowed * Math.sin(stroke - 1.1);

    // Leant into its turn, about the line through it from nose to tail.
    const up = high * upright - side * tipped;
    const out = (high * tipped + side * upright) * long;
    const forward = (along * level - up * nose) * long;
    const index = from + corner;

    positions[index] = at[0] + forward * east - out * south;
    positions[index + 1] = at[1] + (along * nose + up * level) * long;
    positions[index + 2] = at[2] + forward * south + out * east;
  }
};

/** How many seconds there are in an hour. */
const SECONDS_AN_HOUR = 3600;

export interface Whales {
  mesh: Mesh;
  /**
   * Moves the two of them on. Where it is on its round comes from the hour
   * on the reef's clock, so that everyone watching a reef sees its whale in
   * the same water, as they see Kotako in the same place. Its tail beats to
   * the scene's own clock.
   */
  update: (seconds: number, hour: number) => void;
}

/** Builds the whale and its calf. */
export const createWhales = (material: Material): Whales => {
  const form = whaleForm();
  const still = new Float32Array(form.positions);

  const drawn: Drawn[] = WHALES.map((who, index) => ({
    from: index * still.length,
    who,
  }));

  const positions = new Float32Array(still.length * drawn.length);
  const normals = new Float32Array(positions.length);
  const geometry = new BufferGeometry();
  const placed = new BufferAttribute(positions, 3);
  const facing = new BufferAttribute(normals, 3);
  geometry.setAttribute("position", placed);
  geometry.setAttribute("normal", facing);
  geometry.setAttribute(
    "color",
    new BufferAttribute(new Float32Array(drawn.flatMap(() => form.colours)), 3)
  );

  const mesh = new Mesh(geometry, material);
  // It is always somewhere over the reef, so it is never left out.
  mesh.frustumCulled = false;
  mesh.castShadow = true;

  const update = (seconds: number, hour: number): void => {
    const round = hour * SECONDS_AN_HOUR;

    for (const { from, who } of drawn) {
      place(still, from, whaleAt(who, round, seconds), positions);
    }

    face(positions, normals);
    placed.needsUpdate = true;
    facing.needsUpdate = true;
  };

  return { mesh, update };
};
