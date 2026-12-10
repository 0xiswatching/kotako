import type { ActivityKind } from "../../world/activities.ts";
import type { NeedId, Needs } from "../../world/needs.ts";
import type { Weather } from "../../world/weather.ts";
import { TAU, clamp, lookAbout, mix, nowAndThen, wave } from "./maths.ts";
import type { Rgb } from "./palette.ts";
import type { Stance } from "./stance.ts";

/**
 * Kotako's face: which one it wears, and how that face is held at a moment.
 *
 * A face is a row of numbers: how far the lids are down and which way they
 * tilt, where the eyes are turned, how the mouth is bent. Which face Kotako
 * wears is worked out from what it is doing, how it feels and the state of
 * the sea, and the scene's clock brings a passing one over it now and then.
 * Nothing here is left to chance, and nothing here draws: `features.ts`
 * builds the eyes and the mouth and moves them to what this says.
 */

export const FACE_NAMES = [
  "content",
  "happy",
  "delighted",
  "blissful",
  "curious",
  "surprised",
  "focused",
  "keen",
  "sleepy",
  "yawning",
  "asleep",
  "hungry",
  "munching",
  "grumpy",
  "lonely",
  "worried",
  "bored",
  "smug",
  "silly",
  "dizzy",
] as const;

export type FaceName = (typeof FACE_NAMES)[number];

/** One face, as it is held with nothing moving. */
export interface Face {
  /** How far up the upper lids are: 0 is shut, and 1 open. */
  open: number;
  /** Which way the lids tilt: 1 is down to the middle, cross, and -1 sad. */
  slant: number;
  /** How far the lower lids come up, which makes an arch of each eye. */
  cheer: number;
  /** How far one eye is shut in a wink. */
  squint: number;
  /** How much bigger than usual the eyes are. */
  wide: number;
  /** How big the dark of the eyes is, beside its usual size. */
  pupil: number;
  /** Where the eyes are turned: to one side, and up. */
  look: number;
  up: number;
  /** How far the eyes are turned in to what is in front of them. */
  converge: number;
  /** How much the eyes look slowly about, dart from side to side, and roll. */
  wander: number;
  dart: number;
  spin: number;
  /** How the mouth is bent: 1 is a smile, and -1 its opposite. */
  smile: number;
  /** How far the middle of the mouth is drawn up, as a cat's is. */
  cat: number;
  /** How far open the mouth is. */
  gape: number;
  /** How wide the mouth is. */
  broad: number;
  /** How much the line of the mouth wavers. */
  wobble: number;
  /** How far one corner of the mouth is lifted over the other. */
  smirk: number;
  /** How far the tongue is out. */
  tongue: number;
  /** How much the mouth is working, as it does on something to eat. */
  chew: number;
  /** How pink the cheeks are. */
  blush: number;
  /** How far the skin has flushed, and how far it has gone pale. */
  flush: number;
  pale: number;
  /** How far the head is tipped to one side, as an angle. */
  tilt: number;
}

const PLAIN: Face = {
  blush: 0.35,
  broad: 0.8,
  cat: 0.7,
  cheer: 0,
  chew: 0,
  converge: 0,
  dart: 0,
  flush: 0,
  gape: 0,
  look: 0,
  open: 1,
  pale: 0,
  pupil: 1,
  slant: 0,
  smile: 0.5,
  smirk: 0,
  spin: 0,
  squint: 0,
  tilt: 0,
  tongue: 0,
  up: 0,
  wander: 0.5,
  wide: 0,
  wobble: 0,
};

