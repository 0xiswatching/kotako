import { useAgent } from "agents/react";
import { useCallback, useEffect, useRef, useState } from "react";

import { ASK_MESSAGE } from "../../world/fish.ts";
import type { FishAsk, VisitorFish } from "../../world/fish.ts";
import { CLOCK_MESSAGE, CREATURE_NAME } from "../../world/viewer.ts";
import type { ClockMessage, ViewerState } from "../../world/viewer.ts";
import type { ClockSync } from "./clock-sync.ts";
import { worldNow } from "./clock-sync.ts";
import { readHeard } from "./fish-messages.ts";
import type { Heard, You } from "./fish-messages.ts";

const NOBODY: You = { glass: null, id: null, why: null };

export interface Live {
  /**
   * The latest the server has told us, or null until it has sent both the
   * world and its clock. Nothing is worked out from this device's own idea
   * of the time.
   */
  state: ViewerState | null;
  connected: boolean;
  /** The world time right now. Safe to call as often as every frame. */
  getNow: () => number;
  /** The fish visitors swim as, this viewer's among them. */
  fish: readonly VisitorFish[];
  you: You;
  /** Asks something of this viewer's fish. */
  ask: (ask: FishAsk) => void;
}

const isClockMessage = (value: unknown): value is ClockMessage =>
  typeof value === "object" &&
  value !== null &&
  "type" in value &&
  value.type === CLOCK_MESSAGE &&
  "now" in value &&
  typeof value.now === "number";

const isText = (data: unknown): data is string => typeof data === "string";

const readClock = (data: string): ClockMessage | null => {
  try {
    const parsed: unknown = JSON.parse(data);

    return isClockMessage(parsed) ? parsed : null;
  } catch {
    return null;
  }
};

/** What hearing of the fish has to reach. */
interface Ear {
  mine: { current: string | null };
  wanted: { current: boolean };
  setFish: (fish: readonly VisitorFish[]) => void;
  setYou: (you: You) => void;
  /** Asks for this viewer's fish again. */
  rejoin: () => void;
}

/**
 * Takes in what the server said of the fish: all of them, or which is this
 * viewer's. A viewer that was a fish and has lost touch with the reef is put
 * back when the fish are next sent, which is once the server has a seat for
 * it again.
 */
const hearFish = (heard: Heard, ear: Ear): void => {
  if (heard?.type === "fish") {
    ear.setFish(heard.fish);

    if (
      ear.wanted.current &&
      !heard.fish.some((one) => one.id === ear.mine.current)
    ) {
      ear.rejoin();
    }
  }

  if (heard?.type === "you") {
    ear.mine.current = heard.you.id;
    // A fish that could not be had is not asked for again by itself.
    ear.wanted.current &&= heard.you.id !== null || heard.you.why === null;
    ear.setYou(heard.you);
  }
};

/**
 * Watches Kotako's world. The server sends its state and its clock, and
 * nothing sent from here can change either. The one thing sent from here is
 * what a visitor asks of the fish they swim as.
 */
export const useKotako = (): Live => {
  const [connected, setConnected] = useState(false);
  const [synced, setSynced] = useState(false);
  const sync = useRef<ClockSync | null>(null);
  const clockScale = useRef(1);
  const [fish, setFish] = useState<readonly VisitorFish[]>([]);
  const [you, setYou] = useState<You>(NOBODY);
  // Whether this visitor wants to be a fish, which outlasts the connection:
  // a page that loses touch with the reef is a fish again when it is back.
  const wanted = useRef(false);
  const mine = useRef<string | null>(null);
  const socket = useRef<{ send: (text: string) => void } | null>(null);

  const agent = useAgent<ViewerState | null>({
    agent: "CreatureAgent",
    name: CREATURE_NAME,
    onClose: () => {
      setConnected(false);
      mine.current = null;
      setYou(NOBODY);
      setFish([]);
    },
    onMessage: (message) => {
      const clock = isText(message.data) ? readClock(message.data) : null;

      if (clock) {
        sync.current = { heardAt: Date.now(), serverNow: clock.now };
        setSynced(true);

        return;
      }

      hearFish(isText(message.data) ? readHeard(message.data) : null, {
        mine,
        rejoin: () => {
          socket.current?.send(
            JSON.stringify({ do: "join", type: ASK_MESSAGE })
          );
        },
        setFish,
        setYou,
        wanted,
      });
    },
    onOpen: () => {
      setConnected(true);
    },
    onStateUpdate: (state) => {
      if (state) {
        clockScale.current = state.clockScale;
      }
    },
  });

  useEffect(() => {
    socket.current = agent;
  }, [agent]);

  const getNow = useCallback(
    () => worldNow(sync.current, clockScale.current, Date.now()),
    []
  );

  const ask = useCallback(
    (asked: FishAsk) => {
      if (asked.do === "join") {
        wanted.current = true;
      }

      if (asked.do === "leave") {
        wanted.current = false;
      }

      agent.send(JSON.stringify({ ...asked, type: ASK_MESSAGE }));
    },
    [agent]
  );

  return {
    ask,
    connected,
    fish,
    getNow,
    state: synced ? (agent.state ?? null) : null,
    you,
  };
};
