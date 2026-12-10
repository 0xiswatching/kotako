/**
 * The pages there are, in the order the menu lists them.
 *
 * The site is built from the files under `pages/`, one for each address, so
 * an address added here needs a page added there.
 */
export const PAGES = [
  { href: "/", id: "reef", label: "Reef" },
  { href: "/diary", id: "diary", label: "Diary" },
  { href: "/memories", id: "memories", label: "Memories" },
  { href: "/gallery", id: "gallery", label: "Gallery" },
  { href: "/gifts", id: "gifts", label: "Gifts" },
  { href: "/brain", id: "brain", label: "Brain" },
  { href: "/treasure", id: "treasure", label: "Treasure" },
] as const;

/**
 * How Kotako works is written up in pages of their own, apart from the reef.
 * They are not part of the viewer: the menu's last button but one opens them
 * in a tab of their own.
 */
export const DOCS = { href: "/docs", label: "Docs" } as const;

/**
 * Kotako's account on X, where what Kotako posts is posted. It is somewhere
 * else altogether too, and the last button of the menu opens it in a tab of
 * its own.
 */
export const ACCOUNT = {
  href: "https://x.com/kotakoworld",
  label: "Kotako on X",
} as const;

/** Pages that have an address and no place in the menu. */
const UNLISTED = [{ href: "/admin", id: "admin" }] as const;

/**
 * Pages for building the reef with. They are there while it is being
 * worked on and are no part of the site that is built for visitors.
 */
const WORKSHOP = [{ href: "/studio", id: "studio" }] as const;

export type PageId =
  | (typeof PAGES)[number]["id"]
  | (typeof UNLISTED)[number]["id"]
  | (typeof WORKSHOP)[number]["id"];

/**
 * The page an address is for, or null if it is for none of them. `building`
 * says whether this is the reef being worked on, not the built site.
 */
export const pageFor = (pathname: string, building = false): PageId | null => {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/u, "") : pathname;
  const pages = [...PAGES, ...UNLISTED, ...(building ? WORKSHOP : [])];

  return pages.find((page) => page.href === path)?.id ?? null;
};

/**
 * Every page but the reef opens over the reef as a panel, so the reef
 * is never left. Each still has its own address, which opens it.
 */
export type PanelId = Exclude<(typeof PAGES)[number]["id"], "reef">;

export type Panel = Extract<(typeof PAGES)[number], { id: PanelId }>;

export const PANELS: readonly Panel[] = PAGES.filter(
  (page): page is Panel => page.id !== "reef"
);

/** The panel an address opens, or null if it opens none. */
export const panelFor = (pathname: string): PanelId | null => {
  const page = pageFor(pathname);

  return PANELS.find((panel) => panel.id === page)?.id ?? null;
};

/** The address that shows a panel, or the bare reef for none. */
export const hrefFor = (panel: PanelId | null): string =>
  PAGES.find((page) => page.id === (panel ?? "reef"))?.href ?? "/";
