import {
  Compass,
  Fish,
  Frown,
  Laugh,
  Meh,
  Moon,
  Shell,
  Shrimp,
  Smile,
  Zap,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { describeEnergy, describeMood } from "../../world/describe.ts";
import type { NeedId, Needs } from "../../world/needs.ts";
import { NEED_IDS, NEED_LABELS } from "../../world/needs.ts";
import { levelOf, percentOf, toneOf } from "./levels.ts";
import { ICON } from "./surface.ts";
import { Tip } from "./tip.tsx";

/**
 * A picture for each need, from what answers it on the reef: something to
 * eat, the night, a neighbour, somewhere not yet been, and a shell to be in.
 */
const NEED_ICONS: Readonly<Record<NeedId, LucideIcon>> = {
  belly: Shrimp,
  comfort: Shell,
  company: Fish,
  curiosity: Compass,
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

const PERCENT = 100;

interface GaugeProps {
  label: string;
  /** How well it is, from 0 to 1. */
  level: number;
  /** The same in words, such as "72%" or "Cheerful". */
  value: string;
  icon: LucideIcon;
}

/**
 * One thing about Kotako, in full: its picture, its name, a fine line
 * drawn in as far along as the thing is well, and the figure for it. The
 * line is the cream of the paper while all is well, has a little terracotta
 * in it once the thing starts to weigh on Kotako, and is terracotta when it
 * is pressing, and then its picture beats, slowly. A phone has no room for
 * names and figures: there the line is short and under its picture, so
 * that the seven of them go in one row, and pointing at one gives the rest.
 */
const Gauge = ({ label, level, value, icon: Icon }: GaugeProps) => (
  <li className="group relative max-sm:min-w-0 max-sm:flex-1">
    <meter
      aria-label={label}
      aria-valuetext={value}
      className="sr-only"
      max={100}
      min={0}
      value={percentOf(level)}
    />
    <div
      aria-hidden="true"
      className="group/row flex h-5.5 items-center gap-2 max-sm:h-auto max-sm:flex-col max-sm:gap-1"
      data-tone={toneOf(level)}
    >
      <Icon
        className={`size-4 group-data-[tone=low]/row:animate-pulse motion-reduce:animate-none ${ICON}`}
      />
      <span className="w-17 shrink-0 text-[0.8125rem]/4 font-bold max-sm:hidden">
        {label}
      </span>
      <span
        className="tube h-1 flex-1 group-data-[tone=low]/row:[--tube-colour:var(--color-low)] group-data-[tone=middling]/row:[--tube-colour:var(--color-waning)] max-sm:w-full max-sm:flex-none"
        style={{ "--fill": percentOf(level) / PERCENT }}
      >
        <span />
      </span>
      <span className="w-21 shrink-0 text-right text-[0.8125rem]/4 whitespace-nowrap tabular-nums opacity-85 max-sm:hidden">
        {value}
      </span>
    </div>
    <div className="sm:hidden">
      <Tip side="after">
        {label}: {value}
      </Tip>
    </div>
  </li>
);

interface GaugesProps {
  needs: Needs;
  /** Both run from -1 to 1. */
  mood: number;
  energy: number;
}

/**
 * Kotako's needs and feelings, as the card in the corner of the screen
 * shows them: the five needs, then a fine line, then the two feelings. They
 * are one under another, each with its name and its figure, and on a phone
 * side by side in a single strip, which leaves the reef most of the screen.
 */
export const Gauges = ({ needs, mood, energy }: GaugesProps) => (
  <div className="flex flex-col gap-2 max-sm:flex-row max-sm:gap-2">
    <ul
      aria-label="Needs"
      className="flex flex-col max-sm:flex-5 max-sm:flex-row max-sm:gap-1.5"
    >
      {NEED_IDS.map((id) => (
        <Gauge
          icon={NEED_ICONS[id]}
          key={id}
          label={NEED_LABELS[id]}
          level={needs[id]}
          value={`${percentOf(needs[id])}%`}
        />
      ))}
    </ul>
    <ul
      aria-label="Feelings"
      className="border-foam/20 flex flex-col border-t pt-1.5 max-sm:flex-2 max-sm:flex-row max-sm:gap-1.5 max-sm:border-t-0 max-sm:border-l max-sm:pt-0 max-sm:pl-2"
    >
      <Gauge
        icon={faceFor(mood)}
        label="Mood"
        level={levelOf(mood)}
        value={describeMood(mood)}
      />
      <Gauge
        icon={Zap}
        label="Energy"
        level={levelOf(energy)}
        value={describeEnergy(energy)}
      />
    </ul>
  </div>
);
