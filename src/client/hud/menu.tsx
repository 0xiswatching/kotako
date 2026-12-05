import { BookOpen, Brain, Gift, History, Images } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { PANELS } from "../routes.ts";
import type { PanelId } from "../routes.ts";
import { FOCUS, SURFACE } from "./surface.ts";
import { Tip } from "./tip.tsx";

const ICONS: Readonly<Record<PanelId, LucideIcon>> = {
  brain: Brain,
  diary: BookOpen,
  gallery: Images,
  gifts: Gift,
  memories: History,
};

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
  <nav aria-label="More about Pikku" className="flex gap-2 max-sm:flex-col">
    {PANELS.map((panel) => {
      const Icon = ICONS[panel.id];

      return (
        <div className="group relative" key={panel.id}>
          <a
            aria-current={panel.id === open ? "page" : undefined}
            aria-label={panel.label}
            className={`group/link relative grid size-11 place-items-center rounded-full hover:bg-white aria-[current=page]:bg-white sm:size-10 ${SURFACE} ${FOCUS}`}
            href={panel.href}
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
              className="size-5 shrink-0 stroke-stone-600 group-aria-[current=page]/link:stroke-orange-700"
            />
          </a>
          {panel.id === open ? null : (
            <div className="max-sm:hidden">
              <Tip
                align={panel.id === PANELS.at(-1)?.id ? "end" : "middle"}
                side="below"
              >
                {panel.label}
              </Tip>
            </div>
          )}
        </div>
      );
    })}
  </nav>
);
