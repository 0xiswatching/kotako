import type { Point } from "../../world/map.ts";
import { PLACES, PLACE_IDS } from "../../world/map.ts";
import { hashUnit } from "../../world/random.ts";
import { heightAt } from "./ground.ts";
import { SPUR, METRES_PER_UNIT, alongSpur, toGround, toMap } from "./island.ts";
import type { Vec } from "./kit.ts";
import { HAUNTS, ROOFS, SEATS, WANDERS } from "./layout.ts";
import { TAU, clamp, mix } from "./maths.ts";
import type { Tier } from "./quality.ts";
import type { Swimmer } from "./schools.ts";

/**
 * The fish that rove over the reef itself, among what grows there and round
 * about where Kotako is. The schools in `schools` keep to the open water off
 * the reef's edge; these keep to the top of it, a little over the sea floor,
 * each band going round and round a loop of its own that is never quite a
 * circle, and one that keeps clear of whatever has a roof. Where each fish
 * is comes from the time alone.
 */

export const ROVER_KINDS = ["stripe", "puff", "slim", "dart"] as const;

export type RoverKind = (typeof ROVER_KINDS)[number];

/** How one kind of them swims. Lengths are in metres. */
interface Habit {
  /** How fast it goes along its round, in metres a second. */
  speed: number;
  /** How fast its tail goes, as an angle a second. */
  beat: number;
  /** How far behind one fish the next one is, along the round. */
  strung: number;
  /** How far to either side of the round a fish keeps. */
  abreast: number;
  /** How far it rises and falls as it goes. */
  bob: number;
  /** How big the smallest and the biggest of a band are, beside the usual. */
  size: readonly [number, number];
}

const HABITS: Readonly<Record<RoverKind, Habit>> = {
  // The darters, which are quick and keep close together.
  dart: {
    abreast: 0.5,
    beat: 12,
    bob: 0.2,
    size: [0.85, 1.15],
    speed: 0.8,
    strung: 0.55,
  },
  // The puffers, which bumble along and bob as they go.
  puff: {
    abreast: 0.7,
    beat: 7.5,
    bob: 0.3,
    size: [0.8, 1.2],
    speed: 0.34,
    strung: 1.5,
  },
  // The slim ones, which glide in a line.
  slim: {
    abreast: 0.3,
    beat: 6,
    bob: 0.12,
    size: [0.9, 1.15],
    speed: 0.95,
    strung: 1.3,
  },
  // The stripy ones, which amble.
  stripe: {
    abreast: 0.5,
    beat: 6.5,
    bob: 0.16,
    size: [0.88, 1.16],
    speed: 0.55,
    strung: 1,
  },
};

/** A band of them, and the loop it goes round. */
export interface Band {
  kind: RoverKind;
  /** The middle of its round, on the map. */
  home: Point;
  /** How far from its middle the round is, more or less, in metres. */
  reach: number;
  /** How far over the sea floor its fish keep, lowest and highest, in metres. */
  over: readonly [number, number];
  /** How many of them there are, on a machine that draws them all. */
  count: number;
  /** Which way round it goes: 1 turns from east to south, -1 the other way. */
  way: 1 | -1;
  /**
   * Whether its fish are spread all the way round it, so that some of them
   * are before Kotako whichever way it looks, and not strung out one behind
   * another as fish going somewhere are.
   */
  spread: boolean;
  /** What tells this band's chance from every other's. */
  seed: number;
}

const SEED = 9100;

/** How far apart the seeds of two places' bands are, and of those at a place. */
const SEED_STEP = 37;
const SEED_NEAR = 11;

/** How far clear of the corners of a roof the fish keep, in metres. */
const CLEAR_OF_ROOF = 0.5;

/**
 * How far out from its middle the furthest of a round is, as a share of its
 * reach: its bulges, and the fish that keep to the outside of it.
 */
const FURTHEST = 1.5;

/** How many times over a round is moved off the roofs, at the most. */
const MOVES = 6;

/**
 * Everything with a roof, as a round of ground big enough to hold the whole
 * of what is under it: where its middle is, in metres, and how far out it
 * reaches.
 */
const ROOFED: readonly (readonly [number, number, number])[] = ROOFS.map(
  (roof) => {
    const { x, z } = toGround(roof.at);

    return [
      x,
      z,
      (Math.hypot(roof.depth, roof.width) / 2) * METRES_PER_UNIT +
        CLEAR_OF_ROOF,
    ];
  }
);

