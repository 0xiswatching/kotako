import { Group, Mesh } from "three";
import type { Material } from "three";

import { SETTLE_FROM, STIR_FROM } from "../../world/daylight.ts";
import type { PlaceId, Point } from "../../world/map.ts";
import { hashUnit } from "../../world/random.ts";
import { settlesAtNight } from "./drawn.ts";
import type { Ground } from "./ground.ts";
import { POOL_LEVEL } from "./ground.ts";
import { POOL, reachIn, toGround } from "./island.ts";
import {
  beam,
  blob,
  createForm,
  facingOut,
  levelRing,
  loft,
  toGeometry,
  triangle,
  uprightRing,
} from "./kit.ts";
import type { Form, Vec } from "./kit.ts";
import { hauntWatchedFrom } from "./layout.ts";
import { TAU, mix, smoothstep, turnBetween } from "./maths.ts";
import type { Rgb } from "./palette.ts";
import {
  BEAK,
  BIRD_BACK,
  BIRD_BREAST,
  BIRD_LEG,
  BURROW,
  CRAB,
  CRAB_PALE,
  EYE,
  FROG_BACKS,
  FROG_THROAT,
  RABBIT_COATS,
  SCUT,
  blend,
  shade,
  vary,
} from "./palette.ts";
import { ANIMALS, roam } from "./roaming.ts";
import type { Animal, Roamer, Whereabouts } from "./roaming.ts";
import type { Staged } from "./staging.ts";

/**
 * The hermit crabs, the garden eels and the cleaner shrimp. The picture
 * still knows them by the names of the island's animals whose ways they
 * took over: the crabs are its `rabbits`, the eels its `frogs` and the
 * shrimp its `birds` (see `drawn.ts`). The fish are drawn in a file of their
 * own, since they are never still. Each is a few lumps with broad facets,
 * built facing along x and standing on the sand at the origin, like Kotako.
 * Where each one is comes from `roaming`; this is what it looks like, and
 * what it does with itself while it stays put.
 */

/** How much bigger than life each kind is drawn, so that it reads from afar. */
const SIZES: Readonly<Record<Roamer, number>> = {
  birds: 1.5,
  frogs: 1.3,
  rabbits: 1.2,
};

type Ring = readonly [x: number, y: number, up: number, out: number];

const pickFrom = <T>(options: readonly T[], roll: number, otherwise: T): T =>
  options[Math.floor(roll * options.length)] ?? otherwise;

/** Whether a facet of a body, by which side it is, is on the underneath. */
const isUnder = (side: number, sides: number): boolean =>
  Math.sin(((side + 0.75) / sides) * TAU) < -0.25;

/** A body: a skin over rings that stand across the way it faces. */
const lump = (
  rings: readonly Ring[],
  sides: number,
  colour: (ring: number, side: number) => Rgb
): Form => {
  const form = createForm();
  loft(
    form,
    rings.map(([x, y, up, out], index) =>
      // Every other ring is turned half a side, to cut the skin in triangles.
      uprightRing([x, y, 0], up, out, {
        sides,
        turn: index % 2 === 0 ? 0 : 0.5,
      })
    ),
    {
      end: colour(rings.length - 1, 0),
      side: colour,
      start: colour(0, 0),
    }
  );

  return facingOut(form);
};

/** A flat piece that is seen from both of its sides. */
const leaf = (into: Form, a: Vec, b: Vec, c: Vec, colour: Rgb): void => {
  triangle(into, a, b, c, colour);
  triangle(into, a, c, b, shade(colour, 0.88));
};

/** A dark bead of an eye on each side of a head. */
const eyes = (into: Form, [x, y, z]: Vec, radius: number): void => {
  for (const side of [-1, 1]) {
    blob(into, [x, y, z * side], {
      colour: () => EYE,
      radius: [radius, radius, radius],
      roughness: 0,
      seed: 1,
    });
  }
};

/** One animal as it is drawn: the parts of it that move. */
interface Body {
  /** Moves and turns the whole animal. */
  root: Group;
  /** Everything that leans and bobs together. */
  frame: Group;
  head: Group | null;
  /** The two feelers of a shrimp, left then right. */
  wings: readonly Group[];
  /** The eel itself, which stands up out of its burrow and draws down into it. */
  throat: Mesh | null;
}

