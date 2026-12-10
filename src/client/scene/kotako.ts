import { Group, Mesh, MeshLambertMaterial } from "three";

import type { ActivityKind } from "../../world/activities.ts";
import { hashUnit } from "../../world/random.ts";
import type { Weather } from "../../world/weather.ts";
import { AT_EASE, FACES, drawFace, easeFace, faceFor } from "./face.ts";
import type { Face, FaceName, Feeling } from "./face.ts";
import { createFeatures } from "./features.ts";
import {
  beam,
  box,
  createForm,
  facingOut,
  levelRing,
  loft,
  toGeometry,
  uprightRing,
} from "./kit.ts";
import type { Form, Vec } from "./kit.ts";
import {
  TAU,
  approach,
  lookAbout,
  mix,
  nowAndThen,
  smoothstep,
  wave,
} from "./maths.ts";
import type { Rgb } from "./palette.ts";
import {
  CHARRED,
  IRON,
  SCREEN,
  SCREEN_TEXT,
  SKIN,
  SKIN_DEEP,
  SKIN_PALE,
  blend,
  vary,
} from "./palette.ts";
import type { Stance } from "./stance.ts";

/**
 * Kotako: a small octopus. A tall, soft mantle that leans back over a ring
 * of eight arms, with a face on the front of it: two big round eyes and a
 * mouth under them, which `face.ts` and `features.ts` look after. Kotako is built facing along x, resting on the
 * sea floor at the origin, and is about a metre and a half across its arms
 * once it has been sized.
 */

/** How much smaller than built Kotako is drawn. */
export const KOTAKO_SIZE = 0.86;

const SIDES = 8;

/** How far each corner of the skin is pushed about, in metres. */
const RUMPLE = 0.012;

/**
 * One ring of the mantle: how high it is, how far back it leans, and its
 * reach ahead and to the side.
 */
type RingSpec = readonly [y: number, back: number, along: number, out: number];

/** The mantle from where the arms join it up to its crown. */
const MANTLE: readonly RingSpec[] = [
  [-0.06, 0, 0.22, 0.22],
  [0.06, 0, 0.32, 0.32],
  [0.2, 0, 0.36, 0.35],
  [0.34, 0.05, 0.37, 0.36],
  [0.5, 0.13, 0.4, 0.38],
  [0.64, 0.2, 0.36, 0.34],
  [0.74, 0.25, 0.26, 0.25],
  [0.79, 0.27, 0.11, 0.11],
];

/** Where the mantle joins the arms, and turns about. */
const NECK: Vec = [0, 0.3, 0];

/** Rings of the mantle from this one up are its crown, which is deeper. */
const CROWN_FROM = 4;

const rumpled = (points: readonly Vec[], seed: number): Vec[] =>
  points.map(([x, y, z], index): Vec => [
    x + (hashUnit(seed, index * 3) - 0.5) * 2 * RUMPLE,
    y + (hashUnit(seed, index * 3 + 1) - 0.5) * 2 * RUMPLE,
    z + (hashUnit(seed, index * 3 + 2) - 0.5) * 2 * RUMPLE,
  ]);

const mantleSkin = (ring: number, roll: number): Rgb => {
  const deep =
    Math.max(0, ring - CROWN_FROM + 1) / (MANTLE.length - CROWN_FROM);

  return vary(blend(SKIN, SKIN_DEEP, deep * 0.7), roll, 0.045);
};

const mantleForm = (): Form => {
  const seed = 101;

  const rings = MANTLE.map(([y, back, along, out], index) =>
    rumpled(
      levelRing([-back, y, 0], along, out, {
        sides: SIDES,
        // Every other ring is turned half a side, so the skin is cut into
        // triangles and not into strips.
        turn: index % 2 === 0 ? 0 : 0.5,
      }),
      seed + index
    )
  );

  const form = createForm();
  loft(form, rings, {
    end: mantleSkin(MANTLE.length - 1, 0.5),
    side: (ring, side) => mantleSkin(ring, hashUnit(seed + ring, side + 97)),
    start: SKIN_PALE,
  });

  return facingOut(form);
};

