import { Volume2, VolumeX } from "lucide-react";
import { useSyncExternalStore } from "react";

import { isOn, setSound, subscribe } from "../sound/sound.ts";
import { FOCUS, ICON, SURFACE } from "./surface.ts";
import { Tip } from "./tip.tsx";

const never = (): boolean => false;

/**
 * Turns the island's sound on and off. It starts off: a page that makes a
 * noise without being asked is a page that gets shut.
 */
export const SoundSwitch = () => {
  const on = useSyncExternalStore(subscribe, isOn, never);
  const Icon = on ? Volume2 : VolumeX;

  return (
    <div className="group relative">
      <button
        aria-label="Sound"
        aria-pressed={on}
        className={`relative grid size-11 place-items-center rounded-full hover:bg-white sm:size-10 ${SURFACE} ${FOCUS}`}
        onClick={() => {
          setSound(!on);
        }}
        type="button"
      >
        <span
          aria-hidden="true"
          className="absolute top-1/2 left-1/2 size-[max(100%,3rem)] -translate-1/2 pointer-fine:hidden"
        />
        <Icon aria-hidden="true" className={ICON} />
      </button>
      {/* On a narrow screen there is no room under it that is not taken. */}
      <div className="max-sm:hidden">
        <Tip side="below">{on ? "Sound is on" : "Sound is off"}</Tip>
      </div>
    </div>
  );
};
