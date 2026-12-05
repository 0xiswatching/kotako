import {
  Frown,
  Heart,
  Laugh,
  Leaf,
  Lightbulb,
  Meh,
  Moon,
  Smile,
  Waves,
  Zap,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { CSSProperties } from "react";

import { describeEnergy, describeMood } from "../../world/describe.ts";
import type { NeedId, Needs } from "../../world/needs.ts";
import { NEED_IDS, NEED_LABELS } from "../../world/needs.ts";
import { levelOf, percentOf, toneOf } from "./levels.ts";
import { ICON, PAPER } from "./surface.ts";
import { Tip } from "./tip.tsx";

const NEED_ICONS: Readonly<Record<NeedId, LucideIcon>> = {
  belly: Leaf,
  comfort: Waves,
  social: Heart,
  curiosity: Lightbulb,
  rest: Moon,
};

/** The face for a mood from -1 to 1. */
const faceFor = (mood: number): LucideIcon => {
  if (mood >= 0.75) {
    return Laugh;
  }

  if (mood >= 0.15) {
    return Smile;
  }

  return mood >= -0.15 ? Meh : Frown;
};

interface GaugeProps {
  label: string;
  /** How full the ring is, from 0 to 1. */
  level: number;
  /** The same in words, such as "72%" or "Cheerful". */
  value: string;
  icon: LucideIcon;
  /** The end of the ring its name lines up with where there is little room. */
  edge?: "start" | "end";
  /** How far its paper is turned, so that no two are cut alike. */
  turn: number;
}

/** One thing about Pikku as an icon in a ring, fuller the better it is. */
const Gauge = ({ label, level, value, icon: Icon, edge, turn }: GaugeProps) => {
  const tone = toneOf(level);
  const percent = percentOf(level);

  return (
    <li className="group relative">
      <meter
        aria-label={label}
        aria-valuetext={value}
        className="sr-only"
        max={100}
        min={0}
        value={percent}
      />
      <div
        aria-hidden="true"
        className={`paper-disc grid size-10 place-items-center sm:size-13 ${PAPER}`}
        style={{ "--paper-turn": `${turn}deg` } as CSSProperties}
      >
        <svg
          className="absolute inset-0 size-full -rotate-90"
          viewBox="0 0 48 48"
        >
          <circle
            className="stroke-ink/12 fill-none"
            cx="24"
            cy="24"
            r="20.4"
            strokeWidth="4"
          />
          <circle
            className="stroke-jade data-low:stroke-brick data-middling:stroke-marigold fill-none"
            cx="24"
            cy="24"
            data-low={tone === "low" ? "" : undefined}
            data-middling={tone === "middling" ? "" : undefined}
            pathLength={100}
            r="20.4"
            strokeDasharray={`${percent} 100`}
            strokeLinecap="round"
            strokeWidth="4"
          />
        </svg>
        <Icon className={`size-5 sm:size-6.5 ${ICON}`} />
      </div>
      <Tip edge={edge} side="above">
        {label} &middot; {value}
      </Tip>
    </li>
  );
};

interface GaugesProps {
  needs: Needs;
  /** Both run from -1 to 1. */
  mood: number;
  energy: number;
}

/** How far each ring's paper is turned, in degrees, along the row. */
const TURNS = [-14, 22, 6, -31, 13, -8, 27];

/** Pikku's needs and feelings, each as a ring, along the bottom. */
export const Gauges = ({ needs, mood, energy }: GaugesProps) => (
  <div className="flex items-center gap-4 sm:gap-7">
    <ul aria-label="Needs" className="flex gap-1.5 sm:gap-3">
      {NEED_IDS.map((id, index) => (
        <Gauge
          edge={index < 2 ? "start" : undefined}
          icon={NEED_ICONS[id]}
          key={id}
          label={NEED_LABELS[id]}
          level={needs[id]}
          turn={TURNS[index] ?? 0}
          value={`${percentOf(needs[id])}%`}
        />
      ))}
    </ul>
    <ul aria-label="Feelings" className="flex gap-1.5 sm:gap-3">
      <Gauge
        edge="end"
        icon={faceFor(mood)}
        label="Mood"
        level={levelOf(mood)}
        turn={TURNS[5] ?? 0}
        value={describeMood(mood)}
      />
      <Gauge
        edge="end"
        icon={Zap}
        label="Energy"
        level={levelOf(energy)}
        turn={TURNS[6] ?? 0}
        value={describeEnergy(energy)}
      />
    </ul>
  </div>
);
