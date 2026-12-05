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

import { describeEnergy, describeMood } from "../../world/describe.ts";
import type { NeedId, Needs } from "../../world/needs.ts";
import { NEED_IDS, NEED_LABELS } from "../../world/needs.ts";
import { levelOf, percentOf, toneOf } from "./levels.ts";
import { ICON, SURFACE } from "./surface.ts";
import { Tip } from "./tip.tsx";

const NEED_ICONS: Readonly<Record<NeedId, LucideIcon>> = {
  belly: Leaf,
  comfort: Waves,
  company: Heart,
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
}

/** One thing about Pikku as an icon in a ring, fuller the better it is. */
const Gauge = ({ label, level, value, icon: Icon, edge }: GaugeProps) => {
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
        className={`relative grid size-10 place-items-center rounded-full sm:size-12 ${SURFACE}`}
      >
        <svg
          className="absolute inset-0 size-full -rotate-90"
          viewBox="0 0 48 48"
        >
          <circle
            className="fill-none stroke-stone-950/10"
            cx="24"
            cy="24"
            r="21.5"
            strokeWidth="3"
          />
          <circle
            className="fill-none stroke-emerald-500 data-low:stroke-rose-500 data-middling:stroke-amber-500"
            cx="24"
            cy="24"
            data-low={tone === "low" ? "" : undefined}
            data-middling={tone === "middling" ? "" : undefined}
            pathLength={100}
            r="21.5"
            strokeDasharray={`${percent} 100`}
            strokeLinecap="round"
            strokeWidth="3"
          />
        </svg>
        <Icon className={ICON} />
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

/** Pikku's needs and feelings, each as a ring, along the bottom. */
export const Gauges = ({ needs, mood, energy }: GaugesProps) => (
  <div className="flex items-center gap-3 sm:gap-4">
    <ul aria-label="Needs" className="flex gap-1.5 sm:gap-2">
      {NEED_IDS.map((id, index) => (
        <Gauge
          edge={index < 2 ? "start" : undefined}
          icon={NEED_ICONS[id]}
          key={id}
          label={NEED_LABELS[id]}
          level={needs[id]}
          value={`${percentOf(needs[id])}%`}
        />
      ))}
    </ul>
    <ul aria-label="Feelings" className="flex gap-1.5 sm:gap-2">
      <Gauge
        edge="end"
        icon={faceFor(mood)}
        label="Mood"
        level={levelOf(mood)}
        value={describeMood(mood)}
      />
      <Gauge
        edge="end"
        icon={Zap}
        label="Energy"
        level={levelOf(energy)}
        value={describeEnergy(energy)}
      />
    </ul>
  </div>
);
