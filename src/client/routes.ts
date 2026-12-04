/** The pages there are, in the order the menu lists them. */
export const PAGES = [
  { href: "/", id: "island", label: "Island" },
  { href: "/diary", id: "diary", label: "Diary" },
  { href: "/memories", id: "memories", label: "Memories" },
  { href: "/gallery", id: "gallery", label: "Gallery" },
  { href: "/gifts", id: "gifts", label: "Gifts" },
  { href: "/brain", id: "brain", label: "Brain" },
] as const;

/** Pages that have an address and no place in the menu. */
const UNLISTED = [{ href: "/admin", id: "admin" }] as const;

export type PageId =
  | (typeof PAGES)[number]["id"]
  | (typeof UNLISTED)[number]["id"];

/** The page an address is for, or null if it is for none of them. */
export const pageFor = (pathname: string): PageId | null => {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/u, "") : pathname;
  return [...PAGES, ...UNLISTED].find((page) => page.href === path)?.id ?? null;
};
