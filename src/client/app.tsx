import { Brain } from "./pages/brain.tsx";
import { Diary } from "./pages/diary.tsx";
import { Island } from "./pages/island.tsx";
import { Memories } from "./pages/memories.tsx";
import { pageFor } from "./routes.ts";
import type { PageId } from "./routes.ts";
import { Note, Shell } from "./shell.tsx";

const TITLES: Readonly<Record<PageId, string | null>> = {
  brain: "Who Pikku is",
  diary: "Diary",
  island: null,
  memories: "Memories",
};

const PAGE: Readonly<Record<PageId, () => React.JSX.Element>> = {
  brain: Brain,
  diary: Diary,
  island: Island,
  memories: Memories,
};

/**
 * Each page is its own address and is loaded afresh, so which one to show is
 * settled once, from the address.
 */
export const App = () => {
  const current = pageFor(window.location.pathname);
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