/** How many arms an octopus has. */
export const ARMS = 8;

/** How far from Kotako's middle each arm begins, and how high. */
const ARM_OUT = 0.2;
const ARM_UP = 0.31;

const ARM_SIDES = 5;

/**
 * One joint of an arm, from the body outwards: how long the length beyond
 * it is, how thick the arm is there, and how far it bends at rest and
 * tucked in, down or up and then round.
 */
interface Joint {
  length: number;
  thick: number;
  spread: readonly [pitch: number, curl: number];
  tucked: readonly [pitch: number, curl: number];
  /** How far it bends the other way when the arm is lifted to something. */
  reach: number;
}

const JOINTS: readonly Joint[] = [
  {
    length: 0.24,
    reach: 1,
    spread: [-0.95, 0],
    thick: 0.105,
    tucked: [-1.3, 0.55],
  },
  {
    length: 0.21,
    reach: -0.2,
    spread: [0.5, 0.1],
    thick: 0.088,
    tucked: [0.25, 0.7],
  },
  {
    length: 0.18,
    reach: 0.15,
    spread: [0.3, 0.25],
    thick: 0.07,
    tucked: [0.2, 0.8],
  },
  {
    length: 0.16,
    reach: 0.25,
    spread: [0.25, 0.4],
    thick: 0.053,
    tucked: [0.2, 0.9],
  },
  {
    length: 0.14,
    reach: 0.35,
    spread: [0.3, 0.55],
    thick: 0.037,
    tucked: [0.2, 0.9],
  },
];

/** How thick the very tip of an arm is. */
const TIP_THICK = 0.016;

/** Which side of an arm's five is the one underneath, where it is pale. */
const UNDERSIDE = 3;

/** One length of an arm, lying along x from its joint. */
const armForm = (joint: number, seed: number): Form => {
  const { length, thick } = JOINTS[joint] ?? { length: 0, thick: 0 };
  const next = JOINTS[joint + 1]?.thick ?? TIP_THICK;
  const outline = { sides: ARM_SIDES, turn: 0.25 };

  const rings = [
    // It begins a little behind its joint, so that a bend shows no gap.
    uprightRing([-thick * 0.5, 0, 0], thick * 0.7, thick * 0.7, outline),
    uprightRing([0, 0, 0], thick, thick, outline),
    uprightRing([length, 0, 0], next, next, outline),
  ].map((ring, index) => rumpled(ring, seed + index * 31));

  const form = createForm();
  loft(form, rings, {
    end: SKIN,
    side: (ring, side) =>
      side === UNDERSIDE
        ? vary(SKIN_PALE, hashUnit(seed, ring + 5), 0.03)
        : vary(SKIN, hashUnit(seed, side + ring * 13), 0.04),
    start: SKIN,
  });

  return facingOut(form);
};

/** Everything about how Kotako holds the body at one moment. */
interface Pose {
  /** How far the body is off its resting height, in metres. */
  lift: number;
  /** The body's lean: front up is positive. And its roll. */
  pitch: number;
  roll: number;
  headPitch: number;
  headYaw: number;
  headTilt: number;
  /** How far the arms are drawn in about the body, from 0 to 1. */
  tuck: number;
  /** How far the two front arms are lifted to what is ahead, from 0 to 1. */
  reach: number;
  /** How far one front arm is held up and waved, from 0 to 1. */
  hail: number;
  /** How far the mantle has sunk and spread, from 0 to 1. */
  slump: number;
  /** How open the eyes are, from 0 to 1. */
  eyes: number;
  /** How deep each breath is, as a share of the mantle's size. */
  breath: number;
}

const RESTING: Pose = {
  breath: 0.028,
  eyes: 1,
  hail: 0,
  headPitch: 0,
  headTilt: 0,
  headYaw: 0,
  lift: 0,
  pitch: 0,
  reach: 0,
  roll: 0,
  slump: 0,
  tuck: 0,
};

/**
 * Settled as an octopus settles: the arms drawn half in under a mantle that
 * has come down a little, and is watching.
 */
const SAT_TUCK = 0.5;
const SAT_LIFT = -0.04;