/**
 * The middle for a round that is wanted about a spot: the spot itself, or as
 * near it as leaves the whole round clear of everything with a roof, so that
 * no fish swims through a wall. A round that would run under a roof is moved
 * straight out from the middle of it.
 */
export const clearOfRoofs = (wanted: Point, reach: number): Point => {
  let { x, z } = toGround(wanted);

  for (let move = 0; move < MOVES; move += 1) {
    for (const [roofX, roofZ, out] of ROOFED) {
      const least = out + reach * FURTHEST;
      const away = Math.hypot(x - roofX, z - roofZ);

      if (away < least) {
        // A round in the very middle of a roof has no way out but east.
        const east = away === 0 ? 1 : (x - roofX) / away;
        const south = away === 0 ? 0 : (z - roofZ) / away;

        x = roofX + east * least;
        z = roofZ + south * least;
      }
    }
  }

  return toMap(x, z);
};

/** How far off the spot it is about a round's middle is set, in metres. */
const OFF_CENTRE = 1.4;

/**
 * The middle for a round about a spot where Kotako is often to be found: a
 * little to one side of it, so that the fish pass close by on one hand and
 * wide on the other and do not ring it like a crown, and clear of the roofs.
 */
const roundAbout = (spot: Point, reach: number, seed: number): Point => {
  const towards = hashUnit(seed, 10) * TAU;

  return clearOfRoofs(
    {
      x: spot.x + (Math.cos(towards) * OFF_CENTRE) / METRES_PER_UNIT,
      y: spot.y + (Math.sin(towards) * OFF_CENTRE) / METRES_PER_UNIT,
    },
    reach
  );
};

/**
 * Three bands keep to each place, each about a spot where Kotako is often
 * to be found there: the place itself, where it sits (or, where it sits
 * under cover, where it wanders to), and low over the ground where the
 * place's animals are. Each is of a kind of its own.
 */
const atPlaces = (): Band[] =>
  PLACE_IDS.flatMap((place, index): Band[] => {
    const seat = SEATS[place];

    const spots: readonly (readonly [
      Point,
      number,
      readonly [number, number],
    ])[] = [
      [PLACES[place], 3, [0.6, 1.7]],
      [seat.covered ? WANDERS[place].at : seat.at, 3, [0.6, 1.7]],
      [HAUNTS[place]?.at ?? WANDERS[place].at, 2, [0.4, 1]],
    ];

    return spots.map(([spot, count, over], which): Band => {
      const seed = SEED + index * SEED_STEP + which * SEED_NEAR;
      const reach = 2.7 + hashUnit(seed, 1) * 1.4;

      return {
        count,
        home: roundAbout(spot, reach, seed),
        kind:
          ROVER_KINDS[(index + which) % ROVER_KINDS.length] ?? ROVER_KINDS[0],
        over,
        reach,
        seed,
        spread: true,
        way: (index + which) % 2 === 0 ? 1 : -1,
      };
    });
  });

/** The middles of the rounds that are out between the places, on the map. */
const BETWEEN: readonly Point[] = [
  { x: 310, y: 262 },
  { x: 520, y: 205 },
  { x: 498, y: 300 },
  { x: 640, y: 372 },
  { x: 400, y: 446 },
  { x: 792, y: 494 },
];

/** How far apart the seeds of the bands out between the places are. */
const SEED_BETWEEN = 53;

/** The bands that range wide, over the ground between one place and the next. */
const between = (): Band[] =>
  BETWEEN.map((home, index): Band => {
    const seed = SEED + (index + PLACE_IDS.length) * SEED_BETWEEN;

    const reach = 9 + hashUnit(seed, 1) * 4;

    return {
      count: 3,
      home: clearOfRoofs(home, reach),
      kind: index % 2 === 0 ? "slim" : "stripe",
      over: [0.9, 2.4],
      reach,
      seed,
      spread: false,
      way: index % 2 === 0 ? 1 : -1,
    };
  });

/** Every band there is. */
export const BANDS: readonly Band[] = [...atPlaces(), ...between()];