export const FACES: Readonly<Record<FaceName, Face>> = {
  // Each eye shut to a soft line along the bottom of it, and a small round mouth.
  asleep: {
    ...PLAIN,
    blush: 0.45,
    broad: 0.4,
    cat: 0,
    gape: 0.3,
    open: 0,
    smile: 0.2,
    wander: 0,
  },
  // Each eye shut to a soft line that hangs in its middle, over a cat's smile.
  blissful: {
    ...PLAIN,
    blush: 0.8,
    open: 0,
    smile: 0.7,
    wander: 0,
  },
  // Both lids half down, a look off to one side, and the mouth pulled after it.
  bored: {
    ...PLAIN,
    blush: 0.15,
    broad: 0.5,
    cat: 0,
    look: 0.8,
    open: 0.5,
    pupil: 0.9,
    smile: -0.1,
    smirk: -0.6,
    up: 0.3,
    wander: 0,
  },
  content: PLAIN,
  // Big eyes and a small round mouth.
  curious: {
    ...PLAIN,
    broad: 0.42,
    cat: 0,
    gape: 0.4,
    pupil: 1.06,
    smile: 0.1,
    wander: 0.9,
    wide: 0.12,
  },
  // Each eye shut to an arch, over an open smile.
  delighted: {
    ...PLAIN,
    blush: 1,
    broad: 0.95,
    cat: 0,
    cheer: 1,
    gape: 0.7,
    open: 0,
    smile: 1,
    wander: 0,
  },
  // Woozy: the lids part down, the eyes going round together, the tongue
  // lolling out, and the head swaying after them.
  dizzy: {
    ...PLAIN,
    blush: 0.6,
    broad: 0.6,
    cat: 0,
    gape: 0.25,
    open: 0.72,
    pale: 0.2,
    pupil: 0.86,
    smile: 0.1,
    smirk: -0.6,
    spin: 1,
    tongue: 0.6,
    wander: 0,
    wobble: 0.8,
  },
  // Serious: the lids a little down and tilted, the eyes on the work, and
  // the tip of the tongue out at one corner.
  focused: {
    ...PLAIN,
    blush: 0.2,
    broad: 0.5,
    cat: 0,
    open: 0.74,
    slant: 0.6,
    smile: 0.2,
    smirk: 0.7,
    tongue: 0.45,
    up: -0.6,
    wander: 0.1,
  },
  // A pout: the lids tilted in, the cheeks puffed pink, the mouth turned down.
  grumpy: {
    ...PLAIN,
    blush: 0.7,
    broad: 0.45,
    cat: 0,
    flush: 0.6,
    open: 0.72,
    slant: 0.9,
    smile: -0.9,
    wander: 0.1,
  },
  happy: {
    ...PLAIN,
    blush: 0.65,
    cat: 0.3,
    cheer: 0.45,
    gape: 0.3,
    smile: 0.9,
  },
  // Looking up at whoever might have something, with a wavering mouth.
  hungry: {
    ...PLAIN,
    broad: 0.6,
    cat: 0,
    pupil: 1.08,
    slant: -0.6,
    smile: -0.3,
    up: 0.5,
    wobble: 0.6,
  },
  keen: {
    ...PLAIN,
    cat: 0.4,
    open: 0.94,
    slant: 0.25,
    smile: 0.8,
    wander: 0.15,
  },
  lonely: {
    ...PLAIN,
    blush: 0.1,
    broad: 0.45,
    cat: 0,
    open: 0.86,
    pale: 0.3,
    pupil: 1.08,
    slant: -0.9,
    smile: -0.55,
    tilt: -0.1,
    up: -0.45,
    wander: 0.2,
  },
  munching: {
    ...PLAIN,
    blush: 0.75,
    broad: 0.55,
    cat: 0,
    cheer: 0.6,
    chew: 1,
    smile: 0.5,
    up: -0.3,
    wander: 0,
  },
  sleepy: {
    ...PLAIN,
    broad: 0.5,
    cat: 0,
    gape: 0.12,
    open: 0.45,
    smile: 0.1,
    up: -0.2,
    wander: 0.15,
  },
  // A wink, the tongue out, and the head on one side.
  silly: {
    ...PLAIN,
    blush: 0.85,
    cat: 0,
    gape: 0.5,
    smile: 0.9,
    squint: 1,
    tilt: 0.2,
    tongue: 1,
    wander: 0,
  },
  smug: {
    ...PLAIN,
    blush: 0.55,
    broad: 0.6,
    cat: 0,
    cheer: 0.3,
    look: -0.8,
    open: 0.56,
    pupil: 0.9,
    smile: 0.7,
    smirk: 0.8,
    wander: 0,
  },
  surprised: {
    ...PLAIN,
    broad: 0.42,
    cat: 0,
    gape: 0.85,
    pale: 0.3,
    pupil: 0.86,
    smile: 0,
    wander: 0,
    wide: 0.22,
  },
  worried: {
    ...PLAIN,
    blush: 0.15,
    broad: 0.6,
    cat: 0,
    dart: 0.6,
    open: 0.92,
    pale: 0.5,
    pupil: 0.9,
    slant: -0.8,
    smile: -0.2,
    wander: 0,
    wide: 0.08,
    wobble: 0.9,
  },
  yawning: {
    ...PLAIN,
    broad: 0.55,
    cat: 0,
    gape: 1,
    open: 0,
    smile: 0,
    wander: 0,
  },
};

