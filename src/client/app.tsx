import { Suspense, lazy } from "react";

import { Admin } from "./pages/admin.tsx";
import { Brain } from "./pages/brain.tsx";
import { Diary } from "./pages/diary.tsx";
import { Gallery } from "./pages/gallery.tsx";
import { Gifts } from "./pages/gifts.tsx";
import { Island } from "./pages/island.tsx";
import { Memories } from "./pages/memories.tsx";
import { pageFor } from "./routes.ts";
import type { PageId } from "./routes.ts";
import { Note, Shell } from "./shell.tsx";

const TITLES: Readonly<Record<PageId, string | null>> = {
  admin: "Admin",
  brain: "Who Pikku is",
  diary: "Diary",
  gallery: "Gallery",
  gifts: "Gifts",
  island: null,
  memories: "Memories",
};

const PAGE: Readonly<Record<PageId, () => React.JSX.Element>> = {
  admin: Admin,
  brain: Brain,
  diary: Diary,
  gallery: Gallery,
  gifts: Gifts,
  island: Island,
  memories: Memories,
};

/** The page for looking at the island while building it. Development only. */
const STUDIO = "/studio";
const Studio = import.meta.env.DEV
  ? lazy(async () => {
      const page = await import("./pages/studio.tsx");
      return { default: page.Studio };
    })
  : null;

/**
 * Each page is its own address and is loaded afresh, so which one to show is
 * settled once, from the address.
 */
export const App = () => {
  const current = pageFor(window.location.pathname);
  if (Studio && window.location.pathname === STUDIO) {
    return (
      <Shell current={null} title="Studio">
        <Suspense>
          <Studio />
        </Suspense>
      </Shell>
    );
  }
  if (current === null) {
    return (
      <Shell current={null} title="Not found">
        <Note>There is nothing here. Pikku is on the island.</Note>
      </Shell>
    );
  }
  const Page = PAGE[current];

  return (
    <Shell current={current} title={TITLES[current]}>
      <Page />
    </Shell>
  );
};
