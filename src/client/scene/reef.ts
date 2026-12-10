import { PLACES } from "../../world/map.ts";
import type { Point } from "../../world/map.ts";
import { createRandom } from "../../world/random.ts";
import { BED_AT } from "./bed.ts";
import { inlandOf, nearestOnTracks } from "./ground.ts";
import { rooted } from "./growth.ts";
import { PATCH, POOL } from "./island.ts";
import {
  add,
  beam,
  blob,
  box,
  createForm,
  disc,
  facingOut,
  levelRing,
  loft,
  placedAt,
} from "./kit.ts";
import type { Form, Vec } from "./kit.ts";
import { CAFE, COMPUTER_AT, FLAG_AT, SHED, SHELTER, SPOTS } from "./layout.ts";
import { TAU } from "./maths.ts";
import type { Rgb } from "./palette.ts";
import {
  BUOY,
  CLAM_LIP,
  CLAM_LIP_DEEP,
  CLAM_SHELL,
  CONCRETE,
  CONCRETE_SHADE,
  CORAL_BONE,
  CORAL_ORANGE,
  CORAL_PINK,
  CORAL_VIOLET,
  CORAL_YELLOW,
  HULL,
  HULL_DARK,
  IRON,
  KELP,
  KELP_DARK,
  RUST,
  SCREEN,
  SPONGE,
  SPONGE_MOUTH,
  STONE_FACE,
  STONE_PALE,
  blend,
  vary,
} from "./palette.ts";
import { boulder, ledge } from "./props.ts";
import { offSight, offWays } from "./sight.ts";
import { createPiece, onGround, setDown, turnOf } from "./site.ts";
import type { Piece, Site } from "./site.ts";

/**
 * What makes the place a reef: the corals, sponges and weed that grow on
 * it, and what stands at each of its places. The Den is a hollow among
 * boulders with a slab over the back of it, the Wreck is the ribs of a
 * boat lying on the sand, the Mooring is the anchor block of a buoy with
 * its chain going up out of sight, and the Drop-off has a ledge to get
 * under and a sea fan beside it.
 */

type Random = () => number;

const between = (low: number, high: number, chance: number): number =>
  low + (high - low) * chance;

/** The colours corals come in. */
const CORALS: readonly Rgb[] = [
  CORAL_PINK,
  CORAL_ORANGE,
  CORAL_VIOLET,
  CORAL_YELLOW,
];

const pick = (random: Random): Rgb =>
  CORALS[Math.floor(random() * CORALS.length)] ?? CORAL_PINK;

/** How many times a coral forks before its tips. */
const FORKS = 2;

/** One branch of a coral, and everything that grows from the end of it. */
const branch = (
  into: Form,
  from: Vec,
  [round, up]: readonly [number, number],
  [length, thick]: readonly [number, number],
  forks: number,
  look: { random: Random; colour: Rgb; flat: number }
): void => {
  const to: Vec = [
    from[0] + Math.cos(up) * Math.cos(round) * length,
    from[1] + Math.sin(up) * length,
    from[2] + Math.cos(up) * Math.sin(round) * length * look.flat,
  ];

  beam(
    into,
    from,
    to,
    [thick, thick * 0.7],
    vary(look.colour, look.random(), 0.08),
    5
  );

  if (forks > 0) {
    for (const side of [-1, 1]) {
      branch(
        into,
        to,
        [
          round + side * between(0.5, 1.1, look.random()),
          up - between(-0.1, 0.3, look.random()),
        ],
        [length * 0.74, thick * 0.7],
        forks - 1,
        look
      );
    }
  }
};

/** A branching coral, standing at the origin about a metre high. */
export const branchCoral = (seed: number, colour: Rgb): Form => {
  const random = createRandom(seed);
  const form = createForm();

  for (let stem = 0; stem < 3; stem += 1) {
    branch(
      form,
      [0, 0, 0],
      [(stem / 3) * TAU + random(), between(0.9, 1.3, random())],
      [between(0.34, 0.46, random()), 0.13],
      FORKS,
      { colour, flat: 1, random }
    );
  }

  return form;
};

/**
 * A sea fan: a coral that grows flat, across the current, in a lace of
 * fine branches. It stands at the origin about two metres high.
 */
