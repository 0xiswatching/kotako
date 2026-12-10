import { useCallback, useState } from "react";

import { keep, kept } from "../kept.ts";
import portrait from "../panels/stamps/kotako-portrait.webp?url";
import { DOCS } from "../routes.ts";
import { PANE } from "./surface.ts";

/**
 * A note for someone who has not been before, on what they are looking at.
 * It is said once and then kept away. None of it is Kotako's: what Kotako
 * says comes from the mind and shows over Kotako's head, and this is the
 * page's own, like the names on its buttons.
 */

const KEY = "kotako-met";
const MET = "yes";

/**
 * Whether the note is still to be read, and the way to say that it has
 * been. Where the browser keeps nothing, it is there again next time.
 */
export const useWelcome = (): readonly [boolean, () => void] => {
  const [met, setMet] = useState(() => kept(KEY) === MET);

  const meet = useCallback((): void => {
    keep(KEY, MET);
    setMet(true);
  }, []);

  return [!met, meet];
};

interface WelcomeProps {
  /** Puts the note away for good. */
  onClose: () => void;
}

/**
 * The note itself: a pane over the foot of the screen, above the row of
 * ways, with Kotako's portrait on it. A narrow screen is not shown it at
 * all, and nor is one too short to hold it clear of the card: it would
 * cover Kotako, whom the visitor had come to see.
 */
export const Welcome = ({ onClose }: WelcomeProps) => (
  <section
    aria-labelledby="welcome-title"
    className={`${PANE} grid w-[min(25rem,calc(100vw-2rem))] grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 p-4 pr-5 text-base/6 text-pretty transition-[opacity,translate] duration-200 ease-out [--pane-depth:0.9] [--pane-round:1.4rem] sm:text-[0.9375rem]/[1.375rem] starting:translate-y-2 starting:opacity-0 motion-reduce:starting:translate-y-0 [@media(max-height:43rem)]:hidden`}
  >
    {/* The portrait is printed on white, which the cream under it takes up. */}
    <span className="bg-foam isolate row-span-3 grid size-14 place-items-center rounded-full">
      <img
        alt=""
        className="size-11 object-contain mix-blend-multiply"
        src={portrait}
      />
    </span>
    <h2
      className="font-display self-end text-2xl/8 font-bold text-balance"
      id="welcome-title"
    >
      Meet Kotako
    </h2>
    <p>
      A small octopus, at home on this reef. An AI is its mind and nobody steers
      it: what you see is what it is doing right now.
    </p>
    <p>
      The card in the corner says how it is. The bar along the bottom opens its
      diary, its memories, what it has made and what visitors have left it.
    </p>
    <div className="col-start-2 flex flex-wrap items-center gap-x-5 gap-y-2 pt-1.5">
      <button
        className="bg-foam text-ink hover:bg-paper-bright focus-visible:outline-foam rounded-full px-4.5 py-1.5 font-bold focus-visible:outline-2 focus-visible:outline-offset-3 active:scale-96"
        onClick={onClose}
        type="button"
      >
        Start watching
      </button>
      <a
        className="decoration-foam/60 hover:decoration-foam focus-visible:outline-foam rounded-sm font-bold underline decoration-[1.5px] underline-offset-3 focus-visible:outline-2 focus-visible:outline-offset-2"
        href={DOCS.href}
        rel="noopener noreferrer"
        target="_blank"
      >
        How Kotako works<span className="sr-only">, in a new tab</span>
      </a>
    </div>
  </section>
);
