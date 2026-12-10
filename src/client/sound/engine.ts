import { folded } from "./loop.ts";
import { BEDS, SILENCE } from "./mix.ts";
import type { Bed, Mix } from "./mix.ts";
import { POPS, RECORDED } from "./recorded.ts";

/**
 * Plays the reef's sounds: each goes round and round at whatever level it
 * is asked for, and a pop is played over the top when one is wanted. The
 * sounds are recordings, and each is fetched the first time it is heard,
 * so a visitor who never sees a surge never pays for the sound of one.
 */

export interface Engine {
  /** Brings each sound to a new level, over a moment and never at a jump. */
  mix: (levels: Mix) => void;
  /** A little pop: rising for something opened, falling for something shut. */
  pop: (rising: boolean) => void;
  /**
   * Gets the sound going again if the browser is holding it back. It only
   * works from inside a click, a tap or a key.
   */
  wake: () => void;
  /** Fades everything out, and lets go of it. */
  stop: () => void;
}

/**
 * How loud everything is together, where 1 is as loud as it was recorded.
 * It is kept low: this is the reef in the background, not something to
 * listen to.
 */
const MASTER = 0.22;

/**
 * How loud each sound is at its loudest, beside the others. The ones with
 * a note in them are kept well under the ones that only hush: an ear picks
 * a note out of a hush easily, and a note that is too loud soon grates.
 */
const LOUDEST: Readonly<Record<Bed, number>> = {
  bubbles: 0.45,
  current: 0.7,
  deep: 0.9,
  // Only just there: it is Kotako cracking a shell, heard from a way off.
  eating: 0.3,
  fish: 0.4,
  hum: 0.4,
  // A machine's notes are the easiest of all to pick out, so the panel and
  // the phone are kept under everything else.
  panel: 0.2,
  phone: 0.18,
  shrimp: 0.3,
  surge: 0.8,
  whales: 0.3,
};

const POP = 0.5;

/** No two pops are quite the same pitch: each is off by up to this much. */
const POP_STRAYS = 0.06;

/** How long a sound takes to get most of the way to a new level, in seconds. */
const EASES = 0.7;
const FADES_OUT = 0.15;
const MS_PER_SECOND = 1000;

/** How many fades-out to wait before letting go. */
const LET_GO_AFTER = 5;

/**
 * A recording as one that goes round with no join: each ear's samples are
 * trimmed and folded, as `loop.ts` says.
 */
const looped = (context: AudioContext, recording: AudioBuffer): AudioBuffer => {
  const ears = Array.from({ length: recording.numberOfChannels }, (_, ear) =>
    folded(recording.getChannelData(ear), recording.sampleRate)
  );

  const round = context.createBuffer(
    ears.length,
    ears[0]?.length ?? 1,
    recording.sampleRate
  );

  for (const [ear, samples] of ears.entries()) {
    round.getChannelData(ear).set(samples);
  }

  return round;
};

/**
 * Starts playing. Nothing is heard until its recording has arrived, and
 * `onFailed` is called if one does not arrive or cannot be read, as may
 * happen in a tab left open while the site changed under it: the reef is
 * then left silent, and whoever started this starts afresh.
 */
export const startEngine = (
  context: AudioContext,
  onFailed: () => void
): Engine => {
  const master = context.createGain();
  master.gain.value = MASTER;
  master.connect(context.destination);

  const beds = new Map<Bed, GainNode>();
  const asked = new Set<Bed>();
  const pops = new Map<boolean, AudioBuffer>();
  const leaving = new AbortController();
  let levels: Mix = SILENCE;

  const level = (bed: Bed, gain: GainNode): void => {
    gain.gain.setTargetAtTime(
      levels[bed] * LOUDEST[bed],
      context.currentTime,
      EASES
    );
  };

  const fetched = async (address: string): Promise<AudioBuffer> => {
    const answer = await fetch(address, { signal: leaving.signal });

    if (!answer.ok) {
      throw new Error(`No recording at ${address}: ${answer.status}.`);
    }

    return await context.decodeAudioData(await answer.arrayBuffer());
  };

  /** Has a failure heard of, unless it is only that this was stopped. */
  const failed = (): void => {
    if (!leaving.signal.aborted) {
      onFailed();
    }
  };

  const play = async (bed: Bed): Promise<void> => {
    try {
      const round = looped(context, await fetched(RECORDED[bed]));

      if (leaving.signal.aborted) {
        return;
      }

      const source = context.createBufferSource();
      const gain = context.createGain();
      source.buffer = round;
      source.loop = true;
      gain.gain.value = 0;
      source.connect(gain).connect(master);
      source.start();
      beds.set(bed, gain);
      level(bed, gain);
    } catch {
      failed();
    }
  };

  const ready = async (rising: boolean): Promise<void> => {
    try {
      pops.set(rising, await fetched(rising ? POPS.open : POPS.shut));
    } catch {
      failed();
    }
  };

  // The pops come first: they are wanted soonest, and are next to nothing.
  void ready(true);
  void ready(false);

  return {
    mix: (next) => {
      levels = next;

      for (const bed of BEDS) {
        // A sound is sent for the first time there is any of it to hear.
        if (next[bed] > 0 && !asked.has(bed)) {
          asked.add(bed);
          void play(bed);
        }
      }

      for (const [bed, gain] of beds) {
        level(bed, gain);
      }
    },
    pop: (rising) => {
      const buffer = pops.get(rising);

      if (!buffer) {
        return;
      }

      const source = context.createBufferSource();
      const gain = context.createGain();
      source.buffer = buffer;
      source.playbackRate.value = 1 + (Math.random() * 2 - 1) * POP_STRAYS;
      gain.gain.value = POP;
      source.connect(gain).connect(master);
      source.start();
    },
    wake: () => {
      if (context.state !== "running") {
        // oxlint-disable-next-line promise/prefer-await-to-then -- nobody waits for it.
        context.resume().catch(() => null);
      }
    },
    stop: () => {
      leaving.abort();
      master.gain.setTargetAtTime(0, context.currentTime, FADES_OUT);
      setTimeout(
        () => {
          // oxlint-disable-next-line promise/prefer-await-to-then -- nobody waits for it.
          context.close().catch(() => null);
        },
        FADES_OUT * LET_GO_AFTER * MS_PER_SECOND
      );
    },
  };
};