const SAT: Partial<Pose> = { lift: SAT_LIFT, slump: 0.25, tuck: SAT_TUCK };

const CURLED: Pose = {
  ...RESTING,
  breath: 0.05,
  eyes: 0,
  headPitch: -0.2,
  headYaw: 0.24,
  lift: -0.09,
  slump: 1,
  tuck: 1,
};

/** How far Kotako's mantle comes down over the phone, as an angle. */
const PHONE_HEAD = -0.3;

/** How many times an arm reaches and pulls each second, crawling. */
const CRAWLS_PER_SECOND = 0.9;

/** How far an arm swings round as it reaches, in radians. */
const STRIDE = 0.24;

/** How Kotako holds still for each thing Kotako does out in the open. */
const restingFor = (kind: ActivityKind, seconds: number): Partial<Pose> => {
  switch (kind) {
    case "eat": {
      // Bent over it, with the front arms passing it in underneath.
      return {
        headPitch: -0.26 + 0.05 * wave(seconds, 1.2),
        reach: 0.35 + 0.2 * wave(seconds, 1.2),
        tuck: 0.2,
      };
    }

    case "soak": {
      // Spread flat in the warm water, breathing it in.
      return { breath: 0.05, lift: -0.06, slump: 0.6 };
    }

    case "tinker":
    case "making": {
      return {
        headPitch: -0.16 + 0.04 * wave(seconds, 1.7),
        headYaw: 0.14 * wave(seconds, 0.21),
        reach: 0.7 + 0.18 * wave(seconds, 1.7),
      };
    }

    case "listen": {
      return {
        headTilt: 0.13 * wave(seconds, 0.45),
        headYaw: 0.16 * wave(seconds, 0.225),
        lift: 0.012 * Math.abs(wave(seconds, 0.9)),
        reach: 0.3,
      };
    }

    case "posting": {
      // Bent to the phone on the sea floor, with a prod of an arm's tip at
      // it every so often.
      return {
        headPitch: PHONE_HEAD,
        headTilt: 0.1 * smoothstep(wave(seconds, 0.06) * 3 - 1.8),
        reach: 0.45 + 0.2 * nowAndThen(seconds, 0.9, 0.22),
      };
    }

    case "browsing": {
      return {
        headPitch: 0.06,
        headTilt: 0.2 * smoothstep(wave(seconds, 0.07) * 3 - 1.6),
        reach: 0.4,
      };
    }

    case "wandering":
    case "inspecting": {
      return {
        headPitch: -0.14,
        headTilt: 0.2 * wave(seconds, 0.11),
        headYaw: 0.5 * lookAbout(seconds, 0.16),
        reach: 0.3 + 0.15 * wave(seconds, 0.4),
      };
    }

    case "watching": {
      // Settled among the animals, following them about with the eyes.
      return {
        ...SAT,
        headTilt: 0.1 * wave(seconds, 0.13),
        headYaw: 0.26 * lookAbout(seconds, 0.07),
      };
    }

    case "thinking": {
      // Settled and still, a little bowed, and now and then a tilt.
      return {
        ...SAT,
        headPitch: -0.1 + 0.03 * wave(seconds, 0.05),
        headTilt: 0.16 * smoothstep(wave(seconds, 0.03, 0.2) * 3 - 1.4),
        headYaw: 0.1 * lookAbout(seconds, 0.025),
      };
    }

    case "waiting": {
      // Settled quietly, with a slow look about now and then.
      return {
        ...SAT,
        headTilt: 0.12 * smoothstep(wave(seconds, 0.045, 0.3) * 4 - 2.6),
        headYaw: 0.3 * lookAbout(seconds, 0.04),
      };
    }

    case "gaze": {
      return { headPitch: 0.14, headYaw: 0.3 * lookAbout(seconds, 0.05) };
    }

    case "greet": {
      return {
        hail: 1,
        headPitch: 0.12,
        headTilt: 0.1 * wave(seconds, 0.4),
        lift: 0.03 * Math.abs(wave(seconds, 0.75)),
      };
    }

    case "with_fish":
    case "play": {
      // Up off the sand and down again, with an arm thrown about.
      return {
        hail: 0.6,
        headPitch: 0.06,
        lift: 0.08 + 0.07 * wave(seconds, 0.3),
        roll: 0.06 * wave(seconds, 0.22),
      };
    }

    default: {
      return {
        headTilt: 0.16 * smoothstep(wave(seconds, 0.045, 0.3) * 4 - 2.6),
        headYaw: 0.34 * lookAbout(seconds, 0.06),
      };
    }
  }
};

