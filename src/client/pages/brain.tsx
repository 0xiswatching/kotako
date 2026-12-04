import type { BrainPage, NoteView } from "../../world/pages.ts";
import { usePage } from "../live/use-page.ts";
import { Note, PageHeading } from "../shell.tsx";

const BULLET = "- ";

/** A run of plain lines, or a run of lines that make a list. */
interface Block {
  list: boolean;
  lines: string[];
}

/** Splits the persona, which is plain text, into paragraphs and lists. */
const blocksOf = (text: string): Block[] => {
  const blocks: Block[] = [];
  for (const line of text.split("\n")) {
    const list = line.startsWith(BULLET);
    const words = (list ? line.slice(BULLET.length) : line).trim();
    const last = blocks.at(-1);
    if (list && last?.list) {
      last.lines.push(words);
    } else if (words !== "") {
      blocks.push({ lines: [words], list });
    }
  }
  return blocks;
};

interface WrittenProps {
  persona: string;
}

const Written = ({ persona }: WrittenProps) => (
  <div className="flex max-w-[65ch] flex-col gap-4 text-base/7 text-stone-700 sm:text-sm/6">
    {blocksOf(persona).map((block) =>
      block.list ? (
        <ul
          className="flex list-disc flex-col gap-2 pl-5"
          key={block.lines.join("\n")}
        >
          {block.lines.map((line) => (
            <li className="text-pretty" key={line}>
              {line}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-pretty" key={block.lines.join("\n")}>
          {block.lines.join(" ")}
        </p>
      )
    )}
  </div>
);

interface AddedProps {
  id: string;
  title: string;
  /** What to say while there is nothing. */
  none: string;
  notes: readonly NoteView[];
}

const Added = ({ id, title, none, notes }: AddedProps) => (
  <section aria-labelledby={id} className="flex flex-col gap-3">
    <h3
      className="text-base font-medium text-balance text-stone-950 sm:text-sm"
      id={id}
    >
      {title}
    </h3>
    {notes.length === 0 ? (
      <p className="text-base/7 text-pretty text-stone-500 sm:text-sm/6">
        {none}
      </p>
    ) : (
      <ul className="flex flex-col gap-3">
        {notes.map((note) => (
          <li
            className="flex flex-col text-base/7 sm:text-sm/6"
            key={`${note.madeOn}:${note.text}`}
          >
            <span className="text-pretty text-stone-950">{note.text}</span>
            <span className="text-stone-500 tabular-nums">
              Day {note.madeOn}
            </span>
          </li>
        ))}
      </ul>
    )}
  </section>
);

interface MindProps {
  page: BrainPage;
}

const Mind = ({ page }: MindProps) => (
  <div className="grid items-start gap-x-12 gap-y-10 border-t border-stone-950/10 pt-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
    <section aria-labelledby="written" className="flex flex-col gap-4">
      <h2
        className="text-base font-medium text-balance text-stone-950 sm:text-sm"
        id="written"
      >
        As written
      </h2>
      <Written persona={page.persona} />
    </section>
    <section aria-labelledby="added" className="flex flex-col gap-8">
      <h2
        className="text-base font-medium text-balance text-stone-950 sm:text-sm"
        id="added"
      >
        Added by Pikku
      </h2>
      <Added
        id="traits"
        none="Pikku has not changed yet. It happens slowly, a little at a time."
        notes={page.traits}
        title="What Pikku has become"
      />
      <Added
        id="skills"
        none="Pikku has not worked anything out yet."
        notes={page.skills}
        title="What Pikku has worked out"
      />
    </section>
  </div>
);

/** Who Pikku is: what was written, and what Pikku has added to it. */
export const Brain = () => {
  const loaded = usePage<BrainPage>("/api/brain");

  return (
    <>
      <PageHeading title="Who Pikku is">
        Pikku began with a few paragraphs about who Pikku is, which never
        change. Everything else here, Pikku added while asleep, from what the
        days were like.
      </PageHeading>
      {loaded.status === "loading" ? <Note>Thinking&hellip;</Note> : null}
      {loaded.status === "failed" || loaded.status === "missing" ? (
        <Note>Pikku could not be reached. Try again in a moment.</Note>
      ) : null}
      {loaded.status === "ready" ? <Mind page={loaded.data} /> : null}
    </>
  );
};