// SAFETY: the keys of a face are the fields of `Face`, which are all it has.
const FACE_KEYS = Object.keys(PLAIN) as (keyof Face)[];

/** A face part of the way from one to another: 0 is `from`, 1 is `to`. */
export const easeFace = (from: Face, to: Face, amount: number): Face => {
  // All the way there is the face itself, to the last digit.
  if (amount >= 1) {
    return to;
  }

  const eased = { ...from };

  for (const key of FACE_KEYS) {
    eased[key] = mix(from[key], to[key], amount);
  }

  return eased;
};

/** How Kotako feels, as far as its face shows it. */
export interface Feeling {
  /** From -1 to 1, as the world works it out. */
  mood: number;
  needs: Needs;
}

/** A Kotako with nothing the matter: every need met, and in good heart. */
export const AT_EASE: Feeling = {
  mood: 0.6,
  needs: { belly: 0.8, comfort: 0.8, company: 0.8, curiosity: 0.8, rest: 0.8 },
};

/** Everything that settles which face Kotako wears. */
export interface Showing {
  stance: Stance;
  kind: ActivityKind;
  feeling: Feeling;
  /** The state of the sea. */
  sea: Weather;
}

/** A face that comes over another for a moment, by the scene's clock. */
interface Passing {
  face: FaceName;
  /** How often it comes, how long it stays and when it first comes, in seconds. */
  every: number;
  lasts: number;
  begins: number;
}

const YAWNS: Passing = { begins: 4, every: 11, face: "yawning", lasts: 2.4 };

/** The face that goes with each thing Kotako does, where one does. */
const AT_WORK: ReadonlyMap<ActivityKind, FaceName> = new Map([
  ["browsing", "focused"],
  ["eat", "munching"],
  ["greet", "delighted"],
  ["inspecting", "curious"],
  ["listen", "blissful"],
  ["making", "focused"],
  ["nap", "sleepy"],
  ["posting", "focused"],
  ["sleeping", "sleepy"],
  ["soak", "blissful"],
  ["thinking", "focused"],
  ["tinker", "focused"],
  ["wandering", "curious"],
]);

/** What passes over Kotako's face at each thing it does. */
const WHILE: ReadonlyMap<ActivityKind, readonly Passing[]> = new Map([
  // Something on the panel it did not expect, and something it liked.
  [
    "browsing",
    [
      { begins: 6, every: 17, face: "surprised", lasts: 2.2 },
      { begins: 13, every: 23, face: "happy", lasts: 3 },
    ],
  ],
  ["inspecting", [{ begins: 5, every: 13, face: "surprised", lasts: 1.8 }]],
  ["making", [{ begins: 11, every: 23, face: "delighted", lasts: 2.5 }]],
  ["nap", [YAWNS]],
  // Pleased with what it has just written.
  ["posting", [{ begins: 8, every: 19, face: "smug", lasts: 3 }]],
  ["sleeping", [YAWNS]],
  ["thinking", [{ begins: 9, every: 21, face: "curious", lasts: 3.5 }]],
  ["tinker", [{ begins: 11, every: 23, face: "delighted", lasts: 2.5 }]],
  ["wandering", [{ begins: 5, every: 13, face: "surprised", lasts: 1.8 }]],
]);

/** What passes over each face Kotako wears for how it feels. */
const OVER: ReadonlyMap<FaceName, readonly Passing[]> = new Map([
  ["bored", [{ begins: 6, every: 17, face: "yawning", lasts: 2.4 }]],
  // With nothing the matter, it pulls a face now and then for nobody.
  [
    "content",
    [
      { begins: 21, every: 41, face: "silly", lasts: 2.6 },
      { begins: 33, every: 29, face: "smug", lasts: 3 },
    ],
  ],
  [
    "happy",
    [
      { begins: 7, every: 19, face: "delighted", lasts: 2.5 },
      { begins: 23, every: 37, face: "silly", lasts: 2.6 },
    ],
  ],
  ["sleepy", [YAWNS]],
]);

const passingOver = (
  face: FaceName,
  passes: readonly Passing[] | undefined,
  seconds: number
): FaceName => {
  for (const pass of passes ?? []) {
    const since = seconds - pass.begins;

    if (since >= 0 && nowAndThen(since, pass.every, pass.lasts) === 1) {
      return pass.face;
    }
  }

  return face;
};

