import { beam, blob, box, createForm, disc } from "./kit.ts";
import type { Form } from "./kit.ts";
import {
  BUOY,
  CLAM_SHELL,
  CORAL_BONE,
  PAPER,
  SKIN_PALE,
  TERRACOTTA,
  shade,
  vary,
} from "./palette.ts";

/**
 * The doorstep at the Den, where everything a visitor sends down for Kotako
 * comes to rest: a few flat shells stacked one on another. With something on
 * it a small float stands up over it on its line, and what was sent lies on
 * the top shell with an end over the edge. Empty, it is only the shells.
 *
 * It is built standing on the sand at nothing, with its front towards +z.
 * The file and what it gives out are still named for the letterbox that
 * stood here on the island (see `drawn.ts`).
 */

/** How far out each shell of the stack reaches, from the bottom up. */
const SHELLS = [0.34, 0.29, 0.25, 0.2] as const;

/** How thick one shell is, in metres. */
const SHELL_THICK = 0.085;

/** How high the top of the stack is off the sand. */
export const LETTERBOX_TOP = SHELLS.length * SHELL_THICK;

/** How many things show on the doorstep, however many there are waiting. */
export const LETTERS_SHOWN = 3;

/** How far over the top of the stack the float rides on its line. */
const FLOAT_RIDES = 0.42;

/** The shells, the biggest at the bottom, each a little off the one under it. */
const stack = (into: Form): void => {
  for (const [step, reach] of SHELLS.entries()) {
    disc(
      into,
      [(step % 2) * 0.03, step * SHELL_THICK, step * -0.015],
      [reach, SHELL_THICK],
      {
        side: step % 2 === 0 ? CORAL_BONE : shade(SKIN_PALE, 0.94),
        top: vary(CLAM_SHELL, step / SHELLS.length, 0.08),
      }
    );
  }
};

/** A float on a line, which says from far off that something is waiting. */
const float = (into: Form): void => {
  const top = LETTERBOX_TOP + FLOAT_RIDES;
  beam(into, [-0.1, LETTERBOX_TOP, -0.08], [-0.1, top, -0.08], 0.012, PAPER);
  blob(into, [-0.1, top, -0.08], {
    colour: (roll) => vary(BUOY, roll, 0.05),
    radius: [0.07, 0.085, 0.07],
    roughness: 0.02,
    seed: 5,
  });
};

/** What was sent down, each in its wrapping, lying over the front edge. */
const letters = (into: Form, count: number): void => {
  for (let letter = 0; letter < count; letter += 1) {
    const x = (letter - 1) * 0.05;
    const y = LETTERBOX_TOP + letter * 0.03;
    const turn = (letter - 1) * 0.3;
    box(into, [x, y, 0.3], [0.2, 0.022, 0.36], PAPER, turn);
    box(
      into,
      [x + Math.sin(turn) * 0.1, y + 0.022, 0.4],
      [0.05, 0.01, 0.05],
      TERRACOTTA,
      turn
    );
  }
};

/** The doorstep, with so many things waiting on it. */
export const letterboxForm = (waiting: number): Form => {
  const form = createForm();
  stack(form);

  if (waiting > 0) {
    float(form);
  }

  letters(form, Math.min(waiting, LETTERS_SHOWN));

  return form;
};
