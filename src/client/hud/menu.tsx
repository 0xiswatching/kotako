import { BookOpen, Brain, Gift, History, Images } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { CSSProperties } from "react";

import { PANELS } from "../routes.ts";
import type { PanelId } from "../routes.ts";
import { FOCUS, ICON, PAPER, PRESSED } from "./surface.ts";
import { Tip } from "./tip.tsx";

const ICONS: Readonly<Record<PanelId, LucideIcon>> = {
  brain: Brain,
  diary: BookOpen,
  gallery: Images,
  gifts: Gift,
  memories: History,
};

/** How far each button's paper is turned, in degrees, along the row. */
const TURNS = [-9, 17, 4, -22, 11];

interface MenuProps {
  /** The panel that is open, if one is. */
  open: PanelId | null;
  /** Asks for a panel to be opened, or for the open one to be shut. */
  onOpen: (panel: PanelId | null) => void;
}

/**
 * The way to everything else there is to see about Pikku. Each is a link to
 * its own address, which opens it over the island.
 */
export const Menu = ({ open, onOpen }: MenuProps) => (
  <nav aria-label="More about Pikku" className="flex gap-2.5 max-sm:flex-col">
    {PANELS.map((panel, index) => {
      const Icon = ICONS[panel.id];

      return (
        <div className="group relative" key={panel.id}>
          <a
            aria-current={panel.id === open ? "page" : undefined}
            aria-label={panel.label}
            className={`group/link paper-disc grid size-11 place-items-center aria-[current=page]:[--paper-colour:var(--color-ink)] sm:size-12 ${PAPER} ${PRESSED} ${FOCUS}`}
            href={panel.href}
            style={
              { "--paper-turn": `${TURNS[index] ?? 0}deg` } as CSSProperties
            }
            onClick={(event) => {
              // Left to the browser if it is asked for a new tab or window.
              if (
                event.metaKey ||
                event.ctrlKey ||
                event.shiftKey ||
                event.button !== 0
              ) {
                return;
              }
              event.preventDefault();
              onOpen(panel.id === open ? null : panel.id);
            }}
          >
            <span
              aria-hidden="true"
              className="absolute top-1/2 left-1/2 size-[max(100%,3rem)] -translate-1/2 pointer-fine:hidden"
            />
            <Icon
              aria-hidden="true"
              className={`group-aria-[current=page]/link:stroke-paper size-5.5 sm:size-6 ${ICON}`}
            />
          </a>
          {panel.id === open ? null : (
            <div className="max-sm:hidden">
              <Tip side="below">{panel.label}</Tip>
            </div>
          )}
        </div>
      );
    })}
  </nav>
);