export const seaFan = (seed: number, colour: Rgb): Form => {
  const random = createRandom(seed);
  const form = createForm();

  for (const lean of [-0.5, 0, 0.5]) {
    branch(
      form,
      [0, 0, 0],
      [0, Math.PI / 2 + lean + (random() - 0.5) * 0.2],
      [between(0.6, 0.75, random()), 0.11],
      FORKS + 1,
      { colour, flat: 0.12, random }
    );
  }

  return form;
};

/** A clump of tube sponges, each open at the top. */
export const tubeSponge = (seed: number, colour: Rgb): Form => {
  const random = createRandom(seed);
  const form = createForm();
  const tubes = 3 + Math.floor(random() * 3);

  for (let tube = 0; tube < tubes; tube += 1) {
    const round = (tube / tubes) * TAU + random();
    const out = tube === 0 ? 0 : between(0.22, 0.4, random());
    const x = Math.cos(round) * out;
    const z = Math.sin(round) * out;
    const height = between(0.5, 1.3, random());
    const reach = between(0.13, 0.2, random());
    const part = createForm();

    loft(
      part,
      [
        levelRing([x, -0.1, z], reach * 0.7, reach * 0.7, { sides: 6 }),
        levelRing([x, height * 0.55, z], reach * 0.85, reach * 0.85, {
          sides: 6,
          turn: 0.5,
        }),
        levelRing([x, height, z], reach, reach, { sides: 6 }),
      ],
      {
        end: SPONGE_MOUTH,
        side: (ring, side) => vary(colour, (ring * 7 + side * 3) / 20, 0.08),
      }
    );
    add(form, facingOut(part));
  }

  return form;
};

/** A brain coral: a low dome, with its furrows left to the facets. */
export const brainCoral = (seed: number, colour: Rgb): Form => {
  const form = createForm();
  blob(form, [0, 0.12, 0], {
    colour: (roll) => vary(colour, roll, 0.1),
    detail: 1,
    radius: [0.6, 0.42, 0.6],
    roughness: 0.07,
    seed,
  });

  return form;
};

/** A table coral: a plate or two held out flat on a stem. */
export const tableCoral = (seed: number, colour: Rgb): Form => {
  const random = createRandom(seed);
  const form = createForm();
  const height = between(0.5, 0.8, random());
  beam(form, [0, -0.1, 0], [0.06, height, 0], [0.26, 0.16], CORAL_BONE, 5);
  disc(form, [0.06, height, 0], [between(0.7, 1, random()), 0.09], {
    side: vary(colour, 0.2, 0.1),
    top: colour,
  });
  disc(form, [-0.25, height + 0.2, 0.3], [between(0.35, 0.5, random()), 0.07], {
    side: vary(colour, 0.3, 0.1),
    top: vary(colour, 0.8, 0.1),
  });

  return form;
};

/** A giant clam, its two shells a little apart and its lips between them. */
export const clam = (seed: number): Form => {
  const form = createForm();
  blob(form, [0, 0.12, 0], {
    colour: (roll) => vary(CLAM_SHELL, roll, 0.06),
    radius: [0.62, 0.34, 0.42],
    roughness: 0.16,
    seed,
  });
  blob(form, [0, 0.4, 0], {
    colour: (roll) => blend(CLAM_LIP, CLAM_LIP_DEEP, roll),
    radius: [0.52, 0.1, 0.24],
    roughness: 0.3,
    seed: seed + 1,
  });

  return form;
};

/** How many lengths a blade of kelp is cut into. */
const KELP_LENGTHS = 6;

/** A stand of kelp: a few long blades, each wandering as it climbs. */
export const kelp = (seed: number): Form => {
  const random = createRandom(seed);
  const form = createForm();
  const blades = 3 + Math.floor(random() * 3);

  for (let blade = 0; blade < blades; blade += 1) {
    const height = between(2.6, 5.5, random());
    const step = height / KELP_LENGTHS;
    const colour = blend(KELP, KELP_DARK, random());
    let at: Vec = [(random() - 0.5) * 0.7, -0.1, (random() - 0.5) * 0.7];

    for (let length = 0; length < KELP_LENGTHS; length += 1) {
      const to: Vec = [
        at[0] + (random() - 0.5) * 0.5,
        at[1] + step,
        at[2] + (random() - 0.5) * 0.5,
      ];

      const taper = 1 - length / KELP_LENGTHS;
      beam(form, at, to, [0.05 + 0.13 * taper, 0.04 + 0.11 * taper], colour);
      at = to;
    }
  }

  return form;
};