/** What Kotako does settled wherever it is done, under cover or no. */
const SITS: ReadonlySet<ActivityKind> = new Set([
  "thinking",
  "waiting",
  "watching",
]);

const BLINK_EVERY = 4.3;
const BLINK_LASTS = 0.13;

/** Every so many blinks is two, one straight after the other. */
const BLINKS_TWICE = 3;
const BLINKS_AGAIN = 0.3;

/**
 * How far into the time between two blinks the scene's clock begins, so
 * that a clock at nothing has Kotako's eyes open.
 */
const BLINK_BEGINS = BLINK_EVERY / 2;

/** Whether the eyes are shut in a blink: 1 if they are, and 0 if not. */
const blinkAt = (seconds: number): number => {
  const since = seconds + BLINK_BEGINS;
  const twice = Math.floor(since / BLINK_EVERY) % BLINKS_TWICE === 0 ? 1 : 0;

  return Math.max(
    nowAndThen(since, BLINK_EVERY, BLINK_LASTS),
    twice *
      nowAndThen(since - BLINKS_AGAIN + BLINK_EVERY, BLINK_EVERY, BLINK_LASTS)
  );
};

const poseFor = (stance: Stance, kind: ActivityKind, seconds: number): Pose => {
  if (stance === "curled") {
    return CURLED;
  }

  const awake: Pose = {
    ...RESTING,
    eyes: 1 - blinkAt(seconds),
  };

  if (stance === "walking") {
    // Crawling: the mantle carried a little forward, riding on the arms.
    return {
      ...awake,
      headPitch: -0.1 + 0.03 * wave(seconds, CRAWLS_PER_SECOND * 2, 0.1),
      lift: 0.03 + 0.015 * wave(seconds, CRAWLS_PER_SECOND * 2),
      roll: 0.03 * wave(seconds, CRAWLS_PER_SECOND),
    };
  }

  const still = restingFor(kind, seconds);

  // What is done settled is settled already, and is not lowered twice.
  if (stance === "sat" && !SITS.has(kind)) {
    return {
      ...awake,
      ...still,
      ...SAT,
      lift: SAT_LIFT + (still.lift ?? 0),
    };
  }

  return { ...awake, ...still };
};

const POSE_KEYS = [
  "breath",
  "eyes",
  "hail",
  "headPitch",
  "headTilt",
  "headYaw",
  "lift",
  "pitch",
  "reach",
  "roll",
  "slump",
  "tuck",
] as const satisfies readonly (keyof Pose)[];

/** How quickly Kotako settles into a new way of holding the body. */
const SETTLE_RATE = 7;

/** Eyes shut and open faster than that. */
const BLINK_RATE = 30;

export interface KotakoLook {
  stance: Stance;
  kind: ActivityKind;
  /** How steeply the ground climbs ahead of Kotako: rise over run. */
  slope: number;
  /** How Kotako feels. Left out, it is a Kotako with nothing the matter. */
  feeling?: Feeling;
  /** The state of the sea. Left out, it is calm. */
  sea?: Weather;
  /**
   * A face to wear whatever it is doing and however it feels. It is for
   * looking at one while building it: a world's Kotako chooses its own.
   */
  face?: FaceName | null;
}

export interface Kotako {
  /** Move and turn this to put Kotako somewhere. */
  group: Group;
  /**
   * Moves Kotako's body on. `seconds` drives the crawl, the breathing and
   * the rest, and `elapsed` is how long it has been since the last call.
   */
  update: (look: KotakoLook, seconds: number, elapsed: number) => void;
}