/** A hermit crab's shell, from its point at the back to its mouth. */
const SHELL: readonly Ring[] = [
  [-0.2, 0.2, 0.02, 0.02],
  [-0.14, 0.17, 0.07, 0.07],
  [-0.05, 0.14, 0.12, 0.115],
  [0.05, 0.125, 0.105, 0.1],
  [0.1, 0.115, 0.07, 0.07],
];

/** The front of a crab, which looks out of the mouth of its shell. */
const CRAB_FRONT: readonly Ring[] = [
  [-0.05, 0, 0.04, 0.055],
  [0.01, 0.005, 0.05, 0.07],
  [0.06, 0, 0.036, 0.05],
];

const CRAB_NECK: Vec = [0.13, 0.085, 0];

/** How much bigger a crab's one great claw is than its other. */
const GREAT_CLAW = 1.35;

const crabShell = (shell: Rgb, seed: number): Form => {
  const pale = blend(shell, SCUT, 0.45);

  // A shell is wound in bands, one whorl pale and the next not.
  const form = lump(SHELL, 6, (ring, side) =>
    vary(ring % 2 === 0 ? shell : pale, hashUnit(seed + ring, side), 0.04)
  );

  blob(form, [-0.21, 0.205, 0], {
    colour: () => SCUT,
    radius: [0.03, 0.03, 0.03],
    seed,
  });

  // Three walking legs a side, out from under the mouth of the shell.
  for (const side of [-1, 1]) {
    for (const [index, reach] of [0.05, 0.1, 0.15].entries()) {
      beam(
        form,
        [0.06, 0.07, side * 0.05],
        [reach, 0, side * (0.13 - index * 0.012)],
        0.022,
        index === 1 ? CRAB_PALE : CRAB
      );
    }
  }

  return form;
};

const crabFront = (seed: number): Form => {
  const form = lump(CRAB_FRONT, 6, (ring, side) =>
    vary(isUnder(side, 6) ? CRAB_PALE : CRAB, hashUnit(seed + ring, side), 0.04)
  );

  for (const side of [-1, 1]) {
    // An eye on a stalk, and a claw held out in front: the left is the great one.
    beam(
      form,
      [0.03, 0.03, side * 0.028],
      [0.045, 0.1, side * 0.04],
      0.014,
      CRAB_PALE
    );
    const claw = side < 0 ? GREAT_CLAW : 1;
    blob(form, [0.085, -0.035, side * 0.07], {
      colour: (roll) => vary(CRAB, roll, 0.04),
      radius: [0.05 * claw, 0.028 * claw, 0.034 * claw],
      roughness: 0.02,
      seed: seed + side,
    });
  }

  eyes(form, [0.047, 0.108, 0.04], 0.016);

  return form;
};

/** The sand a garden eel has thrown up round the mouth of its burrow. */
const burrow = (seed: number): Form => {
  const form = createForm();
  blob(form, [0, 0, 0], {
    colour: (roll) => vary(BURROW, roll, 0.05),
    radius: [0.085, 0.022, 0.085],
    roughness: 0.05,
    seed,
  });

  return form;
};

/**
 * A garden eel as it stands out of its burrow: how high each ring is, how
 * far forward it has bent by there, and how thick it is.
 */
const EEL: readonly (readonly [y: number, x: number, radius: number])[] = [
  [-0.04, 0, 0.021],
  [0.08, -0.012, 0.022],
  [0.18, -0.006, 0.022],
  [0.27, 0.014, 0.022],
  [0.34, 0.042, 0.024],
  [0.385, 0.075, 0.026],
  [0.4, 0.11, 0.014],
];

/** Where an eel's eyes are, on its head. */
const EEL_EYES: Vec = [0.078, 0.392, 0.022];

const eelForm = (band: Rgb, seed: number): Form => {
  const form = createForm();
  loft(
    form,
    EEL.map(([y, x, radius], index) =>
      levelRing([x, y, 0], radius, radius, {
        sides: 5,
        turn: index % 2 === 0 ? 0 : 0.5,
      })
    ),
    {
      end: FROG_THROAT,
      // It is banded all the way up, pale and then not.
      side: (ring, side) =>
        vary(
          ring % 2 === 0 ? band : FROG_THROAT,
          hashUnit(seed + ring, side),
          0.05
        ),
    }
  );
  const eel = facingOut(form);
  eyes(eel, EEL_EYES, 0.009);

  return eel;
};