/** How far each kind of thing moves in a full current, in metres. */
const KELP_SWAY = 1.1;
const FAN_SWAY = 0.28;

/** Sets a form down on the reef where it stands still. */
const setStill = (site: Site, form: Form, point: Point, turn = 0, size = 1) => {
  const [x, y, z] = onGround(site, point);
  add(site.solid, form, placedAt(x, y, z, turn, size));
};

/** Sets a form down on the reef where it moves with the current. */
const setSwaying = (
  site: Site,
  form: Form,
  point: Point,
  [height, reach]: readonly [number, number],
  turn = 0
): void => {
  const [x, y, z] = onGround(site, point);
  const placed = createForm();
  add(placed, form, placedAt(x, y, z, turn));
  rooted(site.growing, placed, { foot: y, height, reach, stiff: 0.08 });
};

/** A step out from a point on the map, in metres on the ground. */
const METRES = 5;

const offset = (point: Point, east: number, south: number): Point => ({
  x: point.x + east * METRES,
  y: point.y + south * METRES,
});

/**
 * The Den: boulders set round the back of the bed, and a slab across them
 * that Kotako can lie under. The front is left open. The doorstep of
 * stacked shells is the living layer's (`letterbox.ts`), since what is on it
 * comes and goes.
 */
const DEN_STONES = 7;
const DEN_REACH = 2.1;

const hollowDen = (site: Site): void => {
  for (let stone = 0; stone < DEN_STONES; stone += 1) {
    // Round the north of the bed, from the west of it to the east.
    const round = Math.PI + ((stone + 0.5) / DEN_STONES) * Math.PI;
    const size = between(0.75, 1.15, createRandom(900 + stone)());

    boulder(
      site.solid,
      onGround(
        site,
        offset(BED_AT, Math.cos(round) * DEN_REACH, Math.sin(round) * DEN_REACH)
      ),
      size,
      910 + stone
    );
  }

  const [x, y, z] = onGround(site, offset(BED_AT, 0, -2.1));
  ledge(site.solid, [x, y + 1.3, z], [1.35, 0.4, 0], 931);

  setStill(site, tubeSponge(941, CORAL_ORANGE), offset(BED_AT, -2.6, 0.9));
  setStill(site, brainCoral(942, CORAL_YELLOW), offset(BED_AT, 2.7, -0.4));
};

/** How long the wreck lies, how far its ribs stand apart, and how high. */
const WRECK_LONG = 7;
const RIBS = 8;
const RIB_HIGH = 2;

/**
 * The Wreck: a wooden boat on her side of the sand, her planking gone from
 * the near side so that her hold lies open. It is built about the middle
 * of the hold, with the open side to the north, as a building's front is.
 */
const wreckPiece = (): Piece => {
  const piece = createPiece();
  const half = WRECK_LONG / 2;
  const keel = 1.1;
  beam(piece.solid, [-half, 0.12, keel], [half, 0.12, keel], 0.3, HULL_DARK);
  // Her stem and her sternpost, raked out past the keel.
  beam(piece.solid, [half, 0.1, keel], [half + 0.7, 2.3, keel], 0.26, HULL);
  beam(piece.solid, [-half, 0.1, keel], [-half - 0.4, 1.8, keel], 0.26, HULL);

  for (let rib = 0; rib < RIBS; rib += 1) {
    const x = -half + ((rib + 0.5) / RIBS) * WRECK_LONG;
    const worn = createRandom(950 + rib)();
    const top = RIB_HIGH * between(0.7, 1, worn);

    // The far side stands, curving up and out from the keel.
    beam(
      piece.solid,
      [x, 0.12, keel],
      [x, top * 0.45, keel + 0.95],
      0.17,
      HULL
    );
    beam(
      piece.solid,
      [x, top * 0.45, keel + 0.95],
      [x, top, keel + 1.2],
      [0.17, 0.12],
      HULL
    );
    // The near side is broken off short, and lies low.
    beam(
      piece.solid,
      [x, 0.12, keel],
      [x, 0.3 + worn * 0.3, keel - 1.5 - worn * 0.6],
      [0.17, 0.11],
      HULL_DARK
    );
  }

  // What planking is left, along the far side.
  for (const [plank, high] of [0.5, 1.05, 1.55].entries()) {
    const from = -half + 0.3 + plank * 0.9;
    const out = keel + 1 + plank * 0.12;
    beam(
      piece.solid,
      [from, high, out],
      [half - 0.4 - plank * 0.5, high, out],
      [0.08, 0.3],
      vary(HULL, plank / 3, 0.1)
    );
  }

  // Her mast, down across the hold, and the plank that is the workbench.
  beam(
    piece.solid,
    [-1.6, 0.3, keel],
    [-3.4, 3.3, keel + 1.6],
    [0.24, 0.14],
    HULL_DARK
  );
  box(piece.solid, [1.3, 0, 0.5], [1.5, 0.5, 0.5], {
    side: HULL_DARK,
    top: HULL,
  });

  return piece;
};

