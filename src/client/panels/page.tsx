import type { ReactNode } from "react";

/**
 * What a page beside the reef is set in. The name at its top is in the
 * panel that holds it. Everything here goes down the page under that.
 */

/** The size of the words down a page. */
export const LINE = "text-base/7 text-pretty sm:text-[0.9375rem]/[1.375rem]";

/** The size of what is said under them, which is a little smaller. */
export const SMALL = "text-base/7 text-pretty sm:text-sm/5";

interface StampProps {
  /** The address of the picture. */
  src: string;
  /** How big it is, and where it goes. */
  className: string;
}

/**
 * A print set on the page. Each is printed on white, which the paper of
 * the page takes up, so that only its inks are left on it.
 */
export const Stamp = ({ src, className }: StampProps) => (
  <img
    alt=""
    className={`object-contain mix-blend-multiply ${className}`}
    src={src}
  />
);

interface IntroProps {
  /** A stamp for the words to run round, by its address, if there is one. */
  stamp: string | null;
  children: ReactNode;
}

/**
 * A sentence or two at the top of a page on what it shows, set like a note
 * in a margin: its stamp in a column of its own, and the words beside it
 * with a line of Kotako's terracotta down their near side.
 */
export const Intro = ({ stamp, children }: IntroProps) => (
  <div className="flex items-start gap-3.5">
    {stamp === null ? null : (
      <Stamp className="h-16 w-18 shrink-0" src={stamp} />
    )}
    <p
      className={`${LINE} text-ink/80 border-terracotta min-w-0 border-l-[3px] pl-3.5`}
    >
      {children}
    </p>
  </div>
);

interface HeadingProps {
  id: string;
  children: ReactNode;
}

/** The name of a part of a page, in the same letters as the page's own. */
export const Heading = ({ id, children }: HeadingProps) => (
  <h3
    className="font-display text-ink text-[1.1875rem]/[1.25] font-bold text-balance"
    id={id}
  >
    {children}
  </h3>
);

interface CountProps {
  children: ReactNode;
}

/** A number that goes with a heading, at the far end of its line. */
export const Count = ({ children }: CountProps) => (
  <span className="text-terracotta shrink-0 text-sm/5 font-bold tabular-nums sm:text-[0.8125rem]/5">
    {children}
  </span>
);

/** A line of dots across the page, as drops of ink are let fall. */
export const Rule = () => (
  <hr className="border-ink/30 border-t-[2.5px] border-dotted" />
);
