interface ThoughtProps {
  text: string;
  /** Whether it is up. Once it is not, it fades where it is. */
  open: boolean;
}

/**
 * Something Pikku thought, in a bubble that hangs over Pikku's head. Whatever
 * holds it sets `--tail` to move the tail along, so that the tail still
 * points at Pikku when the bubble has had to move over.
 */
export const Thought = ({ text, open }: ThoughtProps) => (
  <div className="pb-2.5">
    <blockquote
      className="relative w-max max-w-[min(18rem,calc(100vw-1.5rem))] origin-bottom rounded-3xl bg-white px-4 py-2.5 text-center text-base/6 font-medium text-pretty text-stone-800 shadow-lg ring-1 ring-stone-950/5 transition-[opacity,scale] duration-200 ease-out data-closed:scale-95 data-closed:opacity-0 motion-reduce:scale-100 starting:scale-90 starting:opacity-0"
      data-closed={open ? undefined : ""}
    >
      &ldquo;{text}&rdquo;
      <span
        aria-hidden="true"
        className="absolute top-full left-[calc(50%+var(--tail,0px))] size-3 -translate-1/2 rotate-45 rounded-xs bg-white"
      />
    </blockquote>
  </div>
);
