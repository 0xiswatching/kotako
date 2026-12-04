import type { CSSProperties } from "react";

import { describeEnergy, describeMood } from "../../world/describe.ts";

interface FeelingsProps {
  /** Both run from -1 to 1. */
  mood: number;
  energy: number;
}

interface FeelingProps {
  id: string;
  label: string;
  value: number;
  word: string;
}

const PERCENT = 100;
const HALF = 50;

/**
 * One feeling on a line with its middle marked: the bar grows to the right
 * of the middle when the feeling is good and to the left when it is not.
 */
const Feeling = ({ id, label, value, word }: FeelingProps) => {
  const reach = Math.abs(value) * HALF;
  const style = {
    "--from": `${value < 0 ? HALF - reach : HALF}%`,
    "--reach": `${reach}%`,
  } as CSSProperties;

  return (
    <li className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-4 text-base/7 sm:text-sm/6">
        <span className="truncate text-stone-700" id={id}>
          {label}
        </span>
        <span className="shrink-0 font-medium text-stone-950">{word}</span>
      </div>
      <meter
        aria-labelledby={id}
        aria-valuetext={word}
        className="sr-only"
        max={PERCENT}
        min={-PERCENT}
        value={Math.round(value * PERCENT)}
      />
      <div
        aria-hidden="true"
        className="relative h-1.5 rounded-full bg-stone-950/10"
      >
        <div
          className="bg-pikku-body absolute inset-y-0 left-(--from) w-(--reach) rounded-full"
          style={style}
        />
        <div className="absolute -inset-y-0.5 left-1/2 w-px bg-stone-950/40" />
      </div>
    </li>
  );
};

export const Feelings = ({ mood, energy }: FeelingsProps) => (
  <section
    aria-labelledby="feelings"
    className="flex flex-col gap-4 border-t border-stone-950/10 py-8 @2xl:border-t-0 @2xl:pt-0"
  >
    <h2
      className="text-base font-medium text-balance text-stone-950 sm:text-sm"
      id="feelings"
    >
      Feelings
    </h2>
    <ul className="flex flex-col gap-4">
      <Feeling
        id="feeling-mood"
        label="Mood"
        value={mood}
        word={describeMood(mood)}
      />
      <Feeling
        id="feeling-energy"
        label="Energy"
        value={energy}
        word={describeEnergy(energy)}
      />
    </ul>
  </section>
);
