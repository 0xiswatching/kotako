import { useCallback, useState } from "react";

import type { GiftsPage, KeptGift, OwnGiftsPage } from "../../world/pages.ts";
import { LeaveForm } from "../gifts/leave-form.tsx";
import {
  REFUSALS,
  describeKept,
  describeOwn,
  describeWaiting,
  nameOfKind,
} from "../gifts/words.ts";
import { usePage } from "../live/use-page.ts";
import type { Loaded } from "../live/use-page.ts";
import { Note, PageHeading } from "../shell.tsx";

const REFRESH_MS = 30_000;

const HEADING = "text-base font-medium text-balance text-stone-950 sm:text-sm";
const LINE = "text-base/7 text-pretty sm:text-sm/6";

interface KeptProps {
  gift: KeptGift;
}

const Kept = ({ gift }: KeptProps) => (
  <li className="flex flex-col gap-2">
    {gift.kind === "picture" ? (
      <>
        <div className="flex aspect-4/3 items-center justify-center overflow-hidden rounded-[min(1vw,12px)] bg-stone-950/5">
          <img
            alt=""
            className="max-h-full max-w-full object-contain"
            loading="lazy"
            src={`/api/gifts/${gift.id}.jpg`}
          />
        </div>
        <p className={`${LINE} text-stone-950`}>{gift.caption}</p>
      </>
    ) : (
      <blockquote className={`${LINE} text-stone-950`}>
        &ldquo;{gift.note}&rdquo;
      </blockquote>
    )}
    <p className={`${LINE} text-stone-500 tabular-nums`}>
      {describeKept(gift)}
    </p>
  </li>
);

interface OwnProps {
  mine: Loaded<OwnGiftsPage>;
}

/** The visitor's own gifts, which nobody else is shown. */
const Own = ({ mine }: OwnProps) => {
  const page = mine.status === "ready" ? mine.data : null;

  return (
    <section
      aria-labelledby="yours"
      className="flex flex-col gap-4 border-t border-stone-950/10 pt-8"
    >
      <div className="flex items-baseline justify-between gap-4">
        <h2 className={HEADING} id="yours">
          Your gifts
        </h2>
        {page === null ? null : (
          <span className="shrink-0 text-base/7 text-stone-500 tabular-nums sm:text-sm/6">
            {page.left} more today
          </span>
        )}
      </div>
      {page === null || page.gifts.length === 0 ? (
        <p className={`${LINE} text-stone-500`}>
          You have not left anything yet.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {page.gifts.map((gift) => (
            <li className={`${LINE} text-stone-700`} key={gift.id}>
              <span className="font-medium text-stone-950">
                {nameOfKind(gift.kind)}.
              </span>{" "}
              {describeOwn(gift)}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};

interface ShelfProps {
  page: GiftsPage;
}

/** What Pikku has kept, for anyone to see. */
const Shelf = ({ page }: ShelfProps) => (
  <section aria-labelledby="kept" className="flex flex-col gap-4">
    <div className="flex flex-col gap-1">
      <h2 className={HEADING} id="kept">
        What Pikku has kept
      </h2>
      <p className={`${LINE} text-stone-500`}>
        {describeWaiting(page.waiting)}
      </p>
    </div>
    {page.kept.length === 0 ? (
      <p className={`${LINE} text-stone-500`}>
        Pikku has not kept anything yet.
      </p>
    ) : (
      <ul className="grid gap-x-12 gap-y-8 pt-2 sm:grid-cols-2">
        {page.kept.map((gift) => (
          <Kept gift={gift} key={gift.id} />
        ))}
      </ul>
    )}
  </section>
);

interface DoorProps {
  page: GiftsPage;
  /** How many things have been left from this page since it was opened. */
  left: number;
  onLeft: () => void;
}

const Door = ({ page, left, onLeft }: DoorProps) => {
  // Asked again each time something is left, so the list is never behind.
  const mine = usePage<OwnGiftsPage>(
    `/api/gifts/mine?left=${left}`,
    REFRESH_MS
  );

  return (
    <div className="grid items-start gap-x-12 gap-y-10 border-t border-stone-950/10 pt-6 lg:grid-cols-[22rem_minmax(0,1fr)]">
      <div className="flex flex-col gap-8">
        <section aria-labelledby="leave" className="flex flex-col gap-4">
          <h2 className={HEADING} id="leave">
            Leave something
          </h2>
          {page.open && page.siteKey !== null ? (
            <LeaveForm onLeft={onLeft} siteKey={page.siteKey} />
          ) : (
            <p className={`${LINE} text-stone-500`}>{REFUSALS.closed}</p>
          )}
        </section>
        <Own mine={mine} />
      </div>
      <Shelf page={page} />
    </div>
  );
};

/** Where a visitor leaves something for Pikku, and sees what Pikku kept. */
export const Gifts = () => {
  const [left, setLeft] = useState(0);
  const loaded = usePage<GiftsPage>(`/api/gifts?left=${left}`, REFRESH_MS);
  const onLeft = useCallback(() => {
    setLeft((was) => was + 1);
  }, []);

  return (
    <>
      <PageHeading title="Gifts">
        Leave Pikku a short note or a picture. It lands somewhere on the island
        and waits there until Pikku comes across it. Pikku keeps what Pikku
        likes and lets the rest go. Notes and pictures only, never food.
      </PageHeading>
      {loaded.status === "loading" ? <Note>Looking&hellip;</Note> : null}
      {loaded.status === "failed" || loaded.status === "missing" ? (
        <Note>The island could not be reached. Try again in a moment.</Note>
      ) : null}
      {loaded.status === "ready" ? (
        <Door left={left} onLeft={onLeft} page={loaded.data} />
      ) : null}
    </>
  );
};