/** A cleaner shrimp, arched in the middle, from its tail to its head. */
const SHRIMP_BODY: readonly Ring[] = [
  [-0.085, 0.07, 0.018, 0.02],
  [-0.04, 0.1, 0.036, 0.032],
  [0.02, 0.112, 0.042, 0.036],
  [0.07, 0.1, 0.036, 0.032],
];

const SHRIMP_NECK: Vec = [0.085, 0.108, 0];

/** Where a feeler is hinged, on the shrimp's right. */
const SHOULDER: Vec = [0.105, 0.125, 0.014];

/** The colours of a shrimp: its back, and what is under it. */
interface Plumage {
  back: Rgb;
  breast: Rgb;
}

const PLUMAGE: Plumage = { back: BIRD_BACK, breast: BIRD_BREAST };

const shrimpBody = ({ back, breast }: Plumage, seed: number): Form => {
  const form = lump(SHRIMP_BODY, 6, (ring, side) =>
    vary(isUnder(side, 6) ? breast : back, hashUnit(seed + ring, side), 0.05)
  );

  // The fan of its tail, which is white at the edge.
  leaf(
    form,
    [-0.08, 0.075, 0.03],
    [-0.08, 0.075, -0.03],
    [-0.15, 0.05, 0],
    BEAK
  );

  // It stands on thin legs, three a side.
  for (const side of [-1, 1]) {
    for (const along of [-0.02, 0.02, 0.06]) {
      beam(
        form,
        [along, 0.075, side * 0.02],
        [along + 0.012, 0, side * 0.05],
        0.008,
        BIRD_LEG
      );
    }
  }

  return form;
};

const shrimpHead = ({ back }: Plumage, seed: number): Form => {
  const form = createForm();
  blob(form, [0, 0, 0], {
    colour: (roll) => vary(back, roll, 0.04),
    radius: [0.034, 0.03, 0.03],
    roughness: 0.03,
    seed,
  });
  // The spike it carries out in front of its eyes.
  const tip: Vec = [0.095, 0.012, 0];

  const corners: readonly Vec[] = [
    [0.026, 0.016, 0],
    [0.026, -0.004, 0.009],
    [0.026, -0.004, -0.009],
  ];

  for (const [index, corner] of corners.entries()) {
    const next = corners[(index + 1) % corners.length];

    if (next) {
      leaf(form, corner, next, tip, BEAK);
    }
  }

  eyes(form, [0.018, 0.016, 0.027], 0.009);

  return form;
};

/** A long white feeler, hinged at the origin and reaching out along z. */
const feeler = (side: number): Form => {
  const form = createForm();
  const front: Vec = [0.009, 0, 0];
  const rear: Vec = [-0.009, 0, 0];
  const tip: Vec = [-0.03, 0.02, side * 0.3];
  const bend: Vec = [0.012, 0.012, side * 0.16];
  leaf(form, front, rear, tip, BEAK);
  leaf(form, front, tip, bend, shade(BEAK, 0.94));

  return form;
};

