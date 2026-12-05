import { useEffect, useState } from "react";

/** How long a thought stays up once Pikku has had it, in real milliseconds. */
export const SHOWN_FOR_MS = 10_000;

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
 * Pikku's latest thought, up for a little while from when it arrives. The
 * thought Pikku is in the middle of is shown to someone who has just come.
 */
export const useThought = (thought: string | null, since: number): Thinking => {
  const key = keyOf(thought, since);
  const [over, setOver] = useState<string | null>(null);

  useEffect(() => {
    if (key === null) {
      return;
    }

    const timer = setTimeout(() => {
      setOver(key);
    }, SHOWN_FOR_MS);

    return () => {
      clearTimeout(timer);
    };
  }, [key]);

  return { key, open: key !== null && over !== key, text: thought };
};
