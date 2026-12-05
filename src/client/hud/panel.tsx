import { X } from "lucide-react";
import { useEffect, useRef } from "react";
import type { ReactNode } from "react";

import { FOCUS, ICON, PAPER, PRESSED } from "./surface.ts";

interface PanelProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
}

/**
 * A panel that opens over the island: down the right-hand side on a wide
 * screen, and up from the bottom on a narrow one. The island carries on
 * behind it and can still be moved about.
 */
export const Panel = ({ title, onClose, children }: PanelProps) => {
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
      if (event.key === "Escape") {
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
      className="bg-paper-bright text-ink shadow-cut fixed z-20 m-0 flex h-auto max-h-none w-auto max-w-none flex-col overflow-hidden border-0 bg-(image:--paper-grain) p-0 transition-[opacity,translate] duration-200 ease-out outline-none max-sm:inset-x-0 max-sm:top-[calc(var(--edge-top)+--spacing(13))] max-sm:bottom-0 max-sm:rounded-t-3xl sm:top-[calc(var(--edge-top)+--spacing(13))] sm:right-(--edge-right) sm:bottom-[calc(var(--edge-bottom)+--spacing(15))] sm:left-auto sm:w-104 sm:rounded-3xl starting:translate-y-3 starting:opacity-0 motion-reduce:starting:translate-y-0"
      id="panel"
      open
      ref={panel}
      tabIndex={-1}
    >
      <header className="border-ink/10 flex shrink-0 items-center justify-between gap-4 border-b py-3 pr-3 pl-5">
        <h2
          className="text-ink min-w-0 truncate text-xl font-semibold"
          id="panel-title"
        >
          {title}
        </h2>
        <button
          aria-label="Close"
          className={`paper-disc grid size-9 shrink-0 place-items-center [--paper-turn:19deg] ${PAPER} ${PRESSED} ${FOCUS}`}
          onClick={onClose}
          type="button"
        >
          <span
            aria-hidden="true"
            className="absolute top-1/2 left-1/2 size-[max(100%,3rem)] -translate-1/2 pointer-fine:hidden"
          />
          <X aria-hidden="true" className={`size-5 ${ICON}`} />
        </button>
      </header>
      <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto overscroll-contain p-5 pb-[max(--spacing(5),env(safe-area-inset-bottom))]">
        {children}
      </div>
    </dialog>
  );
};
