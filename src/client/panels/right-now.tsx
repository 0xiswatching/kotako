import type { Activity } from "../../world/activities.ts";
import { describeDoing, placeOf } from "../../world/describe.ts";

interface RightNowProps {
  activity: Activity;
  /** Why Pikku is doing it, in Pikku's own words. */
  thought: string | null;
}

const capitalise = (text: string): string =>
  text.charAt(0).toUpperCase() + text.slice(1);

export const RightNow = ({ activity, thought }: RightNowProps) => {
  const place = placeOf(activity);

  return (
    <section aria-labelledby="right-now" className="flex flex-col gap-3 pb-8">
      <h2
        className="text-base font-medium text-balance text-stone-500 sm:text-sm"
        id="right-now"
      >
        Right now
      </h2>
      <p className="text-2xl font-semibold tracking-tight text-balance text-stone-950">
        {describeDoing(activity)}
      </p>
      {thought === null ? null : (
        <blockquote className="text-base/7 text-pretty text-stone-700 sm:text-sm/6">
          &ldquo;{thought}&rdquo;
        </blockquote>
      )}
      <p className="text-base/7 text-pretty text-stone-500 sm:text-sm/6">
        <span className="font-medium text-stone-700">
          {capitalise(place.name)}.
        </span>{" "}
        {place.blurb}
      </p>
    </section>
  );
};
