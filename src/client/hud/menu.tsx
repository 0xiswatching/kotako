import {
  BookOpen,
  Brain,
  FileText,
  Gem,
  Gift,
  History,
  Images,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { DOCS, PANELS } from "../routes.ts";
import type { Panel, PanelId } from "../routes.ts";
import { PANE, SLOT, SLOT_ICON, SLOT_NAME } from "./surface.ts";
import { Tip } from "./tip.tsx";
import { isForBrowser } from "./use-panel.ts";
import { XLink } from "./x-link.tsx";

const ICONS: Readonly<Record<PanelId, LucideIcon>> = {
  brain: Brain,
  diary: BookOpen,
  gallery: Images,
  gifts: Gift,
  memories: History,
  treasure: Gem,
};

/** What holds a way and its tip: each takes an even share of a phone. */
const HOLDER = "group relative flex min-w-0 flex-1 sm:flex-none";

/** Where a way's tip is: only where its name is not written out. */
const UNNAMED = "sm:hidden";

/**
 * How many things are on the doorstep, on a dot at the way's corner. It is
 * the one thing in the row in terracotta, as it is the one that is news.
 */
const COUNT =
  "absolute -top-1.5 -right-1 grid h-4.5 min-w-4.5 place-items-center rounded-full bg-low px-1 text-[0.6875rem]/4 font-black text-ink tabular-nums";

interface WayProps {
  panel: Panel;
  /** Whether this is the panel that is open. */
  current: boolean;
  /** A number to print at its corner, or nothing for none. */
  count: number;
  onOpen: (panel: PanelId | null) => void;
}

/** The way to one panel: a link to its own address, which opens it here. */
const Way = ({ panel, current, count, onOpen }: WayProps) => {
  const Icon = ICONS[panel.id];

  return (
    <div className={HOLDER}>
      <a
        aria-current={current ? "page" : undefined}
        aria-label={
          count > 0 ? `${panel.label}, ${count} on the doorstep` : panel.label
        }
        className={SLOT}
        href={panel.href}
        onClick={(event) => {
          if (isForBrowser(event)) {
            return;
          }

          event.preventDefault();
          onOpen(current ? null : panel.id);
        }}
      >
        <Icon aria-hidden="true" className={SLOT_ICON} />
        <span aria-hidden="true" className={SLOT_NAME}>
          {panel.label}
        </span>
        {count > 0 ? (
          <span aria-hidden="true" className={COUNT}>
            {count}
          </span>
        ) : null}
      </a>
      <div className={UNNAMED}>
        <Tip side="above">
          {count > 0 ? `${panel.label}: ${count} on the doorstep` : panel.label}
        </Tip>
      </div>
    </div>
  );
};

/** The panels a reef has a slot for: all of them, if it has a coin. */
const shownOn = (coin: boolean): readonly Panel[] =>
  coin ? PANELS : PANELS.filter((panel) => panel.id !== "treasure");

interface MenuProps {
  /** The panel that is open, if one is. */
  open: PanelId | null;
  /** Asks for a panel to be opened, or for the open one to be shut. */
  onOpen: (panel: PanelId | null) => void;
  /** How many gifts are on the doorstep, for Kotako to take out. */
  waiting: number;
  /** Whether the reef has a coin, and so a page on it to go to. */
  coin: boolean;
}

/**
 * The way to everything else there is to see about Kotako: one small pane
 * along the foot of the screen, with the name of each page written on it,
 * or on a phone its picture. Each is a link to its own address, which opens
 * it over the reef, and the one whose page is open stays marked. The way to
 * the gifts has how many are on the doorstep at its corner, and the one to
 * the treasure is there only on a reef with a coin. After a fine line come
 * the two that are apart from the reef and open in a tab of the browser's:
 * the docs, and Kotako's account on X.
 */
export const Menu = ({ open, onOpen, waiting, coin }: MenuProps) => (
  <nav
    aria-label="More about Kotako"
    className={`${PANE} flex w-full max-w-sm items-center gap-0.5 p-1 [--pane-round:999px] sm:w-auto sm:max-w-none sm:px-1.5`}
  >
    {shownOn(coin).map((panel) => (
      <Way
        count={panel.id === "gifts" ? waiting : 0}
        current={panel.id === open}
        key={panel.id}
        onOpen={onOpen}
        panel={panel}
      />
    ))}
    <span aria-hidden="true" className="bg-foam/25 mx-1 h-4 w-px" />
    <div className={HOLDER}>
      <a
        aria-label={`${DOCS.label}, in a new tab`}
        className={`${SLOT} opacity-80`}
        href={DOCS.href}
        rel="noopener noreferrer"
        target="_blank"
      >
        <FileText aria-hidden="true" className={SLOT_ICON} />
        <span aria-hidden="true" className={SLOT_NAME}>
          {DOCS.label}
        </span>
      </a>
      <div className={UNNAMED}>
        <Tip side="above">{DOCS.label}</Tip>
      </div>
    </div>
    <XLink />
  </nav>
);
