import { useEffect, useState } from "react";
import type { ReactNode } from "react";

import { PAGES } from "./routes.ts";
import type { PageId } from "./routes.ts";

const Mark = () => (
  <svg aria-hidden="true" className="size-7 shrink-0" viewBox="0 0 32 32">
    <circle className="fill-pikku-ears" cx="8" cy="8" r="5" />
    <circle className="fill-pikku-ears" cx="24" cy="8" r="5" />
    <circle className="fill-pikku-belly" cx="8" cy="8" r="2.4" />
    <circle className="fill-pikku-belly" cx="24" cy="8" r="2.4" />
    <circle className="fill-pikku-body" cx="16" cy="17" r="12" />
    <ellipse className="fill-pikku-cheeks" cx="16" cy="21" rx="7.5" ry="5.5" />
    <circle className="fill-pikku-features" cx="11" cy="15" r="1.6" />
    <circle className="fill-pikku-features" cx="21" cy="15" r="1.6" />
    <ellipse
      className="fill-pikku-features"
      cx="16"
      cy="19"
      rx="2.2"
      ry="1.5"
    />
    <path
      className="stroke-pikku-features fill-none"
      d="M12 22.5Q16 26 20 22.5"
      strokeLinecap="round"
      strokeWidth="1.2"
    />
  </svg>
);

interface LinksProps {
  current: PageId | null;
}

const Links = ({ current }: LinksProps) =>
  PAGES.map((page) => (
    <a
      aria-current={page.id === current ? "page" : undefined}
      className="text-stone-500 hover:text-stone-950 aria-[current=page]:text-stone-950"
      href={page.href}
      key={page.id}
    >
      {page.label}
    </a>
  ));

interface ShellProps {
  /** The page being shown, or null if it is not one of the menu's. */
  current: PageId | null;
  /** What the browser's tab says, before the name of the site. */
  title: string | null;
  children: ReactNode;
}

const SITE = "Pikku\u2019s World";

/** What every page has around it: the name, the menu and the footer. */
export const Shell = ({ current, title, children }: ShellProps) => {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    document.title = title === null ? SITE : `${title} \u00B7 ${SITE}`;
  }, [title]);

  return (
    <div className="isolate min-h-dvh bg-white text-stone-950">
      <div className="mx-auto flex max-w-7xl flex-col gap-6 p-4 sm:p-6 lg:p-8">
        <header className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-6">
            <div className="flex text-lg">
              <a
                aria-label="Homepage"
                className="flex items-center gap-2.5 font-semibold tracking-tight text-stone-950"
                href="/"
              >
                <Mark />
                Pikku&rsquo;s World
              </a>
            </div>
            <nav
              aria-label="Pages"
              className="flex gap-6 text-sm/6 max-sm:hidden"
            >
              <Links current={current} />
            </nav>
            <button
              aria-controls="menu"
              aria-expanded={open}
              aria-label="Menu"
              className="relative sm:hidden"
              onClick={() => {
                setOpen((was) => !was);
              }}
              type="button"
            >
              <span
                aria-hidden="true"
                className="absolute top-1/2 left-1/2 size-[max(100%,3rem)] -translate-1/2 pointer-fine:hidden"
              />
              {/* The "bars-3" icon from Heroicons (MIT), at its 20px size. */}
              <svg
                aria-hidden="true"
                className="size-5 shrink-0 fill-stone-950"
                viewBox="0 0 20 20"
              >
                <path
                  clipRule="evenodd"
                  d="M2 4.75A.75.75 0 0 1 2.75 4h14.5a.75.75 0 0 1 0 1.5H2.75A.75.75 0 0 1 2 4.75ZM2 10a.75.75 0 0 1 .75-.75h14.5a.75.75 0 0 1 0 1.5H2.75A.75.75 0 0 1 2 10Zm0 5.25a.75.75 0 0 1 .75-.75h14.5a.75.75 0 0 1 0 1.5H2.75a.75.75 0 0 1-.75-.75Z"
                  fillRule="evenodd"
                />
              </svg>
            </button>
          </div>
          <nav
            aria-label="Pages"
            className="flex flex-col gap-2 border-t border-stone-950/10 pt-4 text-base/7 sm:hidden"
            hidden={!open}
            id="menu"
          >
            <Links current={current} />
          </nav>
        </header>
        <main className="flex flex-col gap-4">{children}</main>
        <footer className="border-t border-stone-950/10 pt-6">
          <p className="max-w-[65ch] text-base/7 text-pretty text-stone-500 sm:text-sm/6">
            Pikku is a capybara who lives on a small island that keeps Pacific
            time. Pikku wakes at six in the morning and is asleep by ten at
            night.
          </p>
        </footer>
      </div>
    </div>
  );
};

interface NoteProps {
  children: ReactNode;
}

/** A line that stands in for a page's contents while there are none. */
export const Note = ({ children }: NoteProps) => (
  <output className="block py-24 text-center text-base/7 text-stone-500 sm:text-sm/6">
    {children}
  </output>
);

interface PageHeadingProps {
  title: string;
  children: ReactNode;
}

/** The name of a page and a sentence or two on what it shows. */
export const PageHeading = ({ title, children }: PageHeadingProps) => (
  <div className="flex flex-col gap-2 pt-2">
    <h1 className="text-2xl font-semibold tracking-tight text-balance text-stone-950">
      {title}
    </h1>
    <p className="max-w-[65ch] text-base/7 text-pretty text-stone-600 sm:text-sm/6">
      {children}
    </p>
  </div>
);