/** A need below this shows on Kotako's face. */
export const SHOWS_BELOW = 0.3;

/** The face each need brings when it is low, the most pressing first. */
const WANTING: readonly (readonly [NeedId, FaceName])[] = [
  ["rest", "sleepy"],
  ["belly", "hungry"],
  ["company", "lonely"],
  ["comfort", "worried"],
  ["curiosity", "bored"],
];

/** A mood below this is a cross one, and one from this up a happy one. */
export const CROSS_BELOW = -0.15;
export const HAPPY_FROM = 0.75;

/** What Kotako does with its eyes on something it likes the look of. */
const LOOKING_ON: ReadonlySet<ActivityKind> = new Set(["gaze", "watching"]);

/** The face for how Kotako feels, with nothing it is doing to say otherwise. */
const feltFace = ({ feeling, kind, sea, stance }: Showing): FaceName => {
  // A surge throws everything about, and Kotako with it, unless it has
  // settled somewhere out of the way.
  if (sea === "surge" && stance !== "sat") {
    return "worried";
  }

  const wanting = WANTING.find(([need]) => feeling.needs[need] < SHOWS_BELOW);

  if (wanting) {
    return wanting[1];
  }

  if (feeling.mood < CROSS_BELOW) {
    return "grumpy";
  }

  if (stance === "walking") {
    return "keen";
  }

  return feeling.mood >= HAPPY_FROM || LOOKING_ON.has(kind)
    ? "happy"
    : "content";
};

/** A round of play: pulling faces, then pleased with itself, then giddy. */
const PLAY_ROUND = 10;
const PLAY_SILLY = 4;
const PLAY_GLAD = 7;

const playFace = (seconds: number): FaceName => {
  const through = seconds % PLAY_ROUND;

  if (through < PLAY_SILLY) {
    return "silly";
  }

  return through < PLAY_GLAD ? "delighted" : "dizzy";
};

/** Which face Kotako wears, at a moment on the scene's clock. */
export const faceFor = (showing: Showing, seconds: number): FaceName => {
  const { kind, stance } = showing;

  if (stance === "curled") {
    return "asleep";
  }

  if (kind === "play" || kind === "with_fish") {
    return playFace(seconds);
  }

  const atWork = AT_WORK.get(kind);

  if (atWork) {
    return passingOver(atWork, WHILE.get(kind), seconds);
  }

  const felt = feltFace(showing);

  return passingOver(felt, OVER.get(felt), seconds);
};

/** One eye as it is held at a moment. */
export interface EyeDrawn {
  /** How far up the upper lid is, before any blink: 0 is shut, and 1 open. */
  open: number;
  /** Which way its lid tilts: above nothing is down to the middle. */
  slant: number;
  /** How far up the lower lid is, from 0 to 1. */
  cheer: number;
  /** Where the dark of it is turned: in towards the middle, and up. */
  inward: number;
  upward: number;
  /** How big the dark of it is, and the whole eye, beside their usual size. */
  pupil: number;
  size: number;
}

/** The mouth as it is held at a moment. */
export interface MouthDrawn {
  broad: number;
  smile: number;
  cat: number;
  gape: number;
  wobble: number;
  smirk: number;
  tongue: number;
  /** How far round its wavering has gone, as an angle. */
  ripple: number;
}

/** The whole face as it is held at a moment. */
export interface Drawn {
  /** The eye on Kotako's right, and the one on its left. */
  eyes: readonly [EyeDrawn, EyeDrawn];
  mouth: MouthDrawn;
  blush: number;
  /** What the skin's own colours are multiplied by. */
  tint: Rgb;
  /** How far the head is tipped to one side, as an angle. */
  tilt: number;
}

/** How far the dark of an eye can be turned, as a share of all the way. */
const LOOKS = 0.8;
const WANDERS = 0.7;
const DARTS = 0.75;
const SPINS = 0.8;

/** How many times a second the eyes dart, roll, and the mouth chews. */
const DARTS_PER_SECOND = 0.7;
const SPINS_PER_SECOND = 1.1;
const CHEWS_PER_SECOND = 2.2;
const RIPPLES_PER_SECOND = 0.9;

/** How far a head whose eyes are rolling sways, and how often. */
const SWAYS = 0.16;
const SWAYS_PER_SECOND = 0.55;

/** How far open a mouth that is chewing comes at the most. */
const CHEW_GAPE = 0.45;