const skinMesh = (form: Form, material: MeshLambertMaterial): Mesh => {
  const mesh = new Mesh(toGeometry(form), material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  return mesh;
};

/**
 * The phone Kotako writes on: a small dark handset with a lit screen, set
 * down on the sea floor with its far end propped up on its stand, so that
 * the screen looks back up at Kotako. Its case is iron, which shows against
 * sand and pale stone. It is built with its near end at the origin, lying
 * along x.
 */
const PHONE_LONG = 0.26;
const PHONE_WIDE = 0.15;
const PHONE_THICK = 0.024;

/** How far ahead of Kotako's middle its near end rests, past the arms. */
const PHONE_AHEAD = 0.82;

/** How far the phone is tipped up off the sea floor, as an angle. */
const PHONE_TIP = 0.6;

/** How brightly its screen glows, lit as it is while Kotako writes. */
const PHONE_GLOW = 0.55;

/** Smaller than this, the phone is away and is not drawn. */
const PHONE_AWAY = 0.02;

const createPhone = (
  dress: (material: MeshLambertMaterial) => MeshLambertMaterial
): Group => {
  const middle = PHONE_LONG / 2;
  const handset = createForm();
  box(handset, [middle, 0, 0], [PHONE_LONG, PHONE_THICK, PHONE_WIDE], {
    side: CHARRED,
    top: IRON,
  });

  const screen = createForm();
  box(
    screen,
    [middle, PHONE_THICK, 0],
    [PHONE_LONG - 0.05, 0.005, PHONE_WIDE - 0.03],
    SCREEN
  );

  const glass = new MeshLambertMaterial({
    emissiveIntensity: PHONE_GLOW,
    vertexColors: true,
  });

  glass.emissive.setRGB(...SCREEN_TEXT);

  const tipped = new Group();
  tipped.rotation.z = PHONE_TIP;
  tipped.add(
    skinMesh(handset, dress(new MeshLambertMaterial({ vertexColors: true }))),
    new Mesh(toGeometry(screen), glass)
  );

  // The stand: a strut from the back of the phone down to the sea floor.
  const far = PHONE_LONG * 0.8;
  const stand = createForm();
  beam(
    stand,
    [far * Math.cos(PHONE_TIP), far * Math.sin(PHONE_TIP), 0],
    [far * Math.cos(PHONE_TIP) + 0.05, 0, 0],
    0.026,
    IRON
  );

  const phone = new Group();
  phone.add(
    tipped,
    skinMesh(stand, dress(new MeshLambertMaterial({ vertexColors: true })))
  );

  return phone;
};

/** One arm: where it joins the body, and each length of it in turn. */
interface Arm {
  /** Which way out from the body it points, as an angle about the upright. */
  angle: number;
  root: Group;
  parts: { bends: Joint; part: Group }[];
}

/** The angle an arm leaves the body at. None points straight ahead. */
const armAngle = (index: number): number => ((index + 0.5) / ARMS) * TAU;

const createArm = (index: number, skin: MeshLambertMaterial): Arm => {
  const angle = armAngle(index);
  const root = new Group();
  root.position.set(
    Math.cos(angle) * ARM_OUT,
    ARM_UP,
    Math.sin(angle) * ARM_OUT
  );

  const parts: Arm["parts"] = [];
  let parent = root;
  let along = 0;

  for (const [joint, bends] of JOINTS.entries()) {
    const part = new Group();
    part.position.x = along;
    part.add(skinMesh(armForm(joint, 307 + index * 17 + joint), skin));
    parent.add(part);
    parts.push({ bends, part });
    parent = part;
    along = bends.length;
  }

  return { angle, parts, root };
};

/**
 * Kotako crawls to begin with, and after this long on the move it lets go
 * of the sand and swims, as an octopus does: mantle first, with its arms
 * drawn together behind it, in strokes.
 */
const SWIMS_AFTER = 1.2;

/** How quickly it takes to the water, and how quickly it comes down again. */
const LIFT_OFF_RATE = 2.4;
const TOUCH_DOWN_RATE = 3.4;

/** How high over the sand it swims, and how far it rises and falls there. */
const SWIM_HEIGHT = 0.78;
const SWIM_BOB = 0.07;

/** How far back it is tipped to swim: almost flat, mantle leading. */
const SWIM_TILT = 1.34;

/** How many strokes it takes each second, and how far each carries it. */
const STROKES_PER_SECOND = 0.8;
const SURGE = 0.16;

/** The share of a stroke spent opening the arms; they shut in the rest. */
const OPENS_FOR = 0.62;
const SHUTS_FOR = 0.2;

/** How an arm trails: its first joint all but straight back, the rest in line. */
const TRAILED = -1.46;
const STROKE_OPENS = 0.4;
const STROKE_WHIPS = 0.2;

/** How far the mantle fills as the arms open, to be squeezed out again. */
const MANTLE_FILLS = 0.09;

/**
 * How far open the arms are, so far through a stroke: they spread slowly
 * and are snapped shut, which is what sends it forward.
 */
export const strokeAt = (through: number): number => {
  const part = through - Math.floor(through);

  return part < OPENS_FOR
    ? smoothstep(part / OPENS_FOR)
    : 1 - smoothstep((part - OPENS_FOR) / SHUTS_FOR);
};

/** How far one front arm is lifted and swung about when it is waved. */
const HAIL_LIFT = 0.9;
const HAIL_SWING = 0.5;

/** How much the mantle sinks and spreads when it has slumped right down. */
const SLUMP_SINK = 0.2;
const SLUMP_SPREAD = 0.12;

/** The steepest ground Kotako leans into, as rise over run. */
const STEEPEST = 0.32;

export const createKotako = (
  dress: (material: MeshLambertMaterial) => MeshLambertMaterial = (material) =>
    material
): Kotako => {
  const skin = dress(new MeshLambertMaterial({ vertexColors: true }));
  const group = new Group();
  group.scale.setScalar(KOTAKO_SIZE);

  /** Everything that leans, bobs and settles together. */
  const frame = new Group();
  group.add(frame);

  const head = new Group();
  head.position.set(...NECK);
  head.rotation.order = "YZX";
  head.add(skinMesh(mantleForm(), skin));
  frame.add(head);

  const features = createFeatures(skin);
  head.add(...features.parts);

  const arms = Array.from({ length: ARMS }, (_, index) => {
    const arm = createArm(index, skin);
    frame.add(arm.root);

    return arm;
  });

  // The phone is set down on the sea floor, so it is no part of what leans
  // and bobs. It is added last, after everything Kotako is made of.
  const phone = createPhone(dress);
  group.add(phone);

  const pose: Pose = { ...RESTING };
  let face: Face = FACES.content;
  let gait = 0;
  let out = 0;
  /** How long Kotako has been on the move, and how far it has taken to the water. */
  let moving = 0;
  let swim = 0;

  const bendArm = (arm: Arm, index: number, seconds: number): void => {
    // The arms on one side curl the other way from those on the other.
    const side = index < ARMS / 2 ? 1 : -1;
    const front = index === 0 || index === ARMS - 1;
    const lifted = front ? pose.reach : 0;
    const hailing = index === 0 ? pose.hail : 0;
    const crawl = seconds * CRAWLS_PER_SECOND + index * 0.38;
    // Swimming, no arm reaches for the sand: they all trail.
    const stride = wave(crawl, 1) * gait * (1 - swim);
    const open = strokeAt(seconds * STROKES_PER_SECOND);

    arm.root.rotation.y =
      -arm.angle + STRIDE * stride + HAIL_SWING * hailing * wave(seconds, 1.1);

    for (const [joint, { bends, part }] of arm.parts.entries()) {
      const { reach, spread, tucked } = bends;
      // Every arm is never quite still: the water moves it.
      const drift = 0.08 * wave(seconds, 0.31, index * 0.27 + joint * 0.15);

      // A reach runs down the arm, each joint a little after the last.
      const pull =
        0.22 * wave(crawl, 1, -0.12 * (joint + 1)) * gait * (1 - swim);

      const first = joint === 0 ? 1 : 0;

      const held =
        mix(spread[0], tucked[0], pose.tuck) +
        reach * lifted +
        first * HAIL_LIFT * hailing +
        (first ? -pull : pull);

      // Trailing, it opens at the shoulder and the rest of it whips after.
      const trailed = first
        ? TRAILED + STROKE_OPENS * open
        : STROKE_WHIPS * strokeAt(seconds * STROKES_PER_SECOND - 0.07 * joint);

      part.rotation.z = mix(held, trailed, swim) + drift;

      part.rotation.y =
        side * (mix(spread[1], tucked[1], pose.tuck) * (1 - swim) + drift);
    }
  };

  const update = (look: KotakoLook, seconds: number, elapsed: number): void => {
    const target = poseFor(look.stance, look.kind, seconds);
    const settle = elapsed <= 0 ? 1 : approach(SETTLE_RATE, elapsed);

    for (const key of POSE_KEYS) {
      const rate =
        key === "eyes" && elapsed > 0 ? approach(BLINK_RATE, elapsed) : settle;

      pose[key] = mix(pose[key], target[key], rate);
    }

    gait = mix(gait, look.stance === "walking" ? 1 : 0, settle);

    // A few moments into a journey it lets go of the sand, and it comes
    // down again as soon as it stops. With no time passing, it is where it
    // would be with none spent on the move, which is on the sand.
    moving = look.stance === "walking" ? moving + Math.max(0, elapsed) : 0;
    const swims = moving > SWIMS_AFTER ? 1 : 0;

    swim =
      elapsed <= 0
        ? 0
        : mix(
            swim,
            swims,
            approach(swims > swim ? LIFT_OFF_RATE : TOUCH_DOWN_RATE, elapsed)
          );

    const afloat = smoothstep(swim);
    const stroke = seconds * STROKES_PER_SECOND;
    const open = strokeAt(stroke);

    const lean = Math.atan(Math.min(STEEPEST, Math.max(-STEEPEST, look.slope)));

    // The phone comes out when Kotako stops to write and is put away after,
    // and lies on the sea floor ahead however steeply that climbs.
    out = mix(out, look.kind === "posting" ? 1 : 0, settle);
    phone.visible = out > PHONE_AWAY;
    phone.scale.setScalar(out);
    phone.rotation.z = lean;

    phone.position.set(
      PHONE_AHEAD * Math.cos(lean),
      PHONE_AHEAD * Math.sin(lean),
      0
    );

    // Each stroke sends it on and up a little, and it sinks back between.
    frame.position.set(
      afloat * SURGE * (0.5 - open),
      pose.lift +
        afloat * (SWIM_HEIGHT + SWIM_BOB * (wave(seconds, 0.21) - open * 0.5)),
      0
    );

    // To swim it turns its mantle to the way it is going and tips right
    // back, so that its arms are behind it and its eyes on top.
    frame.rotation.set(
      pose.roll,
      Math.PI * afloat,
      pose.pitch + lean * (1 - pose.tuck) * (1 - afloat) + SWIM_TILT * afloat
    );

    // The face eases from one to the next as the body does, and the skin
    // flushes and pales with it.
    const wearing =
      look.face ??
      faceFor(
        {
          feeling: look.feeling ?? AT_EASE,
          kind: look.kind,
          sea: look.sea ?? "calm",
          stance: look.stance,
        },
        seconds
      );

    face = easeFace(face, FACES[wearing], settle);
    const drawn = drawFace(face, seconds);
    features.hold(drawn, pose.eyes);
    skin.color.setRGB(...drawn.tint);

    // An octopus breathes with its whole mantle, which fills and empties.
    const breath = wave(seconds, 0.3) * pose.breath;
    const sink = SLUMP_SINK * pose.slump;

    const spread =
      1 + SLUMP_SPREAD * pose.slump + breath + afloat * MANTLE_FILLS * open;

    head.scale.set(spread, 1 - sink + breath * 0.5, spread);
    head.rotation.set(pose.headTilt + drawn.tilt, pose.headYaw, pose.headPitch);

    for (const [index, arm] of arms.entries()) {
      bendArm(arm, index, seconds);
    }
  };

  update({ kind: "idle", slope: 0, stance: "standing" }, 0, 0);

  return { group, update };
};
