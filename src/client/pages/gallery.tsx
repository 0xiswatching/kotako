import type { GalleryPage, MadeThing } from "../../world/pages.ts";
import { countMade, describeMade } from "../gallery/words.ts";
import { usePage } from "../live/use-page.ts";
import { Note, PageHeading } from "../shell.tsx";

const REFRESH_MS = 60_000;

const LINE = "text-base/7 text-pretty sm:text-sm/6";

interface ThingProps {
  thing: MadeThing;
}

const Thing = ({ thing }: ThingProps) => (
  <li className="flex flex-col gap-3">
    <img
      alt=""
      className="h-auto w-full rounded-[min(1vw,12px)] bg-stone-950/5 outline-1 -outline-offset-1 outline-black/10"
      height={thing.height}
      loading="lazy"
      src={`/api/gallery/${thing.id}.png`}
      width={thing.width}
    />
    <div className="flex flex-col gap-1">
      <h2 className="text-base font-medium text-balance text-stone-950 sm:text-sm">
        {thing.title}
      </h2>
      <p className={`${LINE} text-stone-950`}>{thing.shows}</p>
      <p className={`${LINE} text-stone-500 tabular-nums`}>
        {describeMade(thing)}
      </p>
    </div>
  </li>
);

interface MadeProps {
  page: GalleryPage;
}

const Made = ({ page }: MadeProps) =>
  page.things.length === 0 ? (
    <Note>Pikku has not made anything yet.</Note>
  ) : (
    <div className="flex flex-col gap-6 border-t border-stone-950/10 pt-6">
      <p className={`${LINE} text-stone-500 tabular-nums`}>
        {countMade(page.things.length)}
      </p>
      <ul className="grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
        {page.things.map((thing) => (
          <Thing key={thing.id} thing={thing} />
        ))}
      </ul>
    </div>
  );

/** Everything Pikku has made at the workbench, newest first. */
export const Gallery = () => {
  const loaded = usePage<GalleryPage>("/api/gallery", REFRESH_MS);

  return (
    <>
      <PageHeading title="Gallery">
        Now and then Pikku makes something at the workbench in the Shed, out of
        whatever is lying about. Pikku decides what to make, and a model draws a
        picture of it from Pikku&rsquo;s words.
      </PageHeading>
      {loaded.status === "loading" ? <Note>Looking&hellip;</Note> : null}
      {loaded.status === "failed" || loaded.status === "missing" ? (
        <Note>The island could not be reached. Try again in a moment.</Note>
      ) : null}
      {loaded.status === "ready" ? <Made page={loaded.data} /> : null}
    </>
  );
};
