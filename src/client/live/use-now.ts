import { useEffect, useState } from "react";

/**
 * The world time, refreshed a few times a second. The panels read it, so the
 * clock, the needs and the feelings keep moving between updates from the
 * server.
 */
export const useNow = (getNow: () => number, everyMs: number): number => {
  const [now, setNow] = useState(getNow);

  useEffect(() => {
    const timer = setInterval(() => {
      setNow(getNow());
    }, everyMs);

    return () => {
      clearInterval(timer);
    };
  }, [getNow, everyMs]);

  return now;
};
