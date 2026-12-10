import { BufferAttribute, BufferGeometry, Mesh } from "three";
import type { Material } from "three";

import { toGround } from "./island.ts";
import { createForm, facingOut, loft, triangle } from "./kit.ts";
import type { Form, Vec } from "./kit.ts";
import { clamp, mix } from "./maths.ts";
import type { Rgb } from "./palette.ts";
import {
  CATCHLIGHT,
  EYE,
  FISH_AMBER,
  FISH_AMBER_PALE,
  FISH_BLUE,
  FISH_BLUE_PALE,
  FISH_GOLD,
  FISH_GOLD_PALE,
  FISH_SILVER,
  FISH_SLATE,
  ROVER_BAND,
  ROVER_EMBER,
  ROVER_GREEN,
  ROVER_GREEN_PALE,
  ROVER_PINK,
  ROVER_PINK_PALE,
  ROVER_VIOLET,
  ROVER_VIOLET_PALE,
  ROVER_YELLOW,
  ROVER_YELLOW_PALE,
  shade,
} from "./palette.ts";
import type { Tier } from "./quality.ts";
import { BANDS, keptOf, roverAt } from "./rovers.ts";
import type { Clearing, RoverKind } from "./rovers.ts";
import { SCHOOLS, swimmerAt } from "./schools.ts";
import type { FishKind, Swimmer } from "./schools.ts";

/**
 * The fish as they are drawn. Each is one small body with broad facets, a
 * fin on its back and a forked tail, built with its nose along x. All of
 * them are one mesh, and every corner of it is moved each frame: that is
 * how a fish bends as it swims, which no fish made of stiff parts would.
 *
 * The sea is a sheet that is thicker to look through the deeper its bed is,
 * and so it would hide a fish that swims just under the top of deep water.
 * The fish are drawn after the sea instead, and a little thin, which is how
 * a fish a hand's width down is seen wherever it is.
 */

/**
 * How solid a fish is drawn, from 0 to 1: the rest is the sea over it. By
 * night the sea is dark and less is seen through it.
 */
export const FISH_SEEN = 0.78;
const FISH_SEEN_BY_NIGHT = 0.45;

/** After the sea, which is drawn at 1, and before the rain, which is at 2. */
const AFTER_THE_SEA = 1.5;

/**
 * A fish's body from its tail to its nose: how far along it each ring is,
 * and how much of its depth and its width it has there.
 */
export type Rings = readonly (readonly [
  along: number,
  deep: number,
  wide: number,
])[];

/** What one kind of fish looks like. Lengths are in metres. */
export interface Look {
  back: Rgb;
  belly: Rgb;
  /** How long it is, nose to tail. It is drawn big, to be seen from afar. */
  long: number;
  /** How deep and how wide its body is, as shares of its length. */
  deep: number;
  wide: number;
  /** Its own rings, for a fish that is not the usual length of body. */
  rings?: Rings;
  /** A colour for every other ring of it, for a fish with bands. */
  band?: Rgb;
  /** The colour of its fins and tail, where they are not its back's. */
  fins?: Rgb;
  /** How tall its tail is beside the usual, and the fin on its back. */
  tail?: number;
  crest?: number;
  /** Whether it has an eye that can be seen, as one seen close to has. */
  eyed?: boolean;
}

const LOOKS: Readonly<Record<FishKind, Look>> = {
  amber: {
    back: FISH_AMBER,
    belly: FISH_AMBER_PALE,
    deep: 0.21,
    long: 0.5,
    wide: 0.08,
  },
  blue: {
    back: FISH_BLUE,
    belly: FISH_BLUE_PALE,
    deep: 0.15,
    long: 0.76,
    wide: 0.08,
  },
  gold: {
    back: FISH_GOLD,
    belly: FISH_GOLD_PALE,
    deep: 0.24,
    long: 0.38,
    wide: 0.07,
  },
  silver: {
    back: FISH_SLATE,
    belly: FISH_SILVER,
    deep: 0.12,
    long: 0.34,
    wide: 0.06,
  },
};

/** The rings of a fish of the usual build. */
const RINGS: Rings = [
  [-0.3, 0.2, 0.2],
  [-0.12, 0.72, 0.75],
  [0.12, 1, 1],
  [0.34, 0.7, 0.8],
  [0.5, 0.08, 0.1],
];

/** How far back from its nose a fish's eye is, as a share of its length. */
const EYE_BACK = 0.2;

/**
 * How big an eye is, and how high it sits, as shares of the fish's depth.
 * And the least and the most it is, as shares of the fish's length, for a
 * fish that is very slim or very deep.
 */