/** How far up the mooring's chain is drawn, and how long each link is. */
const CHAIN_LINKS = 26;
const LINK = 0.62;

/**
 * The Mooring: a block of concrete on the sand, with an iron ring let into
 * the top of it and a chain going up from the ring to the buoy it holds,
 * which rides on the surface and is seen from underneath.
 */
const mooringPiece = (): Piece => {
  const piece = createPiece();
  box(piece.solid, [0, -0.2, 0], [2.3, 1.5, 2.3], {
    bevel: 0.14,
    side: CONCRETE_SHADE,
    top: CONCRETE,
  });
  box(piece.solid, [0, 1.3, 0], [0.34, 0.3, 0.34], RUST);

  let at: Vec = [0, 1.5, 0];

  for (let link = 0; link < CHAIN_LINKS; link += 1) {
    // It hangs in a slow curve, as a chain does with the buoy pulling on it.
    const to: Vec = [
      Math.sin(link / 8) * 0.9,
      at[1] + LINK,
      Math.cos(link / 11) * 0.5 - 0.5,
    ];

    beam(
      piece.solid,
      at,
      to,
      link % 2 === 0 ? 0.11 : 0.07,
      link % 2 === 0 ? IRON : RUST
    );
    at = to;
  }

  blob(piece.solid, [at[0], at[1] + 0.5, at[2]], {
    colour: (roll) => vary(BUOY, roll, 0.06),
    radius: [0.95, 0.7, 0.95],
    roughness: 0.05,
    seed: 961,
  });

  return piece;
};

/**
 * The buoy's instrument panel, which is on a post beside the block where
 * Kotako can get at it: an iron case with a pane of glass, lit after dark.
 */
const panelPiece = (): Piece => {
  const piece = createPiece();
  beam(piece.solid, [0, -0.2, 0], [0, 0.75, 0], 0.16, IRON);
  box(piece.solid, [0, 0.7, 0], [0.9, 0.66, 0.22], { side: IRON, top: RUST });
  box(piece.glass, [0, 0.8, -0.115], [0.7, 0.46, 0.02], SCREEN);
  piece.lamps.push([0, 1.3, -0.9]);

  return piece;
};

/**
 * The ledge at the Drop-off: four stacks of stone with a slab across them,
 * to get in under when the sea runs hard.
 */
const ledgePiece = (): Piece => {
  const piece = createPiece();

  for (const [corner, [x, z]] of (
    [
      [-1.15, -0.85],
      [1.15, -0.85],
      [1.15, 0.85],
      [-1.15, 0.85],
    ] as const
  ).entries()) {
    boulder(piece.solid, [x, 0.1, z], 0.62, 970 + corner);
    boulder(piece.solid, [x, 0.95, z], 0.5, 975 + corner);
  }

  ledge(piece.solid, [0, 1.75, 0], [1.9, 0.45, 0], 981);

  return piece;
};

/** The turn that faces something on the ground from one point to another. */
const facing = (from: Point, to: Point): number =>
  Math.atan2(-(to.x - from.x), -(to.y - from.y));

