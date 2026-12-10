import type { BetaManagedAgentsStreamSessionEvents } from "@anthropic-ai/sdk/resources/beta/sessions/events";

import type { Usage } from "./cost.ts";
import { NO_USAGE, addUsage, toUsage } from "./cost.ts";
import { describeError } from "./sessions.ts";

/**
 * Follows one turn of a session on Claude Managed Agents from its event
 * stream to the end: what the agent said, what the turn used, how long the
 * session was at work and how it came to stop.
 *
 * A session of Kotako's mind has no tools, so a turn is one message in and
 * one answer out. Anything else the stream shows is counted, and says in the
 * log what a turn that came to nothing was doing.
 */

export type SessionEvent = BetaManagedAgentsStreamSessionEvents;

export type TurnStatus = "completed" | "failed";

export interface TurnOutcome {
  status: TurnStatus;
  /** Why it failed, if it did. */
  error: string | null;
  /** The answer: the last thing the agent said. */
  text: string;
  /**
   * What the agent said before its answer, if it said anything. It is kept
   * so that a turn that ends with no answer can say what there was in its
   * place.
   */
  commentary: string | null;
  /** What every request to the model in the turn used, added up. */
  usage: Usage;
  /**
   * How long the session was at work, in milliseconds. That time is paid
   * for by the hour, beside the tokens.
   */
  runningMs: number;
  /** How many events of each type the agent and its tools produced. */
  items: Record<string, number>;
}

export interface FollowOptions {
  events: AsyncIterable<SessionEvent>;
  /**
   * Whether the turn was begun before these events were: they are read back
   * from a session that was set to work as it was opened, and not listened
   * to as they happen.
   */
  underWay?: boolean;
  /**
   * Told the turn has begun: the session has taken the message and is at
   * work on it. From here on the turn is being paid for.
   */
  onBegun?: () => void;
}

interface Progress {
  begun: boolean;
  /** When the session said it began and stopped work, as it tells the time. */
  from: number | null;
  error: string | null;
  said: string[];
  usage: Usage;
  items: Record<string, number>;
}

type Idle = Extract<SessionEvent, { type: "session.status_idle" }>;

/** Why a session that stopped without ending its turn did so. */
const WHY_STOPPED: Readonly<
  Record<Exclude<Idle["stop_reason"]["type"], "end_turn">, string>
> = {
  budget_reached: "The session reached its spending limit.",
  refusal: "The model would not answer.",
  requires_action: "The session is waiting on a tool it was never given.",
  retries_exhausted: "The session gave up after trying again.",
};

const finish = (
  progress: Progress,
  status: TurnStatus,
  until: string | null,
  error: string | null
): TurnOutcome => {
  const to = until === null ? Number.NaN : Date.parse(until);
  const ran = progress.from === null ? Number.NaN : to - progress.from;

  return {
    commentary: progress.said.at(-2) ?? null,
    error,
    items: progress.items,
    runningMs: Number.isFinite(ran) ? Math.max(0, ran) : 0,
    status,
    text: progress.said.at(-1) ?? "",
    usage: progress.usage,
  };
};

/** Whether an event is something the agent or one of its tools did. */
const isWork = (type: string): boolean =>
  type.startsWith("agent.") || type.startsWith("span.");

const begin = (progress: Progress, options: FollowOptions): void => {
  if (!progress.begun) {
    progress.begun = true;
    options.onBegun?.();
  }
};

/**
 * Takes in one event. Returns the outcome if the turn is over, and null if
 * there is more to come.
 */
const step = (
  progress: Progress,
  options: FollowOptions,
  event: SessionEvent
): TurnOutcome | null => {
  // The session says when it sets to work, and the turn has begun then. It
  // has begun as well if the agent is seen at work without that having been
  // said, so that a turn is never waited on for want of one event.
  if (isWork(event.type)) {
    progress.items[event.type] = (progress.items[event.type] ?? 0) + 1;
    begin(progress, options);
  }

  switch (event.type) {
    case "session.status_running": {
      progress.from ??= Date.parse(event.processed_at);
      begin(progress, options);

      return null;
    }

    case "agent.message": {
      progress.said.push(
        event.content
          .map((block) => (block.type === "text" ? block.text : ""))
          .join("")
      );

      return null;
    }

    case "span.model_request_end": {
      progress.usage = addUsage(progress.usage, toUsage(event.model_usage));

      return null;
    }

    case "session.error": {
      // The session may yet try again, so this is only why it stopped if it
      // does stop.
      progress.error = `${event.error.type}: ${event.error.message}`;

      return null;
    }

    case "session.status_idle": {
      // A session that has not begun on this message is idle from before.
      if (!progress.begun) {
        return null;
      }

      const why = event.stop_reason.type;

      return why === "end_turn"
        ? finish(progress, "completed", event.processed_at, null)
        : finish(
            progress,
            "failed",
            event.processed_at,
            progress.error ?? WHY_STOPPED[why]
          );
    }

    case "session.status_terminated": {
      return finish(
        progress,
        "failed",
        event.processed_at,
        progress.error ?? "The session ended."
      );
    }

    default: {
      return null;
    }
  }
};

/**
 * A turn that was not followed to its end: the stream stopped first, or
 * reading it went wrong, as it does when a turn runs out of time. It carries
 * what the turn had used by then, which is still to be paid for.
 */
export class CutShortError extends Error {
  readonly usage: Usage;

  constructor(message: string, usage: Usage) {
    super(message);
    this.name = "CutShortError";
    this.usage = usage;
  }
}

export const followTurn = async (
  options: FollowOptions
): Promise<TurnOutcome> => {
  const progress: Progress = {
    begun: options.underWay ?? false,
    error: null,
    from: null,
    items: {},
    said: [],
    usage: NO_USAGE,
  };

  try {
    for await (const event of options.events) {
      const outcome = step(progress, options, event);

      if (outcome !== null) {
        return outcome;
      }
    }
  } catch (error) {
    throw new CutShortError(describeError(error), progress.usage);
  }

  throw new CutShortError(
    "The events ended before the turn did.",
    progress.usage
  );
};