/** The share of each band that a machine draws, by how plain its picture is. */
const KEPT: Readonly<Record<Tier, number>> = {
  full: 1,
  lean: 0.67,
  plain: 0.4,
};

/** How many of a band are drawn at a tier: always one of them, at the least. */
export const keptOf = (band: Band, tier: Tier): number =>
  Math.max(1, Math.round(band.count * KEPT[tier]));

/** How many fish rove over the reef at a tier. */
export const roversAt = (tier: Tier): number => {
  let total = 0;

  for (const band of BANDS) {
    total += keptOf(band, tier);
  }

  return total;
};

/** How far out of round a loop is: it has two bulges to it, and three. */
const TWICE = 0.24;
const THRICE = 0.11;

/** How much shorter a round is from north to south than from east to west. */
const SQUAT = 0.82;

/** Where a round is, in metres from its middle, so far about it. */
const roundAt = (
  band: Band,
  turn: number,
  share: number
): readonly [number, number] => {
  const first = hashUnit(band.seed, 3) * TAU;
  const second = hashUnit(band.seed, 4) * TAU;
  const lie = hashUnit(band.seed, 5) * TAU;

  const out =
    band.reach *
    share *
    (1 +
      TWICE * Math.sin(2 * turn + first) +
      THRICE * Math.sin(3 * turn + second));

  const east = Math.cos(turn) * out;
  const south = Math.sin(turn) * out * SQUAT;

  return [
    east * Math.cos(lie) - south * Math.sin(lie),
    east * Math.sin(lie) + south * Math.cos(lie),
  ];
};

/** How many times the floor under a round is looked at, about it. */
const SOUNDINGS = 24;

/** How far in and out of a round its floor is looked at, as shares of it. */
const SOUNDED = [0.8, 1, 1.2] as const;

/** How far below the floor at its middle a round's floor may fall, in metres. */
const DROP = 0.6;

/** How far out from the spur's top a fish is still over it, in map units. */
const BESIDE_SPUR = 3;

/** How high over its top the spur's sea whips stand, in metres. */
const WHIPS = 1.3;

/**
 * How high whatever a fish has to swim over is at a point on the map: the
 * sea floor, or the spur where that stands over it, sea whips and all.
 */
const floorAt = (point: Point): number => {
  const { across, along } = alongSpur(point);

  const overSpur =
    along >= SPUR.start - BESIDE_SPUR &&
    along <= SPUR.length + BESIDE_SPUR &&
    Math.abs(across) <= SPUR.halfWidth + BESIDE_SPUR;

  return overSpur
    ? Math.max(heightAt(point), SPUR.top + WHIPS)
    : heightAt(point);
};

/**
 * The floor under each band's round, at so many spots about it: the highest
 * there is thereabouts, so that a fish a little off the round clears it too.
 * It never falls far below the floor at the round's middle, so that a round
 * that runs out past the reef's edge does not dive down the drop.
 */
const sound = (band: Band): number[] => {
  const least = floorAt(band.home) - DROP;

  const raw = Array.from({ length: SOUNDINGS }, (_, index) => {
    let highest = least;

    for (const share of SOUNDED) {
      const [east, south] = roundAt(band, (index / SOUNDINGS) * TAU, share);

      highest = Math.max(
        highest,
        floorAt({
          x: band.home.x + east / METRES_PER_UNIT,
          y: band.home.y + south / METRES_PER_UNIT,
        })
      );
    }

    return highest;
  });

  return raw.map((floor, index) =>
    Math.max(
      floor,
      raw[(index + 1) % SOUNDINGS] ?? floor,
      raw[(index + SOUNDINGS - 1) % SOUNDINGS] ?? floor
    )
  );
};

const FLOORS: readonly (readonly number[])[] = BANDS.map(sound);

/** The floor under a band's round so far about it, eased between soundings. */
const floorUnder = (band: Band, turn: number): number => {
  const floors = FLOORS[BANDS.indexOf(band)] ?? [];
  const about = (((turn / TAU) % 1) + 1) % 1;
  const along = about * SOUNDINGS;
  const from = Math.floor(along) % SOUNDINGS;
  const share = along - Math.floor(along);
  const eased = share * share * (3 - 2 * share);

  return mix(floors[from] ?? 0, floors[(from + 1) % SOUNDINGS] ?? 0, eased);
};

