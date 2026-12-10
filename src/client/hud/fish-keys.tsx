import {
  Bubbles,
  Fish,
  FishOff,
  Gem,
  Hand,
  LocateFixed,
  RotateCw,
  Video,
  VideoOff,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useEffect, useState } from "react";

import type { FishAsk, Gesture } from "../../world/fish.ts";
import type { You } from "../live/fish-messages.ts";
import { FOCUS, ICON, KEY, PANE } from "./surface.ts";
import { Tip } from "./tip.tsx";

/**
 * The keys for being a fish: the one in the top corner that makes the
 * visitor a fish on the reef and takes them off it again, and, while they
 * are one, a few more over the foot of the screen for what a fish can do.
 */

interface FishSwitchProps {
  you: You;
  ask: (ask: FishAsk) => void;
  /** Whether the reef can be reached, without which there is no being a fish. */
  connected: boolean;
}

/** Makes the visitor a fish on the reef, and takes them off it again. */
export const FishSwitch = ({ you, ask, connected }: FishSwitchProps) => {
  if (!connected) {
    return null;
  }

  const swimming = you.id !== null;
  const Icon = swimming ? FishOff : Fish;

  return (
    <div className="group relative">
      <button
        aria-label="Be a fish"
        aria-pressed={swimming}
        className={`${KEY} ${FOCUS}`}
        onClick={() => {
          ask(swimming ? { do: "leave" } : { do: "join" });
        }}
        type="button"
      >
        <span
          aria-hidden="true"
          className="absolute top-1/2 left-1/2 size-[max(100%,3rem)] -translate-1/2 pointer-fine:hidden"
        />
        <Icon aria-hidden="true" className={`size-5 ${ICON}`} />
      </button>
      <Tip edge="page-start" side="below">
        {swimming ? "Stop being a fish" : "Be a fish"}
      </Tip>
    </div>
  );
};

/** What a fish can do, with the name it is given and its picture. */
const DOINGS: readonly (readonly [Gesture | "follow", string, LucideIcon])[] = [
  ["follow", "Follow Kotako", LocateFixed],
  ["bubbles", "Blow bubbles", Bubbles],
  ["loop", "Do a loop", RotateCw],
  ["nudge", "Nudge Kotako", Hand],
  ["glass", "Leave a bit of sea glass", Gem],
];

/** How long word of why something could not be done stays, in ms. */
const WHY_LASTS = 3500;

/**
 * Word of why something could not be done, for a little while after. Each
 * word from the server is its own, so the same word twice shows twice.
 */
const useWhy = (you: You): string | null => {
  const [gone, setGone] = useState<You | null>(null);

  useEffect(() => {
    if (you.why === null) {
      return;
    }

    const going = setTimeout(() => {
      setGone(you);
    }, WHY_LASTS);

    return () => {
      clearTimeout(going);
    };
  }, [you]);

  return gone === you ? null : you.why;
};

interface FishPadProps {
  you: You;
  ask: (ask: FishAsk) => void;
  /** Whether the camera rides behind the fish, and a way to change that. */
  riding: boolean;
  onRide: () => void;
}

interface RideKeyProps {
  riding: boolean;
  onRide: () => void;
}

/** Has the camera ride behind the fish, or go back to watching Kotako. */
const RideKey = ({ riding, onRide }: RideKeyProps) => {
  const Icon = riding ? VideoOff : Video;
  const label = riding ? "Back to watching Kotako" : "Ride behind your fish";

  return (
    <div className="group relative">
      <button
        aria-label={label}
        aria-pressed={riding}
        className={`${KEY} ${FOCUS} aria-pressed:bg-terracotta`}
        onClick={onRide}
        type="button"
      >
        <Icon aria-hidden="true" className={`size-5 ${ICON}`} />
      </button>
      <Tip side="above">{label}</Tip>
    </div>
  );
};

/**
 * What a fish can do, for a visitor who is one, with a line on how to get
 * about: a tap on the sea floor to swim there, or on Kotako to follow it.
 */
export const FishPad = ({ you, ask, riding, onRide }: FishPadProps) => {
  const why = useWhy(you);

  if (you.id === null) {
    return null;
  }

  return (
    <section
      aria-label="Your fish"
      className={`flex flex-col items-center gap-2 px-3 pt-2 pb-2.5 [--pane-round:1.2rem] ${PANE}`}
    >
      <p className="text-center text-sm/5 font-medium text-pretty">
        {why ?? "Tap the sea floor to swim there, or tap Kotako to follow it."}
      </p>
      <div className="flex items-center gap-2">
        {DOINGS.map(([doing, name, Icon]) => {
          const left = doing === "glass" ? you.glass : null;
          const label = left === null ? name : `${name} (${left} left today)`;

          return (
            <div className="group relative" key={doing}>
              <button
                aria-label={label}
                className={`${KEY} ${FOCUS} disabled:opacity-50`}
                disabled={left === 0}
                onClick={() => {
                  ask({ do: doing });
                }}
                type="button"
              >
                <Icon aria-hidden="true" className={`size-5 ${ICON}`} />
                {left === null ? null : (
                  <span
                    aria-hidden="true"
                    className="bg-terracotta text-foam absolute -top-1 -right-1 grid size-4.5 place-items-center rounded-full text-[0.6875rem] font-bold tabular-nums"
                  >
                    {left}
                  </span>
                )}
              </button>
              <Tip side="above">{label}</Tip>
            </div>
          );
        })}
        <span aria-hidden="true" className="bg-foam/30 mx-0.5 h-6 w-px" />
        <RideKey onRide={onRide} riding={riding} />
      </div>
    </section>
  );
};
