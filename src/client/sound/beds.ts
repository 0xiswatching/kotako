import { createRandom } from "../../world/random.ts";
import { TAU, clamp, smoothstep } from "../scene/maths.ts";
import type { Bed } from "./mix.ts";

/**
 * The island's sounds, made here rather than recorded: each is worked out
 * once, sample by sample, as a few seconds that can be played round and
 * round without a join to be heard. Nothing here plays anything.
 */

/** A stretch of sound: a run of samples for each ear, each from -1 to 1. */
export interface Sound {
  left: Float32Array;
  right: Float32Array;
}

/**
 * Samples a second. It is half what a speaker is usually sent, which is
 * plenty for sounds this soft, and halves what is worked out and kept.
 */
export const RATE = 22_050;

/** How long each sound runs before it comes round again, in seconds. */
export const SECONDS: Readonly<Record<Bed, number>> = {
  birds: 23,
  crickets: 7,
  frogs: 17,
  leaves: 13,
  rain: 7,
  surf: 19,
};

type Random = () => number;

const samplesIn = (seconds: number): number => Math.round(seconds * RATE);

/** Every pitch at once, like a hiss. */
const hiss = (length: number, random: Random): Float32Array =>
  new Float32Array(length).map(() => random() * 2 - 1);

/** How much of the gap to a new sample a held one closes, to pass a pitch. */
const shareFor = (pitch: number): number => 1 - Math.exp((-TAU * pitch) / RATE);

/**
 * What is left of a sound between two pitches, with the rest fading off to
 * either side. It is two gentle cuts below and two above, one after another.
 */
const between = (
  samples: Float32Array,
  low: number,
  high: number
): Float32Array => {
  const under = shareFor(low);
  const over = shareFor(high);
  let lowest = 0;
  let lower = 0;
  let higher = 0;
  let passed = 0;

  return samples.map((sample) => {
    lowest += under * (sample - lowest);
    lower += under * (sample - lowest - lower);
    higher += over * (sample - lowest - lower - higher);
    passed += over * (higher - passed);

    return passed;
  });
};

/** How loud a sound is taken all together. */
export const loudness = (samples: Float32Array): number => {
  let sum = 0;

  for (const sample of samples) {
    sum += sample * sample;
  }

  return Math.sqrt(sum / Math.max(1, samples.length));
};

/** The same sound, as loud as asked. */
const levelled = (samples: Float32Array, level: number): Float32Array => {
  const scale = level / (loudness(samples) || 1);

  return samples.map((sample) => sample * scale);
};

/** How long the end of a sound is folded into its start, in seconds. */
const FOLD = 0.3;

/**
 * A sound that can go round and round. It is handed a little more than it
 * needs, and the extra is folded into the start, so that the start carries
 * on from the end.
 */
const joined = (long: Float32Array, length: number): Float32Array => {
  const out = long.slice(0, length);
  const fold = long.length - length;

  for (let index = 0; index < fold; index += 1) {
    const turn = (index / fold) * (Math.PI / 2);
    out[index] =
      (long[index] ?? 0) * Math.sin(turn) +
      (long[length + index] ?? 0) * Math.cos(turn);
  }

  return out;
};

/** A hiss between two pitches that goes round without a join. */
const band = (
  length: number,
  low: number,
  high: number,
  random: Random
): Float32Array =>
  levelled(
    joined(between(hiss(length + samplesIn(FOLD), random), low, high), length),
    1
  );

/**
 * Something that rises and falls slowly, from 0 to 1, and ends where it
 * began: a few waves, each going round a whole number of times.
 */
const rolling = (
  length: number,
  turns: readonly number[],
  random: Random
): Float32Array => {
  const waves = turns.map((times) => ({ start: random() * TAU, times }));

  return new Float32Array(length).map((_, index) => {
    let sum = 0;

    for (const wave of waves) {
      sum += Math.sin((TAU * wave.times * index) / length + wave.start);
    }

    return 0.5 + (0.5 * sum) / waves.length;
  });
};

/** Both ears, turned down together until neither is ever too loud. */
const PEAK = 0.9;

const fitted = (left: Float32Array, right: Float32Array): Sound => {
  let most = 0;

  for (const side of [left, right]) {
    for (const sample of side) {
      most = Math.max(most, Math.abs(sample));
    }
  }

  const scale = most > PEAK ? PEAK / most : 1;

  return {
    left: left.map((sample) => sample * scale),
    right: right.map((sample) => sample * scale),
  };
};

