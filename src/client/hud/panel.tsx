import { X } from "lucide-react";
import { useEffect, useRef } from "react";
import type { ReactNode } from "react";

import strip from "../panels/stamps/reef-strip.webp?url";
import { FOCUS } from "./surface.ts";

interface PanelProps {
  title: string;
  /** A stamp to print beside the title, by its address, if there is one. */
  stamp: string | null;
  onClose: () => void;
  children: ReactNode;
}

/**
 * A panel that opens over the reef: a sheet of the paper Kotako's prints
 * are on, with its name across the head of it and, where there is room at
 * its foot, the reef as the banner prints it. It is down the right-hand
 * side on a wide screen and across a narrow one, and either way it stops
 * short of the keys above it and of the row of ways below, so that neither
 * moves when it opens. The reef carries on behind it and can still be moved
 * about.
 */
export const Panel = ({ title, stamp, onClose, children }: PanelProps) => {
  const panel = useRef<HTMLDialogElement>(null);

  // Whoever opened it by keyboard is taken into it, and put back after.
  useEffect(() => {
    const before = document.activeElement;
    panel.current?.focus({ preventScroll: true });

    return () => {
      if (before instanceof HTMLElement && before.isConnected) {
        before.focus({ preventScroll: true });
      }
    };
  }, []);

  useEffect(() => {
    const shut = (event: KeyboardEvent): void => {
      // Escape also cancels words half written in a script that is typed a
      // few keys to a character. That is not a wish to shut the page, which
      // would throw away the note they were being written in.
      if (event.key === "Escape" && !event.isComposing) {
        onClose();
      }
    };

    document.addEventListener("keydown", shut);

    return () => {
      document.removeEventListener("keydown", shut);
    };
  }, [onClose]);

  return (
    <dialog
      aria-labelledby="panel-title"
      className="text-ink fixed top-[calc(var(--edge-top)+--spacing(12.5))] bottom-[calc(var(--edge-bottom)+--spacing(14.5))] z-20 m-0 h-auto max-h-none w-auto max-w-none overflow-visible border-0 bg-transparent p-0 transition-[opacity,translate] duration-200 ease-out outline-none max-sm:inset-x-(--edge-left) sm:right-(--edge-right) sm:bottom-[calc(var(--edge-bottom)+--spacing(14))] sm:left-auto sm:w-109 starting:translate-y-3 starting:opacity-0 motion-reduce:starting:translate-y-0"
      id="panel"
      open
      ref={panel}
      tabIndex={-1}
    >
      <div className="pane sheet">
        <header className="border-ink/10 relative flex shrink-0 items-center gap-3 border-b py-2.5 pr-3 pl-6">
          <h2
            className="font-display min-w-0 flex-1 text-[1.625rem]/[1.2] font-bold text-balance sm:text-[1.75rem]/[1.2]"
            id="panel-title"
          >
            {title}
          </h2>
          {stamp === null ? null : (
            <img
              alt=""
              className="size-11 shrink-0 object-contain mix-blend-multiply"
              src={stamp}
            />
          )}
          <button
            aria-label="Close"
            className={`border-ink/60 hover:bg-ink group/close relative grid size-9.5 shrink-0 place-items-center rounded-full border-[1.5px] active:scale-95 ${FOCUS}`}
            onClick={onClose}
            type="button"
          >
            <span
              aria-hidden="true"
              className="absolute top-1/2 left-1/2 size-[max(100%,3rem)] -translate-1/2 pointer-fine:hidden"
            />
            <X
              aria-hidden="true"
              className="stroke-ink group-hover/close:stroke-foam size-4 shrink-0 stroke-[2.4]"
            />
          </button>
        </header>
        <div className="flex min-h-0 flex-1 [scrollbar-width:thin] [scrollbar-color:#cdb98f_transparent] flex-col gap-5 overflow-y-auto overscroll-contain pt-5 pr-6 pb-6 pl-6">
          {children}
          {/* The reef as the banner prints it, at the foot of a page with room. */}
          <img
            alt=""
            className="pointer-events-none -mx-6 mt-auto -mb-6 h-22 w-[calc(100%+3rem)] max-w-none shrink-0 [mask-image:linear-gradient(transparent,#000_40%)] object-cover object-[38%_100%] opacity-90 max-sm:hidden"
            src={strip}
          />
        </div>
      </div>
    </dialog>
  );
};
