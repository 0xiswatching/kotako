import { Volume2, VolumeX } from "lucide-react";
import { useSyncExternalStore } from "react";

import { isOn, setSound, subscribe } from "../sound/sound.ts";
import { FOCUS, ICON, KEY } from "./surface.ts";
import { Tip } from "./tip.tsx";

/**
 * Turns the reef's sound on and off: one of the round keys in the top
 * corner. It starts off: a page that makes a noise without being asked is a page
 * that gets shut.
 */
export const SoundSwitch = () => {
  const on = useSyncExternalStore(subscribe, isOn);
  const Icon = on ? Volume2 : VolumeX;

  return (
    <div className="group relative">
      <button
        aria-label="Sound"
        aria-pressed={on}
        className={`${KEY} ${FOCUS}`}
        onClick={() => {
          setSound(!on);
        }}
        type="button"
      >
        <span
          aria-hidden="true"
          className="absolute top-1/2 left-1/2 size-[max(100%,3rem)] -translate-1/2 pointer-fine:hidden"
        />
        <Icon aria-hidden="true" className={`size-5 ${ICON}`} />
      </button>
      <Tip edge="page-end" side="below">
        {on ? "Sound is on" : "Sound is off"}
      </Tip>
    </div>
  );
};