/** How much of a sound each ear gets, from -1 (all left) to 1 (all right). */
const sides = (pan: number): readonly [number, number] => {
  const turn = ((clamp(pan, -1, 1) + 1) * Math.PI) / 4;

  return [Math.cos(turn), Math.sin(turn)];
};

/** When the waves break, in seconds, and how big each is. */
const WAVES: readonly (readonly [number, number])[] = [
  [0.6, 1],
  [7.1, 0.7],
  [12.7, 0.88],
];

/** A wave gathers for this long, and takes this long to run back. */
const GATHERS = 2.1;
const RUNS_BACK = 2.7;

/** The sea is never quieter than this between waves. */
const SLACK = 0.14;

/** How high the sea is, from `SLACK` to 1, at each moment of its loop. */
const swell = (length: number): Float32Array => {
  const whole = length / RATE;

  return new Float32Array(length).map((_, index) => {
    let height = 0;

    for (const [breaks, size] of WAVES) {
      const since = (((index / RATE - breaks) % whole) + whole) % whole;
      const gathering = smoothstep((since - (whole - GATHERS)) / GATHERS) ** 2;
      height = Math.max(
        height,
        size * Math.max(gathering, Math.exp(-since / RUNS_BACK))
      );
    }

    return SLACK + (1 - SLACK) * height;
  });
};

/** The same thing going round, so many seconds later. */
const later = (samples: Float32Array, seconds: number): Float32Array => {
  const by = samplesIn(seconds) % samples.length;
  const out = new Float32Array(samples.length);
  out.set(samples.subarray(0, samples.length - by), by);
  out.set(samples.subarray(samples.length - by), 0);

  return out;
};

/** The foam hisses a moment after the wave has broken. */
const FOAM_LATE = 0.45;

const surfFor = (height: Float32Array, random: Random): Float32Array => {
  const foam = later(height, FOAM_LATE);
  const rumble = band(height.length, 40, 260, random);
  const wash = band(height.length, 260, 1500, random);
  const fizz = band(height.length, 1800, 6000, random);

  return rumble.map(
    (sample, index) =>
      sample * (0.3 + 0.7 * (height[index] ?? 0)) * 0.9 +
      (wash[index] ?? 0) * (height[index] ?? 0) * 0.75 +
      (fizz[index] ?? 0) * (foam[index] ?? 0) ** 2 * 0.4
  );
};

/** One ear hears each wave this much later than the other, in seconds. */
const ACROSS = 0.12;

const surf = (random: Random): Sound => {
  const height = swell(samplesIn(SECONDS.surf));

  return fitted(
    levelled(surfFor(height, random), 0.14),
    levelled(surfFor(later(height, ACROSS), random), 0.14)
  );
};

const leavesFor = (
  gust: Float32Array,
  flutter: Float32Array,
  random: Random
): Float32Array => {
  const rustle = band(gust.length, 1300, 7000, random);
  const body = band(gust.length, 60, 320, random);

  return rustle.map((sample, index) => {
    const blowing = 0.22 + 0.78 * (gust[index] ?? 0) ** 1.6;

    return (
      sample * blowing * (0.78 + 0.22 * (flutter[index] ?? 0)) * 0.7 +
      (body[index] ?? 0) * (0.4 + 0.6 * blowing) * 0.45
    );
  });
};

const leaves = (random: Random): Sound => {
  const length = samplesIn(SECONDS.leaves);
  const gust = rolling(length, [1, 2, 3], random);
  const flutter = rolling(length, [17, 23, 31], random);

  return fitted(
    levelled(leavesFor(gust, flutter, random), 0.16),
    levelled(leavesFor(gust, flutter, random), 0.16)
  );
};

/** How many drops are heard on their own each second. */
const DROPS = 150;

/** A drop is never more than this many times louder than the rain around it. */
const DROP_MOST = 2.5;

const rainFor = (length: number, random: Random): Float32Array => {
  const steady = band(length, 1500, 9000, random);
  const ease = rolling(length, [2, 5], random);
  const long = new Float32Array(length + samplesIn(FOLD));

  for (let index = 0; index < long.length; index += 1) {
    if (random() < DROPS / RATE) {
      long[index] = (random() * 2 - 1) * (0.3 + 0.7 * random());
    }
  }

  const patter = levelled(joined(between(long, 700, 3800), length), 1);

  return steady.map(
    (sample, index) =>
      sample * (0.88 + 0.12 * (ease[index] ?? 0)) * 0.8 +
      Math.tanh((patter[index] ?? 0) / DROP_MOST) * DROP_MOST * 0.3
  );
};

const rain = (random: Random): Sound => {
  const length = samplesIn(SECONDS.rain);

  return fitted(
    levelled(rainFor(length, random), 0.16),
    levelled(rainFor(length, random), 0.16)
  );
};

