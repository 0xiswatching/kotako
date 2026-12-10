/**
 * What everything laid over the reef is made of: a pane of the green of
 * Kotako's prints, thin enough for the reef to show through, with what it
 * says written on it in the cream of their paper. `PANE` is a pane, and the
 * stylesheet says how one is made.
 */
export const PANE = "pane text-foam";

/** A round pane that can be pressed, with one icon on it. */
export const KEY =
  "pane pane-key relative grid size-10 place-items-center text-foam [--pane-round:999px]";

/** An icon drawn on a pane. */
export const ICON = "shrink-0 stroke-foam stroke-2";

/**
 * Shown round a thing that has been reached by the keyboard: a line of the
 * cream with the green either side of it, so that it shows over the sea,
 * the sand and the night alike.
 */
export const FOCUS =
  "focus-visible:ring-[5px] focus-visible:ring-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foam";

/**
 * One way to a page, in the row along the foot of the screen. On anything
 * wider than a phone it is the page's name, and on a phone, which has no
 * room for seven names, its picture. The one whose page is open stays
 * marked, which the stylesheet does.
 */
export const SLOT = `slot group/link flex h-10 min-w-0 flex-1 items-center justify-center text-foam sm:h-9 sm:flex-none sm:px-3.5 ${FOCUS}`;

/** The picture of a way, where there is no room for its name. */
export const SLOT_ICON = `size-5 sm:hidden ${ICON}`;

/** Its name, where there is room for one. */
export const SLOT_NAME =
  "font-display text-[0.9375rem]/5 font-bold max-sm:hidden";

/**
 * Where a part of what is laid over the reef sits among the rest, for a
 * part with a tip in it. It is under an open panel, as all of them are,
 * until one of its tips is showing. Then it is over the panel, because a
 * tip cannot be drawn over anything the part it is in is under.
 */
export const TIPPED =
  "z-10 has-[.group:hover]:z-30 has-[.group_:focus-visible]:z-30";
