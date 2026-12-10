import { VolumeX, X } from "lucide-react";
import { useState, useSyncExternalStore } from "react";

import {
  answer,
  hasAnswered,
  isOn,
  setSound,
  subscribe,
} from "../sound/sound.ts";
import { FOCUS, ICON, PANE } from "./surface.ts";

/**
 * Word that the reef has sound and that it is off, with the way to turn it
 * on. A browser lets no page make a noise until whoever is looking at it
 * has clicked, tapped or pressed a key, so the reef cannot start with its
 * sound on and has to ask. It asks once: whoever turns the sound on, here
 * or with the key in the corner, or says to leave it off, is not asked
 * again.
 */
export const SoundNotice = () => {
  const on = useSyncExternalStore(subscribe, isOn);
  const [declined, setDeclined] = useState(false);

  if (on || declined || hasAnswered()) {
    return null;
  }

  return (
    <section
      aria-label="Sound"
      className={`${PANE} flex max-w-full items-center gap-3 py-1 pr-1 pl-4 text-base/6 font-medium transition-[opacity,translate] duration-200 ease-out [--pane-depth:0.88] [--pane-round:999px] sm:text-[0.9375rem]/6 starting:translate-y-2 starting:opacity-0 motion-reduce:starting:translate-y-0`}
    >
      <VolumeX aria-hidden="true" className={`size-5 ${ICON}`} />
      <p className="min-w-0 text-pretty">Sound is off</p>
      <button
        className={`bg-foam text-ink hover:bg-paper-bright rounded-full px-4 py-1.5 font-bold whitespace-nowrap active:scale-96 ${FOCUS}`}
        onClick={() => {
          setSound(true);
        }}
        type="button"
      >
        Turn it on
      </button>
      <button
        aria-label="Leave sound off"
        className={`hover:bg-foam/15 relative grid size-9 shrink-0 place-items-center rounded-full active:scale-95 ${FOCUS}`}
        onClick={() => {
          answer();
          setDeclined(true);
        }}
        type="button"
      >
        <span
          aria-hidden="true"
          className="absolute top-1/2 left-1/2 size-[max(100%,3rem)] -translate-1/2 pointer-fine:hidden"
        />
        <X aria-hidden="true" className={`size-4.5 ${ICON}`} />
      </button>
    </section>
  );
};