/** Somewhere to put notes: both ears, and where each note sits between them. */
interface Sheet {
  left: Float32Array;
  right: Float32Array;
}

const sheetOf = (seconds: number): Sheet => ({
  left: new Float32Array(samplesIn(seconds)),
  right: new Float32Array(samplesIn(seconds)),
});

interface Note {
  /** When it starts, in seconds. Past the end, it comes round to the start. */
  at: number;
  seconds: number;
  /** The pitch it starts and ends on. */
  from: number;
  to: number;
  level: number;
  pan: number;
  /** How much of the pitch twice as high is in it, which makes it reedier. */
  reed?: number;
}

/** Writes one note: a pitch that slides, swelling in and dying away. */
const write = (sheet: Sheet, note: Note): void => {
  const length = samplesIn(note.seconds);
  const start = samplesIn(note.at);
  const [toLeft, toRight] = sides(note.pan);
  const reed = note.reed ?? 0.15;
  let turned = 0;

  for (let index = 0; index < length; index += 1) {
    const through = index / length;
    turned += (TAU * note.from * (note.to / note.from) ** through) / RATE;
    const swelling = Math.sin(Math.PI * through) ** 1.5;

    const sample =
      (Math.sin(turned) + reed * Math.sin(turned * 2)) * swelling * note.level;

    const where = (start + index) % sheet.left.length;
    sheet.left[where] = (sheet.left[where] ?? 0) + sample * toLeft;
    sheet.right[where] = (sheet.right[where] ?? 0) + sample * toRight;
  }
};

interface Cricket {
  pitch: number;
  /** How many times it chirps before the sound comes round again. */
  chirps: number;
  level: number;
  pan: number;
}

const CRICKETS: readonly Cricket[] = [
  { chirps: 17, level: 1, pan: -0.5, pitch: 4100 },
  { chirps: 15, level: 0.55, pan: 0.6, pitch: 4550 },
  { chirps: 19, level: 0.35, pan: 0.1, pitch: 3800 },
];

/** A chirp is a few scrapes, each this long, this far apart. */
const SCRAPES = 3;
const SCRAPE = 0.011;
const SCRAPE_EVERY = 0.018;

const crickets = (random: Random): Sound => {
  const sheet = sheetOf(SECONDS.crickets);

  for (const cricket of CRICKETS) {
    const every = SECONDS.crickets / cricket.chirps;
    const first = random() * every;

    for (let chirp = 0; chirp < cricket.chirps; chirp += 1) {
      for (let scrape = 0; scrape < SCRAPES; scrape += 1) {
        write(sheet, {
          at: first + chirp * every + scrape * SCRAPE_EVERY,
          from: cricket.pitch,
          level: cricket.level * (0.8 + 0.2 * random()),
          pan: cricket.pan,
          reed: 0.05,
          seconds: SCRAPE,
          to: cricket.pitch,
        });
      }
    }
  }

  return fitted(sheet.left, sheet.right);
};

interface Frog {
  pitch: number;
  /** How many beats are in a croak, and how many of them there are a second. */
  beats: number;
  rate: number;
  level: number;
  pan: number;
  /** When it croaks, in seconds. */
  croaks: readonly number[];
}

const FROGS: readonly Frog[] = [
  {
    beats: 9,
    croaks: [1.2, 2.2, 6.9, 7.8, 13],
    level: 0.8,
    pan: -0.35,
    pitch: 1080,
    rate: 26,
  },
  {
    beats: 7,
    croaks: [3.5, 9.2, 10.4, 14.9],
    level: 1,
    pan: 0.4,
    pitch: 540,
    rate: 18,
  },
];

/** How far from its usual moment a croak may come, in seconds. */
const CROAK_STRAYS = 0.35;

const frogs = (random: Random): Sound => {
  const sheet = sheetOf(SECONDS.frogs);

  for (const frog of FROGS) {
    for (const croak of frog.croaks) {
      const at = croak + (random() * 2 - 1) * CROAK_STRAYS;

      for (let beat = 0; beat < frog.beats; beat += 1) {
        const through = beat / (frog.beats - 1);
        write(sheet, {
          at: at + beat / frog.rate,
          from: frog.pitch * (1 + 0.06 * through),
          level:
            frog.level * Math.sin(Math.PI * (0.15 + 0.85 * through)) ** 0.6,
          pan: frog.pan,
          reed: 0.55,
          seconds: 0.62 / frog.rate,
          to: frog.pitch * (0.97 + 0.06 * through),
        });
      }
    }
  }

  return fitted(sheet.left, sheet.right);
};