/** What stands at each place. */
const setPlaces = (site: Site): void => {
  hollowDen(site);
  setDown(site, wreckPiece(), onGround(site, SHED.at), turnOf(SHED));
  setDown(site, mooringPiece(), onGround(site, CAFE.at), turnOf(CAFE));
  setDown(
    site,
    panelPiece(),
    onGround(site, COMPUTER_AT),
    facing(COMPUTER_AT, SPOTS.browsing?.at ?? PLACES.mooring)
  );
  setDown(site, ledgePiece(), onGround(site, SHELTER.at), turnOf(SHELTER));
  setSwaying(site, seaFan(985, CORAL_VIOLET), FLAG_AT, [2.4, FAN_SWAY], 0.4);
  setSwaying(
    site,
    seaFan(986, CORAL_PINK),
    offset(FLAG_AT, 1.6, 0.8),
    [2.4, FAN_SWAY],
    1.3
  );

  // The clams of the Clam Garden, at the corners of its bed.
  for (const [index, [east, south]] of (
    [
      [-1, -1.15],
      [1.05, -1.1],
      [0.1, 1.2],
    ] as const
  ).entries()) {
    setStill(
      site,
      clam(990 + index * 2),
      {
        x: PATCH.x + east * PATCH.radiusX,
        y: PATCH.y + south * PATCH.radiusY,
      },
      index * 1.9,
      1.25
    );
  }

  // Where the warm water comes up at the Seep, in the middle of its ring.
  setStill(site, tubeSponge(996, STONE_FACE), POOL, 0, 0.8);
  setStill(site, tubeSponge(997, STONE_PALE), offset(POOL, 1.4, 0.5), 1, 0.6);
};

/** How many spots on the reef are tried for something to grow at. */
const TRIES = 420;

/** How far what grows keeps from a track, from Kotako's ways and stops. */
const OFF_TRACK = 11;
const OFF_WAYS = 8;
const OFF_SIGHT = 7;

/** How far it keeps from the middle of each place, in map units. */
const OFF_PLACE = 22;

const MAP_WIDE = 1000;
const MAP_HIGH = 680;

/** The middles that what grows keeps away from. */
const KEPT_CLEAR: readonly Point[] = [
  ...Object.values(PLACES),
  BED_AT,
  CAFE.at,
  SHED.at,
  SHELTER.at,
  POOL,
  PATCH,
];

/** Whether a spot on the reef is free for something to grow at. */
export const isFree = (point: Point): boolean =>
  nearestOnTracks(point).distance > OFF_TRACK &&
  offWays(point) > OFF_WAYS &&
  offSight(point) > OFF_SIGHT &&
  KEPT_CLEAR.every(
    (kept) => Math.hypot(kept.x - point.x, kept.y - point.y) > OFF_PLACE
  );

/** What grows on top of the reef, each kind as often as the next. */
const GROWS: readonly ((seed: number, colour: Rgb) => Form)[] = [
  branchCoral,
  tubeSponge,
  brainCoral,
  tableCoral,
];

/** How far out from the reef's edge the kelp stands, in map units. */
const KELP_FROM = -6;
const KELP_TO = -70;

/**
 * Grows the reef: corals and sponges wherever its top is free, and kelp
 * standing in the deeper water all round it.
 */
const grow = (site: Site): void => {
  const random = createRandom(4242);

  for (let attempt = 0; attempt < TRIES; attempt += 1) {
    const point: Point = { x: random() * MAP_WIDE, y: random() * MAP_HIGH };
    const inland = inlandOf(point);
    const seed = 5000 + attempt;

    if (inland < KELP_FROM && inland > KELP_TO) {
      setSwaying(site, kelp(seed), point, [5.5, KELP_SWAY]);
    }

    if (inland > 4 && isFree(point)) {
      const make = GROWS[attempt % GROWS.length] ?? branchCoral;

      const colour =
        make === tubeSponge && attempt % 3 === 0 ? SPONGE : pick(random);

      setStill(
        site,
        make(seed, colour),
        point,
        random() * TAU,
        between(0.8, 1.6, random())
      );
    }
  }
};

/** Makes a reef of the place: what grows on it, and what stands on it. */
export const raiseReef = (site: Site): void => {
  setPlaces(site);
  grow(site);
};