const EYE_SIZE = 0.42;
const EYE_HIGH = 0.16;
const EYE_LEAST = 0.035;
const EYE_MOST = 0.085;

/** A flat piece that is seen from both of its sides. */
const fin = (into: Form, a: Vec, b: Vec, c: Vec, colour: Rgb): void => {
  triangle(into, a, b, c, colour);
  triangle(into, a, c, b, colour);
};

/**
 * How much of its depth and its width a body has so far along it, between
 * the two rings that spot lies between.
 */
const girthAt = (rings: Rings, along: number): readonly [number, number] => {
  let girth: readonly [number, number] = [0, 0];

  for (const [index, [from, deep, wide]] of rings.entries()) {
    const [to, deepTo, wideTo] = rings[index + 1] ?? [from, deep, wide];

    if (along >= from && along <= to) {
      const share = to === from ? 0 : (along - from) / (to - from);
      girth = [mix(deep, deepTo, share), mix(wide, wideTo, share)];
    }
  }

  return girth;
};

/** How far off the skin an eye stands, as a share of the body's width. */
const EYE_PROUD = 1.3;

/** How far off the skin the light in it stands, as a share of the same. */
const GLINT_PROUD = 1.45;

/** How many corners an eye has: enough for it to be round at the size it is. */
const EYE_CORNERS = 6;

/**
 * An eye on each side of a fish: a round dark spot, big for the size of it,
 * with a speck of light in the top of it towards its nose. Both are set off
 * the skin so that they are not lost in it, and face out from it only.
 */
const eyes = (form: Form, look: Look): void => {
  const { deep, long, wide } = look;
  const along = (0.5 - EYE_BACK) * long;
  const [tall, across] = girthAt(look.rings ?? RINGS, 0.5 - EYE_BACK);
  const high = ((deep * long) / 2) * tall;
  const broad = ((wide * long) / 2) * across;
  const size = clamp(high * EYE_SIZE, long * EYE_LEAST, long * EYE_MOST);
  const level = high * EYE_HIGH;

  // A body is a diamond end on: its sides close in towards its back.
  const skin = (up: number, proud: number): number =>
    broad * Math.max(0.3, 1 - Math.abs(up) / high) * proud;

  for (const side of [-1, 1]) {
    const at = (forward: number, up: number, proud = EYE_PROUD): Vec => [
      along + forward * size,
      level + up * size,
      side * skin(level + up * size, proud),
    ];

    // Which way round its corners go settles which side it is seen from.
    const outward = (a: Vec, b: Vec, c: Vec, colour: Rgb): void => {
      triangle(form, a, side > 0 ? b : c, side > 0 ? c : b, colour);
    };

    const rim = Array.from({ length: EYE_CORNERS }, (_, corner) => {
      const round = (corner / EYE_CORNERS) * Math.PI * 2;

      return at(Math.cos(round), Math.sin(round));
    });

    for (const [corner, from] of rim.entries()) {
      outward(at(0, 0), from, rim[(corner + 1) % EYE_CORNERS] ?? from, EYE);
    }

    outward(
      at(0.62, 0.2, GLINT_PROUD),
      at(0.3, 0.66, GLINT_PROUD),
      at(0.08, 0.2, GLINT_PROUD),
      CATCHLIGHT
    );
  }
};

/** One fish of a kind, its nose towards +x and its middle at the origin. */
export const fishForm = (look: Look): Form => {
  const { back, belly, deep, long, wide } = look;
  const body = createForm();
  const high = (deep * long) / 2;
  const broad = (wide * long) / 2;

  const banded = (ring: number): boolean =>
    look.band !== undefined && ring % 2 === 1;

  loft(
    body,
    (look.rings ?? RINGS).map(([along, tall, across]): Vec[] => [
      [along * long, high * tall, 0],
      [along * long, 0, broad * across],
      [along * long, -high * tall, 0],
      [along * long, 0, -broad * across],
    ]),
    {
      end: back,
      // The two facets that meet along the top are its back.
      side: (ring, side) => {
        if (banded(ring)) {
          return look.band ?? back;
        }

        return side === 0 || side === 3 ? back : belly;
      },
      start: shade(back, 0.9),
    }
  );
  const form = facingOut(body);
  const dark = look.fins ?? shade(back, 0.8);
  const crest = look.crest ?? 1;
  const tail = look.tail ?? 1;

  fin(
    form,
    [0.16 * long, high * 0.9, 0],
    [-0.14 * long, high * 0.66, 0],
    [-0.04 * long, high * (0.9 + 0.8 * crest), 0],
    dark
  );

  // The tail is forked: two blades from the root, one up and one down.
  for (const up of [-1, 1]) {
    fin(
      form,
      [-0.27 * long, 0, 0],
      [-0.5 * long, up * high * 1.25 * tail, 0],
      [-0.4 * long, 0, 0],
      dark
    );
  }

  if (look.eyed) {
    eyes(form, look);
  }

  return form;
};

