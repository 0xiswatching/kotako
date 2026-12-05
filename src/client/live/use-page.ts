import { useEffect, useState } from "react";

/** How asking the server for a page's contents has gone so far. */
export type Loaded<T> =
  | { status: "loading" }
  | { status: "ready"; data: T }
  /** The server has no such thing. */
  | { status: "missing" }
  | { status: "failed" };

/** Asks once. Gives null if the server has no such thing. */
const ask = async <T>(url: string, signal: AbortSignal): Promise<T | null> => {
  const response = await fetch(url, { signal });

  if (response.status === 404) {
    return null;
  }

  if (!response.ok) {
    throw new Error(`The server answered ${response.status}.`);
  }

  // SAFETY: this is our own server's answer. Each caller names the type the
  // server builds for the address it asks, from `src/world/pages.ts`.
  return (await response.json()) as T;
};

/**
 * Asks the server for what a page shows, and asks again every so often if
 * told to. What was last heard stays on the page if a later ask fails.
 */
export const usePage = <T>(
  url: string,
  refreshMs: number | null = null
): Loaded<T> => {
  const [loaded, setLoaded] = useState<Loaded<T>>({ status: "loading" });

  useEffect(() => {
    const controller = new AbortController();

    const load = async (): Promise<void> => {
      try {
        const data = await ask<T>(url, controller.signal);
        setLoaded(
          data === null ? { status: "missing" } : { data, status: "ready" }
        );
      } catch {
        if (!controller.signal.aborted) {
          setLoaded((current) =>
            current.status === "ready" ? current : { status: "failed" }
          );
        }
      }
    };

    load();

    const timer =
      refreshMs === null
        ? null
        : setInterval(() => {
            load();
          }, refreshMs);

    return () => {
      controller.abort();

      if (timer !== null) {
        clearInterval(timer);
      }
    };
  }, [url, refreshMs]);

  return loaded;
};
