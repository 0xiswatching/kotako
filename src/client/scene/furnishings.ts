import { hashUnit } from "../../world/random.ts";
import { POOL_LEVEL } from "./ground.ts";
import { hung } from "./growth.ts";
import { NEST, POOL, toGround } from "./island.ts";
import {
  add,
  beam,
  box,
  createShape,
  facingIn,
  facingOut,
  loft,
  triangle,
} from "./kit.ts";
import type { Vec } from "./kit.ts";
import { FLAG_AT, SPOTS } from "./layout.ts";
import { TAU } from "./maths.ts";
import {
  STRAW,
  STRAW_DARK,
  TERRACOTTA,
  TIMBER,
  TIMBER_DARK,
  TIMBER_PALE,
  blend,
  shade,
  vary,
} from "./palette.ts";
import type { Rgb } from "./palette.ts";
import { growReeds } from "./plants.ts";
import { boulder, lantern, ledge } from "./props.ts";
import { createPiece, onGround, setDown } from "./site.ts";
import type { Site } from "./site.ts";

/**
 * The smaller things that make each place what it is: the nest in the
 * Hollow, the stones round the pool at the Soak, the flag at the Lookout
 * and what the tide left at the Cove.
 */

/** How many sides the nest's rim has, and how far out its crest is. */
const NEST_SIDES = 11;
const NEST_CREST = 0.84;

/** A ring of the nest's rim, a little uneven, as straw is. */
const strawRing = (
  [x, y, z]: Vec,
  radius: number,
  lift: number,
  seed: number
): Vec[] =>
  Array.from({ length: NEST_SIDES }, (_, index): Vec => {
    const round = ((index + (seed % 2) * 0.5) / NEST_SIDES) * TAU;
    const reach = radius * (0.93 + hashUnit(seed, index) * 0.14);
    return [
      x + Math.cos(round) * reach,
      y + lift * (0.85 + hashUnit(seed + 9, index) * 0.3),
      z + Math.sin(round) * reach,
    ];
  });

const straw = (ring: number, side: number): Rgb =>
  vary(blend(STRAW_DARK, STRAW, hashUnit(ring + 3, side)), side / 11, 0.05);

const buildNest = (site: Site): void => {
  const at = onGround(site, SPOTS.sleeping?.at ?? NEST);
  const crest = strawRing(at, NEST_CREST, 0.24, 2);

  const outside = createShape();
  loft(
    outside,
    [
      strawRing(at, NEST_CREST + 0.26, -0.1, 0),
      strawRing(at, NEST_CREST + 0.2, 0.12, 1),
      crest,
    ],
    { side: straw }
  );
  add(site.solid, facingOut(outside));

  const inside = createShape();
  loft(inside, [crest, strawRing(at, NEST_CREST - 0.24, 0.04, 3)], {
    end: STRAW,
    side: (ring, side) => shade(straw(ring + 5, side), 0.92),
  });
  add(site.solid, facingIn(inside));

  // A few stalks that stick out.
  for (let index = 0; index < 7; index += 1) {
    const round = hashUnit(index, 61) * TAU;
    const from: Vec = [
      at[0] + Math.cos(round) * NEST_CREST,
      at[1] + 0.16,
      at[2] + Math.sin(round) * NEST_CREST,
    ];
    beam(
      site.solid,
      from,
      [
        from[0] + Math.cos(round + 0.9) * 0.42,
        from[1] + 0.05 + hashUnit(index, 62) * 0.12,
        from[2] + Math.sin(round + 0.9) * 0.42,
      ],
      0.035,
      STRAW
    );
  }

  // A lantern on a post, to come home to.
  const piece = createPiece();
  beam(piece.solid, [0, -0.3, 0], [0, 1.5, 0], [0.13, 0.1], TIMBER);
  beam(piece.solid, [0, 1.42, 0], [0.42, 1.42, 0], 0.07, TIMBER_DARK);
  lantern(piece, [0.36, 1.4, 0]);
  setDown(site, piece, onGround(site, { x: NEST.x + 13, y: NEST.y - 11 }), 0.6);
};

