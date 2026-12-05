import type { Engine } from "./engine.ts";
import { SILENCE } from "./mix.ts";
import type { Mix } from "./mix.ts";

/**
 * Whether the island can be heard, which is for whoever is looking at it to
 * say: it is silent until they ask, and what they asked for is remembered.
 * Everything that makes a sound goes through here, and nothing that does is
 * fetched until sound is first wanted.
 */

const KEY = "pikku-sound";
const ON = "on";

const remembered = (): boolean => {
  try {
    return localStorage.getItem(KEY) === ON;
  } catch {
    return false;
  }
};

const remember = (wanted: boolean): void => {
  try {
    if (wanted) {
      localStorage.setItem(KEY, ON);
    } else {
      localStorage.removeItem(KEY);
    }
  } catch {
    // Somewhere that keeps nothing: it is asked again next time.
  }
};

let on = remembered();
let engine: Engine | null = null;
let starting = false;
let levels: Mix = SILENCE;
const listeners = new Set<() => void>();

/**
 * Starts the sound. A browser only lets a page make a noise from inside a
 * click, a tap or a key, so this has to be called from one, and has to open
 * the way out to the speakers before it waits for anything.
 */
const start = async (): Promise<void> => {
  if (!on || engine || starting) {
    return;
  }

  starting = true;
  const context = new AudioContext();
  const { startEngine } = await import("./engine.ts");
  starting = false;

  if (!on) {
    await context.close();

    return;
  }

  engine = startEngine(context);
  engine.mix(levels);
};

const GESTURES = ["pointerdown", "pointerup", "keydown"] as const;

/**
 * Sound that was on last time comes back at the first click, tap or key.
 * A browser can also hold sound back later on, as a phone does when the
 * page has been away, and the next one of those lets it go again.
 */
const onGesture = (): void => {
  if (!on) {
    return;
  }

  if (engine) {
    engine.wake();
  } else {
    void start();
  }
};

if ("addEventListener" in globalThis) {
  for (const gesture of GESTURES) {
    globalThis.addEventListener(gesture, onGesture, { passive: true });
  }
}

export const isOn = (): boolean => on;

/** Tells a listener whenever sound is turned on or off. */
export const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
};

/** Turns sound on or off. It has to be called from a click, a tap or a key. */
export const setSound = (wanted: boolean): void => {
  on = wanted;
  remember(wanted);

  if (wanted) {
    void start();
  } else {
    engine?.stop();
    engine = null;
  }

  for (const listener of listeners) {
    listener();
  }
};

/** Says what the island sounds like now, for when there is sound. */
export const hear = (mix: Mix): void => {
  levels = mix;
  engine?.mix(mix);
};

/** A little pop: rising for something opened, falling for something shut. */
export const pop = (rising: boolean): void => {
  engine?.pop(rising);
};