/** What a flush and a pallor each do to the skin's colours at their most. */
const FLUSHED: Rgb = [1.05, 0.93, 0.9];
const PALED: Rgb = [1.1, 1.2, 1.22];

const tintOf = (face: Face): Rgb => [
  1 + (FLUSHED[0] - 1) * face.flush + (PALED[0] - 1) * face.pale,
  1 + (FLUSHED[1] - 1) * face.flush + (PALED[1] - 1) * face.pale,
  1 + (FLUSHED[2] - 1) * face.flush + (PALED[2] - 1) * face.pale,
];

/** One eye: `side` is -1 for Kotako's right and 1 for its left. */
const eyeOf = (face: Face, side: number, seconds: number): EyeDrawn => {
  const round = seconds * SPINS_PER_SECOND * TAU;

  // The two eyes always look the same way: to look to one side, one turns
  // in and the other out.
  const aside =
    face.look * LOOKS +
    face.wander * WANDERS * lookAbout(seconds, 0.09) +
    face.dart * DARTS * Math.sign(wave(seconds, DARTS_PER_SECOND)) +
    face.spin * SPINS * Math.cos(round);

  return {
    // A wink is the left eye shut from below, into an arch.
    cheer: clamp(Math.max(face.cheer, side > 0 ? face.squint : 0), 0, 1),
    inward: clamp(face.converge - side * aside, -1, 1),
    open: clamp(face.open * (side > 0 ? 1 - face.squint : 1), 0, 1),
    pupil: face.pupil,
    size: 1 + face.wide,
    slant: face.slant,
    upward: clamp(
      face.up +
        face.wander * 0.2 * wave(seconds, 0.05) +
        face.spin * SPINS * Math.sin(round),
      -1,
      1
    ),
  };
};

/** How a face is held at a moment, with everything in it that moves. */
export const drawFace = (face: Face, seconds: number): Drawn => ({
  blush: clamp(face.blush, 0, 1),
  eyes: [eyeOf(face, -1, seconds), eyeOf(face, 1, seconds)],
  mouth: {
    broad: face.broad,
    cat: face.cat,
    gape: clamp(
      face.gape +
        face.chew * CHEW_GAPE * (0.5 + 0.5 * wave(seconds, CHEWS_PER_SECOND)),
      0,
      1
    ),
    ripple: seconds * RIPPLES_PER_SECOND * TAU,
    smile: face.smile,
    smirk: face.smirk,
    tongue: clamp(face.tongue, 0, 1),
    wobble: face.wobble,
  },
  tilt: face.tilt + face.spin * SWAYS * wave(seconds, SWAYS_PER_SECOND),
  tint: tintOf(face),
});

/** How wide the mouth is from its middle to a corner at its usual size, in metres. */
export const MOUTH_HALF = 0.075;

/** How far a smile lifts the corners over the middle, and a smirk one corner. */
const SMILE_DEEP = 0.024;
const SMIRK_RISE = 0.012;

/** How far each side of a cat's mouth dips below its middle and its corners. */
const CAT_DEEP = 0.016;

/** How far the line of the mouth wavers, and how many times across it. */
const WOBBLE_HIGH = 0.008;
const WOBBLE_TURNS = 1.25;

/** Half how thick the line of a shut mouth is, and how far one opens. */
const LIP = 0.0085;
const GAPE_DOWN = 0.042;
const GAPE_UP = 0.012;

/** One point across the mouth: how far to the side, and its two lips. */
export interface Lips {
  across: number;
  upper: number;
  lower: number;
}

/**
 * The mouth at one point across it, from -1 at one corner to 1 at the
 * other, in metres from its middle.
 */
export const lipsAt = (mouth: MouthDrawn, along: number): Lips => {
  const bow = 1 - along * along;

  const line =
    mouth.smile * SMILE_DEEP * mouth.broad * (along * along - 1 / 3) -
    mouth.cat * CAT_DEEP * Math.sin(along * Math.PI) ** 2 +
    mouth.smirk * SMIRK_RISE * along +
    mouth.wobble *
      WOBBLE_HIGH *
      Math.sin(along * WOBBLE_TURNS * TAU + mouth.ripple);

  const lip = LIP * (0.45 + 0.55 * bow);

  return {
    across: along * MOUTH_HALF * mouth.broad,
    lower: line - lip - mouth.gape * GAPE_DOWN * bow,
    upper: line + lip + mouth.gape * GAPE_UP * bow,
  };
};
