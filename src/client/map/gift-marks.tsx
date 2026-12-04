import type { CSSProperties } from "react";

import type { GiftOnMap } from "../../world/gifts.ts";
import { MAP_HEIGHT, MAP_WIDTH, PLACES, PLACE_IDS } from "../../world/map.ts";

const PERCENT = 100;
/** How many gifts are drawn at one place before the rest are counted. */
const DRAWN_PER_PLACE = 3;

/** What is at a place, in words, for anyone who cannot see the marks. */
export const describeMarks = (
  place: string,
  gifts: readonly GiftOnMap[]
): string => {
  const waiting = gifts.filter((gift) => gift.state === "waiting").length;
  const kept = gifts.length - waiting;
  const parts = [
    ...(waiting > 0 ? [`${waiting} waiting to be found`] : []),
    ...(kept > 0 ? [`${kept} that Pikku kept`] : []),
  ];
  return `${place}: ${parts.join(", ")}`;
};

interface MarkProps {
  gift: GiftOnMap;
}

/** A small envelope for a note, or a small framed view for a picture. */
const Mark = ({ gift }: MarkProps) => (
  <span
    className="grid size-5 place-items-center rounded-full bg-white text-stone-800 shadow-sm ring-1 ring-stone-950/10 data-kept:bg-white/70 data-kept:text-stone-500 data-kept:shadow-none"
    data-kept={gift.state === "kept" ? "" : undefined}
  >
    <svg aria-hidden="true" className="size-3.5 shrink-0" viewBox="0 0 16 16">
      {gift.kind === "note" ? (
        <>
          <rect
            fill="currentColor"
            height="9"
            rx="1.5"
            width="12"
            x="2"
            y="3.5"
          />
          <path
            className="fill-none stroke-white"
            d="m3 5.5 5 3.75 5-3.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="1.2"
          />
        </>
      ) : (
        <>
          <rect
            fill="currentColor"
            height="10"
            rx="1.5"
            width="12"
            x="2"
            y="3"
          />
          <circle className="fill-white" cx="10.75" cy="6" r="1.1" />
          <path
            className="fill-white"
            d="m3.5 11.5 3-3.25 2.25 2.25 1.5-1.25 2.25 2.25z"
          />
        </>
      )}
    </svg>
  </span>
);

interface GiftMarksProps {
  /** What visitors have left that is on the island now. */
  gifts: readonly GiftOnMap[];
}

/**
 * What visitors have left, drawn over the map where each thing lies: the
 * ones Pikku has yet to find, and fainter, the last few Pikku kept.
 */
export const GiftMarks = ({ gifts }: GiftMarksProps) => {
  const places = PLACE_IDS.map((id) => ({
    gifts: gifts.filter((gift) => gift.place === id),
    id,
  })).filter((place) => place.gifts.length > 0);

  return places.length === 0 ? null : (
    <ul
      aria-label="Gifts on the island"
      className="pointer-events-none absolute inset-0"
    >
      {places.map((place) => (
        <li
          className="absolute top-(--y) left-(--x) flex translate-x-3 -translate-y-[calc(100%_+_--spacing(4))] items-center gap-0.5"
          key={place.id}
          style={
            {
              "--x": `${(PLACES[place.id].x / MAP_WIDTH) * PERCENT}%`,
              "--y": `${(PLACES[place.id].y / MAP_HEIGHT) * PERCENT}%`,
            } as CSSProperties
          }
        >
          {place.gifts.slice(0, DRAWN_PER_PLACE).map((gift) => (
            <Mark gift={gift} key={gift.id} />
          ))}
          {place.gifts.length > DRAWN_PER_PLACE ? (
            <span
              aria-hidden="true"
              className="rounded-full bg-white px-1.5 text-xs/5 font-medium text-stone-700 tabular-nums shadow-sm ring-1 ring-stone-950/10"
            >
              +{place.gifts.length - DRAWN_PER_PLACE}
            </span>
          ) : null}
          <span className="sr-only">
            {describeMarks(PLACES[place.id].name, place.gifts)}
          </span>
        </li>
      ))}
    </ul>
  );
};
