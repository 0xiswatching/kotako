import { Suspense, lazy } from "react";

import { Admin } from "./pages/admin.tsx";
import { Reef } from "./pages/reef.tsx";
import { pageFor } from "./routes.ts";
import { Note, Shell } from "./shell.tsx";

const fetchStudio = async () => {
  const page = await import("./pages/studio.tsx");

  return { default: page.Studio };
};

/**
 * The page for looking at the reef while building it. The built site does
 * not have it: its address is no page there, and none of it is sent.
 */
const Studio = import.meta.env.DEV ? lazy(fetchStudio) : null;

/**
 * There is one page, the reef, and everything else about Kotako opens over
 * it. Which of those is open to begin with is settled from the address. The
 * few pages for looking after the reef are apart from it.
 */
export const App = () => {
  const current = pageFor(window.location.pathname, import.meta.env.DEV);

  if (Studio && current === "studio") {
    return (
      <Shell title="Studio">
        <Suspense>
          <Studio />
        </Suspense>
      </Shell>
    );
  }

  if (current === null || current === "studio") {
    return (
      <Shell title="Not found">
        <Note>There is nothing here. Kotako is on the reef.</Note>
      </Shell>
    );
  }

  if (current === "admin") {
    return (
      <Shell title="Admin">
        <Admin />
      </Shell>
    );
  }

  return <Reef opened={current === "reef" ? null : current} />;
};