/** How far the tail swings to each side, as a share of the fish's length. */
const SWING = 0.17;

/** How far down the body the wave has got by the tail, as an angle. */
const WAVE = 2.3;

/** A fish in the mesh: which corners are its own, and what it is built from. */
export interface Drawn {
  /** Which school it is of, and which fish of that school. */
  school: number;
  index: number;
  /** Its form as it lies still, and how long it is. */
  still: Float32Array;
  long: number;
  /** Where its first number is among the mesh's. */
  from: number;
}

/** Writes one fish into the mesh, bent, turned and set down where it is. */
export const place = (
  { from, long, still }: Drawn,
  { at, heading, lift, pitch, size, stroke }: Swimmer,
  positions: Float32Array
): void => {
  const spot = toGround(at);
  const up = Math.sin(pitch);
  const level = Math.cos(pitch);
  const south = Math.sin(heading);
  const east = Math.cos(heading);

  for (let corner = 0; corner < still.length; corner += 3) {
    const along = still[corner] ?? 0;
    const high = still[corner + 1] ?? 0;
    // The wave grows from nothing at the nose to its whole swing at the tail.
    const back = clamp(0.5 - along / long, 0, 1);

    const aside =
      (still[corner + 2] ?? 0) +
      long * SWING * back * back * Math.sin(stroke - back * WAVE);

    const forward = (along * level - high * up) * size;
    const index = from + corner;
    positions[index] = spot.x + forward * east - aside * size * south;
    positions[index + 1] = lift + (along * up + high * level) * size;
    positions[index + 2] = spot.z + forward * south + aside * size * east;
  }
};

/** Gives every facet the way it faces, since each has been moved. */
export const face = (positions: Float32Array, normals: Float32Array): void => {
  for (let facet = 0; facet + 8 < positions.length; facet += 9) {
    const ax = positions[facet] ?? 0;
    const ay = positions[facet + 1] ?? 0;
    const az = positions[facet + 2] ?? 0;
    const ux = (positions[facet + 3] ?? 0) - ax;
    const uy = (positions[facet + 4] ?? 0) - ay;
    const uz = (positions[facet + 5] ?? 0) - az;
    const vx = (positions[facet + 6] ?? 0) - ax;
    const vy = (positions[facet + 7] ?? 0) - ay;
    const vz = (positions[facet + 8] ?? 0) - az;
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const length = Math.hypot(nx, ny, nz) || 1;

    for (let corner = 0; corner < 9; corner += 3) {
      normals[facet + corner] = nx / length;
      normals[facet + corner + 1] = ny / length;
      normals[facet + corner + 2] = nz / length;
    }
  }
};

/** Some fish of one look that are drawn together: a school, or a band. */
export interface Party {
  look: Look;
  count: number;
}

/** A lot of fish drawn as one mesh. */
export interface Shoal {
  mesh: Mesh;
  /** Every fish of it, party by party. */
  drawn: readonly Drawn[];
  /** Where every corner of it is, to be written to each frame. */
  positions: Float32Array;
  /** Has it drawn as it has just been written. */
  moved: () => void;
}

/** Builds one mesh that holds every fish of every party. */
export const createShoal = (
  material: Material,
  parties: readonly Party[]
): Shoal => {
  const colours: number[] = [];
  const drawn: Drawn[] = [];
  let total = 0;

  for (const [school, { count, look }] of parties.entries()) {
    const form = fishForm(look);
    const still = new Float32Array(form.positions);

    for (let index = 0; index < count; index += 1) {
      drawn.push({ from: total, index, long: look.long, school, still });
      colours.push(...form.colours);
      total += still.length;
    }
  }

  const positions = new Float32Array(total);
  const normals = new Float32Array(total);
  const geometry = new BufferGeometry();
  const placed = new BufferAttribute(positions, 3);
  const facing = new BufferAttribute(normals, 3);
  geometry.setAttribute("position", placed);
  geometry.setAttribute("normal", facing);
  geometry.setAttribute(
    "color",
    new BufferAttribute(new Float32Array(colours), 3)
  );

  const mesh = new Mesh(geometry, material);
  // They are all over the reef, so there is never a time to leave them out.
  mesh.frustumCulled = false;
  mesh.castShadow = true;

  return {
    drawn,
    mesh,
    moved: () => {
      face(positions, normals);
      placed.needsUpdate = true;
      facing.needsUpdate = true;
    },
    positions,
  };
};