const part = (form: Form, material: Material): Mesh => {
  const mesh = new Mesh(toGeometry(form), material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  return mesh;
};

const build = (animal: Animal, material: Material): Body => {
  const root = new Group();
  root.scale.setScalar(SIZES[animal.kind] * animal.size);
  const frame = new Group();
  root.add(frame);
  const roll = hashUnit(animal.seed, 21);

  if (animal.kind === "rabbits") {
    const head = new Group();
    head.position.set(...CRAB_NECK);
    head.rotation.order = "YZX";
    head.add(part(crabFront(animal.seed), material));
    frame.add(
      part(
        crabShell(pickFrom(RABBIT_COATS, roll, SCUT), animal.seed),
        material
      ),
      head
    );

    return { frame, head, root, throat: null, wings: [] };
  }

  if (animal.kind === "frogs") {
    const throat = part(
      eelForm(pickFrom(FROG_BACKS, roll, SCUT), animal.seed),
      material
    );

    frame.add(part(burrow(animal.seed), material), throat);

    return { frame, head: null, root, throat, wings: [] };
  }

  const head = new Group();
  head.position.set(...SHRIMP_NECK);
  head.rotation.order = "YZX";
  head.add(part(shrimpHead(PLUMAGE, animal.seed), material));

  const wings = [-1, 1].map((side) => {
    const wing = new Group();
    wing.position.set(SHOULDER[0], SHOULDER[1], SHOULDER[2] * side);
    wing.add(part(feeler(side), material));

    return wing;
  });

  frame.add(part(shrimpBody(PLUMAGE, animal.seed), material), head, ...wings);

  return { frame, head, root, throat: null, wings };
};

/** Everything about one animal at one moment. */
interface Moment {
  where: Whereabouts;
  seconds: number;
  /** How far it has gone to ground for the night, from 0 to 1. */
  settled: number;
  /** How dark it is, from 0 to 1. */
  dark: number;
  /** Which of the things it does sitting it has picked for this sit. */
  choice: number;
  /** How far into doing it it is: 0 while it moves, and as it starts or stops. */
  doing: number;
}

/** How long an animal takes to start on something, and to leave off it. */
const EASE_SECONDS = 0.45;

const doingOf = (where: Whereabouts): number =>
  where.sat <= 0
    ? 0
    : smoothstep(where.sat / EASE_SECONDS) *
      smoothstep(where.left / EASE_SECONDS);

/** How far nose-up something leaps off, and nose-down it lands. */
const leanOf = (where: Whereabouts, most: number): number =>
  where.hop > 0 ? most * Math.cos(where.hop * Math.PI) : 0;

/** A crab picks at the sand, or rears up and looks about, or only sits. */
const NIBBLES_BELOW = 0.45;
const SITS_UP_BELOW = 0.75;

const poseRabbit = (body: Body, animal: Animal, moment: Moment): void => {
  const { choice, doing, seconds, where } = moment;
  const nibbling = choice < NIBBLES_BELOW ? doing : 0;
  const upright = choice >= NIBBLES_BELOW && choice < SITS_UP_BELOW ? doing : 0;
  body.frame.rotation.z = leanOf(where, 0.32) + upright * 0.8 - nibbling * 0.06;
  // Reared up, it turns about the back of its shell, not about its middle.
  body.frame.position.y = upright * 0.085;
  const chew = 0.07 * Math.sin(seconds * 15 + animal.seed);
  body.head?.rotation.set(
    0,
    upright * 0.55 * Math.sin(seconds * 0.8 + animal.seed),
    -upright * 0.62 - nibbling * (0.5 + chew)
  );
};

/**
 * An eel stretches up tall out of its burrow for some of its stays, fewer
 * of them as the light goes, and sways in the current all the while. For
 * the night it draws right down into the sand.
 */
const STRETCHES_BELOW = 0.55;
const WARY = 0.4;
const STRETCH = 0.45;
const DRAWN_DOWN = 0.94;

const poseFrog = (body: Body, animal: Animal, moment: Moment): void => {
  const { choice, dark, doing, seconds, settled, where } = moment;
  const stretching = choice < STRETCHES_BELOW - dark * WARY ? doing : 0;
  const breath = 0.06 * Math.sin(seconds * 3.1 + animal.seed);
  const sway = 0.14 * Math.sin(seconds * 1.3 + animal.seed);

  body.throat?.scale.set(
    1,
    (1 + breath + stretching * STRETCH) * (1 - settled * DRAWN_DOWN),
    1
  );
  // It leans as it shifts, and the burrow stays where it is.
  body.throat?.rotation.set(0, 0, sway - leanOf(where, 0.5));
};

/** A shrimp picks at the sand, or looks sharply about, or waves its feelers. */
const PECKS_BELOW = 0.5;
const LOOKS_BELOW = 0.82;

/** How far back a feeler is swept at rest, and how far it droops. */
const FOLDED = 1.4;
const HUNG = 0.85;
const BEATS_PER_SECOND = 7;

const poseBird = (body: Body, animal: Animal, moment: Moment): void => {
  const { choice, doing, seconds, where } = moment;
  const pecking = choice < PECKS_BELOW ? doing : 0;
  const looking = choice >= PECKS_BELOW && choice < LOOKS_BELOW ? doing : 0;
  const shaking = choice >= LOOKS_BELOW ? doing : 0;

  const dip =
    pecking * Math.max(0, Math.sin(seconds * TAU * 2.1 + animal.seed)) ** 3;

  body.frame.rotation.z = (where.flying ? 0.22 : 0) - dip * 0.85;
  // It looks one way, then the other, all at once.
  const glance = Math.round(Math.sin(seconds * 1.1 + animal.seed) * 1.4);
  body.head?.rotation.set(0, looking * glance * 0.6, 0);

  const beat = Math.sin(seconds * TAU * BEATS_PER_SECOND + animal.seed);
  const shake = shaking * Math.max(0, Math.sin(seconds * 2.3 + animal.seed));
  const open = where.flying ? 1 : shake * 0.55;

  for (const [index, wing] of body.wings.entries()) {
    const side = index === 0 ? -1 : 1;
    wing.rotation.y = mix(-FOLDED * side, 0, open);
    wing.rotation.x = mix(HUNG * side, -side * (0.15 + beat * 0.85), open);
  }
};

const POSES: Readonly<
  Record<Roamer, (body: Body, animal: Animal, moment: Moment) => void>
> = {
  birds: poseBird,
  frogs: poseFrog,
  rabbits: poseRabbit,
};

/**
 * How long the animals that sleep take to settle for the night, and to get
 * up again, in hours. The world says when each begins, since a look round
 * tells Kotako's mind of it at the same hours.
 */
const SETTLING = 0.75;
const NOON = 12;

/** How far the animals that sleep have settled for the night, at an hour. */
export const settledAt = (hour: number): number =>
  hour >= NOON
    ? smoothstep((hour - SETTLE_FROM) / SETTLING)
    : 1 - smoothstep((hour - STIR_FROM) / SETTLING);

/** How much of the time an animal being watched looks back at Kotako. */
const LOOKS_BACK = 0.6;

/** The place whose animals Kotako is sat watching, if Kotako is. */
const watchedBy = (kotako: Staged): PlaceId | null =>
  kotako.kind === "watching" && kotako.stance !== "walking"
    ? (hauntWatchedFrom(kotako.at)?.place ?? null)
    : null;

export interface Roaming {
  /** The hour on Kotako's clock. */
  hour: number;
  /** How dark it is, from 0 to 1. */
  dark: number;
  kotako: Staged;
  seconds: number;
}

export interface Animals {
  group: Group;
  /** Moves every animal on. */
  update: (roaming: Roaming) => void;
}

export const createAnimals = (ground: Ground, material: Material): Animals => {
  const group = new Group();

  const bodies = ANIMALS.map((animal) => {
    const body = build(animal, material);
    group.add(body.root);

    return body;
  });

  /** How high an animal sits at a spot: on the ground, or on the pool. */
  const levelAt = (at: Point): number => {
    const spot = toGround(at);
    const floor = ground.heightAt(spot.x, spot.z);

    return reachIn(POOL, at) < 1 ? Math.max(floor, POOL_LEVEL - 0.03) : floor;
  };

  const update = ({ dark, hour, kotako, seconds }: Roaming): void => {
    const night = settledAt(hour);
    const watched = watchedBy(kotako);

    // Only the eels go down for the night: the crabs and the shrimp are up.
    const settledFor = (kind: Roamer): number =>
      settlesAtNight(kind) ? night : 0;

    const everywhere = roam(seconds, settledFor);

    for (const [index, animal] of ANIMALS.entries()) {
      const body = bodies[index];
      const where = everywhere[index];

      if (body && where) {
        const settled = settledFor(animal.kind);
        const choice = hashUnit(animal.seed * 17 + 3, where.sit);
        const doing = doingOf(where);
        const spot = toGround(where.at);
        body.root.position.set(spot.x, levelAt(where.at) + where.lift, spot.z);

        // An animal that is being watched looks back, some of the time.
        const minds =
          watched === animal.place &&
          hashUnit(animal.seed * 17 + 4, where.sit) < LOOKS_BACK
            ? doing * (1 - settled)
            : 0;

        const towards = Math.atan2(
          kotako.at.y - where.at.y,
          kotako.at.x - where.at.x
        );

        // The scene turns the other way round the upright from the map.
        body.root.rotation.y = -(
          where.heading +
          turnBetween(where.heading, towards) * minds
        );
        POSES[animal.kind](body, animal, {
          choice,
          dark,
          doing,
          seconds,
          settled,
          where,
        });
      }
    }
  };

  update({
    dark: 0,
    hour: NOON,
    kotako: {
      at: { x: 0, y: 0 },
      heading: 0,
      kind: "idle",
      stance: "standing",
    },
    seconds: 0,
  });

  return { group, update };
};
