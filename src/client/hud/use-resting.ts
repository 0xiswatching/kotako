import { useEffect, useState } from "react";

/**
 * How long nobody has to touch the page before what is laid over the reef
 * draws back, in real milliseconds.
 */
export const RESTS_AFTER_MS = 5000;

/** What someone does that says they are there: point, press, type or scroll. */
const STIRS = ["pointermove", "pointerdown", "keydown", "wheel"] as const;

/**
 * Whether the page has been left alone for a while. What is laid over the
 * reef draws back then, so that the reef is left to itself, and is whole
 * again the moment anyone points, presses, types or scrolls.
 */
export const useResting = (after: number = RESTS_AFTER_MS): boolean => {
  const [resting, setResting] = useState(false);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;

    const stir = (): void => {
      setResting(false);
      clearTimeout(timer);

      timer = setTimeout(() => {
        setResting(true);
      }, after);
    };

    stir();

    for (const kind of STIRS) {
      window.addEventListener(kind, stir, { passive: true });
    }

    return () => {
      clearTimeout(timer);

      for (const kind of STIRS) {
        window.removeEventListener(kind, stir);
      }
    };
  }, [after]);

  return resting;
};