export interface Fish {
  mesh: Mesh;
  /**
   * Moves every fish on. `dark` is how dark it is, from 0 to 1, and `tide`
   * how high the sea stands, from -1 to 1.
   */
  update: (seconds: number, dark: number, tide?: number) => void;
}

/** Builds the fish. Their material has to be one that can be seen through. */
export const createFish = (material: Material): Fish => {
  const { drawn, mesh, moved, positions } = createShoal(
    material,
    SCHOOLS.map(({ count, kind }) => ({ count, look: LOOKS[kind] }))
  );

  mesh.renderOrder = AFTER_THE_SEA;

  const update = (seconds: number, dark: number, tide = 0): void => {
    material.opacity = mix(FISH_SEEN, FISH_SEEN_BY_NIGHT, dark);

    for (const fish of drawn) {
      const school = SCHOOLS[fish.school];

      if (school) {
        place(fish, swimmerAt(school, fish.index, seconds, tide), positions);
      }
    }

    moved();
  };

  update(0, 0);

  return { mesh, update };
};

/**
 * What each kind of fish that roves over the reef looks like. They are seen
 * close to, so each has an eye, and they are drawn solid.
 */
export const ROVER_LOOKS: Readonly<Record<RoverKind, Look>> = {
  // Tiny and quick, violet, with fins like embers.
  dart: {
    back: ROVER_VIOLET,
    belly: ROVER_VIOLET_PALE,
    deep: 0.44,
    eyed: true,
    fins: ROVER_EMBER,
    long: 0.3,
    wide: 0.2,
  },
  // Round as a ball, the pink of a shell, with a stub of a tail.
  puff: {
    back: ROVER_PINK,
    belly: ROVER_PINK_PALE,
    crest: 0.45,
    deep: 0.74,
    eyed: true,
    long: 0.42,
    rings: [
      [-0.3, 0.26, 0.26],
      [-0.16, 0.8, 0.8],
      [0.08, 1, 1],
      [0.32, 0.82, 0.84],
      [0.5, 0.22, 0.26],
    ],
    tail: 0.55,
    wide: 0.62,
  },
  // Long and slim, green, which glides.
  slim: {
    back: ROVER_GREEN,
    belly: ROVER_GREEN_PALE,
    crest: 0.5,
    deep: 0.2,
    eyed: true,
    long: 0.7,
    rings: [
      [-0.34, 0.3, 0.3],
      [-0.16, 0.8, 0.8],
      [0.14, 1, 1],
      [0.38, 0.72, 0.8],
      [0.5, 0.12, 0.14],
    ],
    wide: 0.13,
  },
  // Deep in the body and flat, yellow, with dark bands round it.
  stripe: {
    back: ROVER_YELLOW,
    band: ROVER_BAND,
    belly: ROVER_YELLOW_PALE,
    crest: 1.3,
    deep: 0.66,
    eyed: true,
    long: 0.46,
    rings: [
      [-0.3, 0.24, 0.24],
      [-0.2, 0.62, 0.7],
      [-0.06, 0.92, 0.95],
      [0.08, 1, 1],
      [0.22, 0.9, 0.95],
      [0.36, 0.62, 0.76],
      [0.5, 0.1, 0.12],
    ],
    wide: 0.2,
  },
};

export interface Rovers {
  mesh: Mesh;
  /**
   * Moves every one of them on, round whatever they are to keep clear of:
   * Kotako's head, and whoever is looking.
   */
  update: (seconds: number, clear?: readonly Clearing[]) => void;
}

/**
 * Builds the fish that rove over the reef. A machine that is to draw a
 * plainer picture is given fewer of them.
 */
export const createRovers = (material: Material, tier: Tier): Rovers => {
  const { drawn, mesh, moved, positions } = createShoal(
    material,
    BANDS.map((band) => ({
      count: keptOf(band, tier),
      look: ROVER_LOOKS[band.kind],
    }))
  );

  const update = (seconds: number, clear: readonly Clearing[] = []): void => {
    for (const fish of drawn) {
      const band = BANDS[fish.school];

      if (band) {
        place(fish, roverAt(band, fish.index, seconds, clear), positions);
      }
    }

    moved();
  };

  update(0);

  return { mesh, update };
};