/** One go at a song: when, how loud, where, and how high this bird sings. */
interface Song {
  at: number;
  level: number;
  pan: number;
  /** Its pitch beside the usual one for the song: 1 is the same. */
  pitch: number;
}

type Singer = (sheet: Sheet, song: Song, random: Random) => void;

/** A few quick rising notes and one long falling one. */
const wren: Singer = (sheet, { at, level, pan, pitch }, random) => {
  const quick = 3 + Math.floor(random() * 3);

  for (let note = 0; note < quick; note += 1) {
    write(sheet, {
      at: at + note * 0.12,
      from: 3200 * pitch,
      level: level * 0.8,
      pan,
      seconds: 0.07,
      to: 4600 * pitch,
    });
  }

  write(sheet, {
    at: at + quick * 0.12 + 0.03,
    from: 4800 * pitch,
    level,
    pan,
    seconds: 0.21,
    to: 3000 * pitch,
  });
};

/** Two low, round notes: one up, then a longer one down. */
const dove: Singer = (sheet, { at, level, pan, pitch }) => {
  write(sheet, {
    at,
    from: 2100 * pitch,
    level,
    pan,
    reed: 0.3,
    seconds: 0.14,
    to: 2500 * pitch,
  });
  write(sheet, {
    at: at + 0.24,
    from: 2400 * pitch,
    level,
    pan,
    reed: 0.3,
    seconds: 0.27,
    to: 1900 * pitch,
  });
};

/** A run of very short notes, going between two pitches. */
const trill: Singer = (sheet, { at, level, pan, pitch }, random) => {
  const notes = 8 + Math.floor(random() * 6);

  for (let note = 0; note < notes; note += 1) {
    const base = (note % 2 === 0 ? 4300 : 3900) * pitch;
    write(sheet, {
      at: at + note * 0.042,
      from: base,
      level: level * 0.7,
      pan,
      seconds: 0.03,
      to: base + 200,
    });
  }
};

const SINGERS: readonly Singer[] = [wren, dove, trill];

/** How many times a bird sings before the sound comes round again. */
const SONGS = 10;

const birds = (random: Random): Sound => {
  const sheet = sheetOf(SECONDS.birds);
  const every = SECONDS.birds / SONGS;

  for (let song = 0; song < SONGS; song += 1) {
    const sing = SINGERS[Math.floor(random() * SINGERS.length)] ?? wren;
    sing(
      sheet,
      {
        at: (song + 0.1 + random() * 0.5) * every,
        level: 0.35 + 0.65 * random(),
        pan: random() * 1.6 - 0.8,
        pitch: 0.88 + 0.24 * random(),
      },
      random
    );
  }

  return fitted(sheet.left, sheet.right);
};

const RENDERERS: Readonly<Record<Bed, (random: Random) => Sound>> = {
  birds,
  crickets,
  frogs,
  leaves,
  rain,
  surf,
};

/** Where each sound's chance starts, so that each comes out the same again. */
const SEEDS: Readonly<Record<Bed, number>> = {
  birds: 61,
  crickets: 23,
  frogs: 47,
  leaves: 31,
  rain: 13,
  surf: 7,
};

/** Works one of the island's sounds out, the same way every time. */
export const renderBed = (bed: Bed): Sound =>
  RENDERERS[bed](createRandom(SEEDS[bed]));

/** How long a pop lasts, and how long its pitch takes to get where it is going. */
const POP_SECONDS = 0.14;
const POP_SLIDES = 0.05;

/** How quickly it comes in and dies away, in seconds. */
const POP_IN = 0.003;
const POP_FADES = 0.03;

/**
 * A little pop, for when something is opened or shut: a soft note that
 * slides up as a thing opens, and down as it shuts.
 */
export const renderPop = (rising: boolean): Sound => {
  const length = samplesIn(POP_SECONDS);
  const from = rising ? 380 : 620;
  const to = rising ? 760 : 310;
  const out = new Float32Array(length);
  let turned = 0;

  for (let index = 0; index < length; index += 1) {
    const seconds = index / RATE;
    const through = Math.min(1, seconds / POP_SLIDES);
    turned += (TAU * from * (to / from) ** through) / RATE;

    const swelling =
      Math.min(1, seconds / POP_IN) *
      Math.exp(-seconds / POP_FADES) *
      (1 - smoothstep((seconds - POP_SECONDS * 0.7) / (POP_SECONDS * 0.3)));

    out[index] =
      (Math.sin(turned) + 0.15 * Math.sin(turned * 2)) * swelling * 0.8;
  }

  return { left: out, right: new Float32Array(out) };
};
