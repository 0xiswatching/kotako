interface ThoughtProps {
  text: string;
  /** Whether it is up. Once it is not, it fades where it is. */
  open: boolean;
}

/**
 * Something Pikku thought, in a bubble that hangs over Pikku's head. Whatever
 * holds it sets `--tail` to move the tail along, so that the tail still
 * points at Pikku when the bubble has had to move over. The words have no
 * quotation marks round them: the tail says whose they are.
 */
export const Thought = ({ text, open }: ThoughtProps) => (
  <div className="pb-2.5">
    <blockquote
      className="bg-paper-bright text-ink shadow-cut relative w-max max-w-[min(18rem,calc(100vw-1.5rem))] origin-bottom rounded-3xl px-4 py-2.5 text-center text-base/6 font-semibold text-pretty transition-[opacity,scale] duration-200 ease-out data-closed:scale-95 data-closed:opacity-0 motion-reduce:scale-100 starting:scale-90 starting:opacity-0"
      data-closed={open ? undefined : ""}
    >
      {text}
      <span
        aria-hidden="true"
        className="bg-paper-bright absolute top-full left-[calc(50%+var(--tail,0px))] size-3 -translate-1/2 rotate-45 rounded-xs"
      />
    </blockquote>
  </div>
);
