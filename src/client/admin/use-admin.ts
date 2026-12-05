import { useCallback, useEffect, useState } from "react";

import type { AdminPage, HappeningAnswer } from "../../world/admin.ts";

/** Where the secret is kept: in this tab, and gone when the tab is closed. */
const KEY = "pikku-admin-secret";

const REFRESH_MS = 10_000;

/** Why the admin page is not open. */
export type Locked =
  /** Nobody has given a secret yet. */
  | "none"
  /** The secret that was given is not the right one. */
  | "wrong"
  /** The server has no secret set, so there is no admin page. */
  | "off"
  /** The server could not be reached. */
  | "failed";

/** How far the admin page has got. */
export type Door =
  | { status: "locked"; why: Locked }
  | { status: "opening" }
  | { status: "open"; page: AdminPage };

const remembered = (): string | null => {
  try {
    return sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
};

const keep = (secret: string | null): void => {
  try {
    if (secret === null) {
      sessionStorage.removeItem(KEY);
    } else {
      sessionStorage.setItem(KEY, secret);
    }
  } catch {
    // A browser that keeps nothing asks for the secret again next time.
  }
};

interface Asking {
  secret: string;
  path: string;
  /** What to send. A request that sends nothing only reads. */
  body?: unknown;
  post?: boolean;
}

/** Asks the server, carrying the secret. Null if it could not be reached. */
const ask = async (asking: Asking): Promise<Response | null> => {
  const sends = asking.post === true || asking.body !== undefined;

  try {
    return await fetch(`/api/admin${asking.path}`, {
      body: asking.body === undefined ? undefined : JSON.stringify(asking.body),
      headers: { Authorization: `Bearer ${asking.secret}` },
      method: sends ? "POST" : "GET",
    });
  } catch {
    return null;
  }
};

/** Why the server would not show the page, by the status it answered with. */
const REFUSALS: ReadonlyMap<number, Locked> = new Map([
  [401, "wrong"],
  [404, "off"],
]);

const isLocked = (answer: AdminPage | Locked): answer is Locked =>
  typeof answer === "string";

/** Reads the page, or says why it cannot be read. */
const read = async (secret: string): Promise<AdminPage | Locked> => {
  const response = await ask({ path: "", secret });

  if (response === null) {
    return "failed";
  }

  if (!response.ok) {
    return REFUSALS.get(response.status) ?? "failed";
  }

  // SAFETY: this is our own server's answer, and it builds the page as the
  // same `AdminPage`, from `src/world/admin.ts`.
  return (await response.json()) as AdminPage;
};

/** What the admin page is given to work with. */
export interface AdminTools {
  door: Door;
  /** Tries a secret. */
  open: (secret: string) => void;
  /** Forgets the secret. */
  lock: () => void;
  pause: () => Promise<void>;
  resume: () => Promise<void>;
  /** Asks for something to happen. Null if no answer came back. */
  happen: (text: string) => Promise<HappeningAnswer | null>;
}

/**
 * Keeps the admin page: the secret for as long as the tab is open, and what
 * the server last said, asked again every few seconds.
 */
export const useAdmin = (): AdminTools => {
  const [secret, setSecret] = useState<string | null>(remembered);

  const [door, setDoor] = useState<Door>(() =>
    remembered() === null
      ? { status: "locked", why: "none" }
      : { status: "opening" }
  );

  useEffect(() => {
    if (secret === null) {
      return;
    }

    let stopped = false;

    const load = async (): Promise<void> => {
      const answer = await read(secret);

      if (stopped) {
        return;
      }

      if (!isLocked(answer)) {
        setDoor({ page: answer, status: "open" });
      } else if (answer === "failed") {
        // What was last heard stays on the page until the server is back.
        setDoor((current) =>
          current.status === "open"
            ? current
            : { status: "locked", why: "failed" }
        );
      } else {
        keep(null);
        setSecret(null);
        setDoor({ status: "locked", why: answer });
      }
    };

    load();

    const timer = setInterval(() => {
      load();
    }, REFRESH_MS);

    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [secret]);

  const open = useCallback((given: string): void => {
    keep(given);
    setDoor({ status: "opening" });
    setSecret(given);
  }, []);

  const lock = useCallback((): void => {
    keep(null);
    setSecret(null);
    setDoor({ status: "locked", why: "none" });
  }, []);

  const change = useCallback(
    async (path: string): Promise<void> => {
      const response =
        secret === null ? null : await ask({ path, post: true, secret });

      if (response?.ok) {
        // SAFETY: as in `read`. The server answers a change with the page.
        const page = (await response.json()) as AdminPage;
        setDoor({ page, status: "open" });
      }
    },
    [secret]
  );

  const pause = useCallback(() => change("/pause"), [change]);
  const resume = useCallback(() => change("/resume"), [change]);

  const happen = useCallback(
    async (text: string): Promise<HappeningAnswer | null> => {
      const response =
        secret === null
          ? null
          : await ask({ body: { text }, path: "/event", secret });

      const answered = response?.status === 200 || response?.status === 422;

      // SAFETY: the server answers with these two statuses only from
      // `placeEvent`, which gives a `HappeningAnswer` from the same file.
      return response && answered
        ? ((await response.json()) as HappeningAnswer)
        : null;
    },
    [secret]
  );

  return { door, happen, lock, open, pause, resume };
};