/** How many stones ring the pool, and which way round is left open. */
const RIM_STONES = 13;
const OPEN_TOWARDS = -Math.PI / 2;
const OPEN_WIDTH = 0.5;

const ringPool = (site: Site): void => {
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
  // Reeds along the far side.
  for (let index = 0; index < 13; index += 1) {
    const round = 0.4 + index * 0.19 + hashUnit(index, 31) * 0.12;
    const out = 0.9 + hashUnit(index, 33) * 0.1;
    const spot = toGround({
      x: POOL.x + Math.cos(round) * POOL.radiusX * out,
      y: POOL.y + Math.sin(round) * POOL.radiusY * out,
    });
    growReeds(
      site.growing,
      [spot.x, POOL_LEVEL - 0.1, spot.z],
      0.9 + hashUnit(index, 32) * 0.7,
      index + 720
    );
  }
};

const POLE = 4.4;
/** How long the flag is, and how many strips it is cut into. */
const FLAG_LONG = 1.5;
const FLAG_STRIPS = 6;

const raiseFlag = (site: Site): void => {
  const [x, y, z] = onGround(site, FLAG_AT);
  for (const [index, radius] of [0.62, 0.44, 0.28].entries()) {
    ledge(
      site.solid,
      [x, y + index * 0.16, z],
      [radius, 0.16, 0.3],
      index + 800
    );
  }
  beam(site.solid, [x, y, z], [x, y + POLE, z], [0.14, 0.08], TIMBER);
  // The flag is a pennant, cut into strips so that it can ripple.
  const cloth = createShape();
  const edge = (share: number, sign: number): Vec => [
    x + share * FLAG_LONG,
    y + POLE - 0.48 + sign * 0.38 * (1 - share),
    z + share * FLAG_LONG * 0.2,
  ];
  for (let strip = 0; strip < FLAG_STRIPS; strip += 1) {
    const from = strip / FLAG_STRIPS;
    const to = (strip + 1) / FLAG_STRIPS;
    const colour = shade(TERRACOTTA, strip % 2 === 0 ? 1 : 0.94);
    const corners = [
      edge(from, 1),
      edge(from, -1),
      edge(to, -1),
      edge(to, 1),
    ] as const;
    const [a, b, c, d] = corners;
    triangle(cloth, a, b, c, colour);
    triangle(cloth, a, c, d, colour);
    triangle(cloth, a, c, b, shade(colour, 0.9));
    triangle(cloth, a, d, c, shade(colour, 0.9));
  }
  hung(site.growing, cloth, (clothX) => ((clothX - x) / FLAG_LONG) * 0.36);
};

const strewCove = (site: Site): void => {
  const log = onGround(site, { x: 342, y: 548 });
  beam(
    site.solid,
    [log[0] - 1.1, log[1] + 0.1, log[2] - 0.3],
    [log[0] + 1.2, log[1] + 0.16, log[2] + 0.4],
    [0.3, 0.2],
    TIMBER_PALE,
    6
  );
  for (const [index, at] of [
    { x: 226, y: 566 },
    { x: 238, y: 578 },
    { x: 372, y: 570 },
    { x: 360, y: 584 },
  ].entries()) {
    boulder(
      site.solid,
      onGround(site, at),
      0.5 + (index % 2) * 0.35,
      index + 900
    );
  }
  box(
    site.solid,
    onGround(site, { x: 258, y: 532 }),
    [0.5, 0.36, 0.5],
    TIMBER_PALE,
    0.4
  );
};

/** Furnishes each place. */
export const furnish = (site: Site): void => {
  buildNest(site);
  ringPool(site);
  raiseFlag(site);
  strewCove(site);
};
