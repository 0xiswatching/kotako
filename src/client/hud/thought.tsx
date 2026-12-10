/** One of the puffs of ink over Kotako's head, and whether it is still up. */
export interface Shown {
  text: string;
  /** Whether it is up. Once it is not, it fades where it is. */
  open: boolean;
  /** Tells it from the one before it, even when the words are the same. */
  id: string | null;
}

interface PuffProps {
  text: string;
  open: boolean;
  /**
   * Whether it is the one nearest Kotako. That one's drops trail down to
   * Kotako. The drops of one above it only join it to the one below.
   */
  nearest: boolean;
  /** Whether Kotako wrote it out, and did not only think it. */
  written: boolean;
}

/** A thought longer than this is one Kotako sat down to think. */
const LONG = 160;

/** A long thought gets a wider puff and smaller words, to stay a puff. */
const ROOM = {
  long: "max-w-[min(26rem,calc(100vw-2rem))] text-sm/6",
  short: "max-w-[min(18rem,calc(100vw-2rem))] text-base/6",
};

/**
 * Where a puff's drops are and how wide the puff has to be. Whatever holds
 * the puffs sets `--tail` to move the drops along, so that they still lead
 * to Kotako when the puffs have had to move over. That is worked out for the
 * widest of them, so the one with the drops is always as wide as that.
 */
const TAIL = {
  joining: { gap: "pb-3", puff: "", tail: "left-1/2" },
  pointing: {
    gap: "justify-self-stretch pb-5",
    puff: "min-w-full",
    tail: "left-[calc(50%+var(--tail,0px))]",
  },
};

/**
 * What is written is in a hand, as it was written with the tip of an arm.
 * What is only thought is in the page's own letters, and a little fainter.
 */
const HAND = {
  thought: "font-bold opacity-90",
  written: "font-ink text-[1.0625em]",
};

/**
 * A puff of ink in the water with words in it, and under it two drops of
 * the same ink, the second smaller and lower than the first. The one
 * nearest Kotako lets two small bubbles go, which rise beside it.
 */
const Puff = ({ text, open, nearest, written }: PuffProps) => {
  const tail = nearest ? TAIL.pointing : TAIL.joining;

  return (
    <div className={tail.gap}>
      <blockquote
        className={`ink-cloud text-foam w-max ${tail.puff} ${text.length > LONG ? ROOM.long : ROOM.short} ${written ? HAND.written : HAND.thought} origin-bottom px-5 py-3 text-center text-pretty transition-[opacity,scale] duration-300 ease-out data-closed:scale-95 data-closed:opacity-0 motion-reduce:data-closed:scale-100 starting:scale-90 starting:opacity-0 motion-reduce:starting:scale-100`}
        data-closed={open ? undefined : ""}
      >
        <span className="ink-words">{text}</span>
        <span
          aria-hidden="true"
          className={`bg-ink/85 absolute top-full ${tail.tail} size-2.5 -translate-x-1/2 translate-y-1 rounded-full shadow-[3px_10px_0_-2.5px_rgb(31_63_40/0.85)]`}
        />
        {nearest ? (
          <>
            <span
              aria-hidden="true"
              className="ink-bubble -top-1 -right-5 size-2.5"
            />
            <span
              aria-hidden="true"
              className="ink-bubble top-3 -right-8 size-1.5 [animation-delay:1.8s]"
            />
          </>
        ) : null}
      </blockquote>
    </div>
  );
};

interface OverheadProps {
  /** What Kotako is thinking, if anything. */
  thought: Shown | null;
  /** What Kotako has just written, if anything. */
  said: Shown | null;
}

/**
 * What hangs in the water over Kotako's head: what Kotako thinks, and under
 * it what Kotako writes. Kotako cannot speak, so what it says it writes in
 * ink, and both are shown as ink. A thought has no quotation marks round it,
 * as the drops say whose it is. Something written has them, and is in a
 * hand, which is how the two are told apart.
 */
export const Overhead = ({ thought, said }: OverheadProps) => (
  <div className="grid justify-items-center">
    {thought === null ? null : (
      <Puff
        key={thought.id}
        nearest={said === null}
        open={thought.open}
        text={thought.text}
        written={false}
      />
    )}
    {said === null ? null : (
      <Puff
        key={said.id}
        nearest
        open={said.open}
        text={`“${said.text}”`}
        written
      />
    )}
  </div>
);