/** Something the fish keep clear of: Kotako's head, or whoever is looking. */
export interface Clearing {
  /** Where it is, in the scene. */
  at: Vec;
  /** How far from it a fish begins to give way, in metres. */
  room: number;
  /** The nearest a fish ever comes to it. */
  least: number;
}

/**
 * Moves a spot out of a clearing. One at its edge is left where it is, and
 * one at its very middle is put `least` away, so that nothing jumps as a
 * fish swims in and out of it.
 */
export const sidestep = (
  [x, y, z]: Vec,
  { at, least, room }: Clearing
): Vec => {
  const dx = x - at[0];
  const dy = y - at[1];
  const dz = z - at[2];
  const away = Math.hypot(dx, dy, dz);

  if (away >= room) {
    return [x, y, z];
  }

  // A fish at the very middle of it has no way out but up.
  if (away === 0) {
    return [x, y + least, z];
  }

  const pushed = mix(least, room, away / room) / away;

  return [at[0] + dx * pushed, at[1] + dy * pushed, at[2] + dz * pushed];
};

/** How far over the ground Kotako stands on its head is, in metres. */
const HEAD_OVER = 0.6;

/**
 * What the fish keep clear of, given where Kotako stands and where whoever
 * is looking looks from: they go round Kotako's head, and they do not swim
 * up to the glass, where the smallest of them would hide half the reef.
 */
export const clearingsFor = (kotako: Vec, camera: Vec): Clearing[] => [
  {
    at: [kotako[0], kotako[1] + HEAD_OVER, kotako[2]],
    least: 1,
    room: 1.6,
  },
  { at: camera, least: 2.6, room: 4 },
];

/**
 * How far out of its even place round a spread band a fish may be, as a
 * share of the gap from one fish to the next.
 */
const UNEVEN = 0.5;

/** How slowly a fish drifts in and out across its round, as an angle a second. */
const WEAVE = 0.19;

/** How slowly it rises and falls. */
const BOB = 0.55;

/** Where a fish of a band is at a time, in the scene. */
const spotOf = (band: Band, index: number, seconds: number): Vec => {
  const habit = HABITS[band.kind];
  const own = hashUnit(band.seed + 6, index);
  const lap = (TAU * band.reach) / habit.speed;

  // How far round behind the first of them this one is, as an angle.
  const behind = band.spread
    ? ((index + (own - 0.5) * UNEVEN) / band.count) * TAU
    : (index * habit.strung) / band.reach;

  const turn =
    band.way * (TAU * (seconds / lap + hashUnit(band.seed, 7)) - behind);

  const aside =
    ((own - 0.5) * 2 + 0.5 * Math.sin(seconds * WEAVE + own * TAU)) *
    (habit.abreast / band.reach);

  const [east, south] = roundAt(band, turn, 1 + aside);
  const home = toGround(band.home);

  const over =
    mix(band.over[0], band.over[1], hashUnit(band.seed + 8, index)) +
    habit.bob * Math.sin(seconds * BOB + own * TAU * 3);

  return [home.x + east, floorUnder(band, turn) + over, home.z + south];
};

/** How far ahead a fish is looked for, to tell which way it is going. */
const AHEAD = 0.4;

/** The steepest a fish noses up or down. */
const STEEPEST = 0.45;

/**
 * Where one fish of a band is at a time, and how it is turned, having given
 * way to whatever is to be kept clear of.
 */
export const roverAt = (
  band: Band,
  index: number,
  seconds: number,
  clear: readonly Clearing[] = []
): Swimmer => {
  const habit = HABITS[band.kind];
  const own = hashUnit(band.seed + 9, index);
  const [x, y, z] = spotOf(band, index, seconds);
  const [nextX, nextY, nextZ] = spotOf(band, index, seconds + AHEAD);
  const run = Math.hypot(nextX - x, nextZ - z);
  let spot: Vec = [x, y, z];

  for (const clearing of clear) {
    spot = sidestep(spot, clearing);
  }

  return {
    at: toMap(spot[0], spot[2]),
    heading: Math.atan2(nextZ - z, nextX - x),
    lift: spot[1],
    pitch: clamp(Math.atan2(nextY - y, run), -STEEPEST, STEEPEST),
    size: mix(habit.size[0], habit.size[1], own),
    stroke: seconds * habit.beat + own * TAU,
  };
};
