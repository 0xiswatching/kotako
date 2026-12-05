import { useEffect, useState } from "react";

/** How long a thought stays on the page, fading, once it is no longer up. */
const FADES_FOR_MS = 300;

export interface Thinking {
  /** What Pikku thought, or null if there is nothing to show. */
  text: string | null;
  /** Tells one thought from the next, even when the words are the same. */
  key: string | null;
  /** Whether it is still up. It stays on the page a moment longer to fade. */
  open: boolean;
}

/**
 * Tells one thought from another. A thought explains one activity, so the
 * same words about a later activity are a new thought.
 */
export const keyOf = (thought: string | null, since: number): string | null =>
  thought === null ? null : `${since}:${thought}`;

/**
 * What to show of a thought. It is up for as long as Pikku goes on doing
 * what it came with. `faded` is the key of the last thought to have gone
 * and finished fading, which is then off the page.
 */
export const thinkingOf = (
  thought: string | null,
  since: number,
  doing: boolean,
  faded: string | null
): Thinking => {
  const key = keyOf(thought, since);
  const open = key !== null && doing;

  return { key, open, text: open || faded !== key ? thought : null };
};

/**
 * Pikku's latest thought, up while Pikku is still doing what it was about:
 * the walk, the paddle, the look round. Someone who has just come sees the
 * thought Pikku is in the middle of.
 */
export const useThought = (
  thought: string | null,
  since: number,
  doing: boolean
): Thinking => {
  const key = keyOf(thought, since);
  const [faded, setFaded] = useState<string | null>(null);

  useEffect(() => {
    if (key === null || doing) {
      return;
    }

    const timer = setTimeout(() => {
      setFaded(key);
    }, FADES_FOR_MS);

    return () => {
      clearTimeout(timer);
    };
  }, [key, doing]);

  return thinkingOf(thought, since, doing, faded);
};
