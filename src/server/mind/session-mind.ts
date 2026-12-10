import type Anthropic from "@anthropic-ai/sdk";

import type { Action, ActionResult } from "../../world/actions.ts";
import { formatClock } from "../../world/clock.ts";
import type { WorldEvent, WorldEventKind } from "../../world/world.ts";
import { tellKotako } from "../../world/world.ts";
import type { Effort } from "./ask-once.ts";
import type { Abilities, Growth, Decision } from "./brief.ts";
import {
  NO_ABILITIES,
  NO_GROWTH,
  describeFound,
  describeLasting,
  describeObservation,
  describeWaiting,
  describeWonders,
  instructionsWith,
  parseAnswer,
} from "./brief.ts";
import type { Price, Usage } from "./cost.ts";
import { costOf, runningCost } from "./cost.ts";
import type { Act, Mind, Spend, Turn } from "./mind.ts";
import { TurnError } from "./mind.ts";
import type { Moderate } from "./moderation.ts";
import type { Observation } from "./observation.ts";
import type { Being, Fixed } from "./sessions.ts";
import {
  describeError,
  nameSettings,
  openSession,
  overridesFor,
  removeSession,
  removeStrays,
} from "./sessions.ts";
import type { TurnOutcome } from "./turn.ts";
import { CutShortError, followTurn } from "./turn.ts";

/**
 * Kotako's mind as a long session on Claude Managed Agents. Each heartbeat is
 * one turn of the session: a message saying how things are, and an answer
 * with the one thing Kotako does next and the thought behind it.
 *
 * A session remembers its own turns, so the model sees its recent life
 * without being told it again. A new session is started each morning, when
 * one has grown too big to be cheap, and after anything has gone wrong with
 * one.
 */

/** A choice the model has made, kept from before it is carried out. */
interface Decided {
  heartbeat: number;
  action: Action;
  /** Null for a turn taken in silence. */
  thought: string | null;
}

/**
 * What the mind has to remember between turns, and across a restart of the
 * server it runs on.
 */
/** Something that happened earlier in the day, as Kotako was told it. */
export interface Earlier {
  at: number;
  text: string;
  /**
   * What it is the newest telling of, for something only Kotako saw: a second
   * look round a place takes the place of the first. Null for a thing that
   * is kept for itself.
   */
  latestOf: string | null;
}

export interface SessionState {
  /** The session in use, if there is one. */
  sessionId: string | null;
  /** The day of Kotako's the session was started on. */
  day: number | null;
  /** A short name for the settings the session was started with. */
  settings: string | null;
  /**
   * Whether the session is not to be used again. It is set before every turn
   * and cleared when the turn ends well, so a turn that is cut short, however
   * that happens, leaves it set.
   */
  stale: boolean;
  /** How much input the session's last few turns read, newest last. */
  inputs: number[];
  /** Kotako's last few thoughts, to hand on to a new session. */
  thoughts: string[];
  /** What the day has held so far, to hand on to a new session. */
  today: Earlier[];
  /** How the last move went, to be told at the start of the next turn. */
  lastMove: string | null;
  decided: Decided | null;
}

const NEW_STATE: SessionState = {
  day: null,
  decided: null,
  inputs: [],
  lastMove: null,
  sessionId: null,
  settings: null,
  stale: false,
  thoughts: [],
  today: [],
};

/** Where the mind keeps its state. */
export interface MindMemory {
  load: () => Partial<SessionState> | null;
  save: (state: SessionState) => void;
}

export interface SessionMindOptions {
  client: Anthropic;
  /** The world's agent and environment, which every session is opened with. */
  fixed: Fixed;
  model: string;
  effort: Effort;
  price: Price;
  /**
   * A name for this world, put on every session it opens, so that it can
   * find its own sessions among any others the same key has made.
   */
  world: string;
  memory: MindMemory;
  /**
   * What Kotako has become and worked out so far, which goes into the
   * instructions. It is asked for every turn, and a change starts a new
   * session.
   */
  growth?: () => Growth;
  /**
   * What this Kotako can do that not every Kotako can, which goes into the
   * instructions and the answer it may give. It is asked for every turn
   * too, and a change starts a new session.
   */
  abilities?: () => Abilities;
  moderate: Moderate;
  /**
   * Start a new session once each of the last few turns has read more input
   * than this.
   */
  rotateAtTokens?: number;
  log?: (line: string) => void;
}

/** A turn reading more than this is costing more than it needs to. */
const ROTATE_AT_TOKENS = 20_000;

/**
 * How many turns' input to judge a session's size by. One turn can read more
 * than the session holds, when the model is asked twice over, so the
 * smallest of a few is the one that shows how big the session really is.
 */
const INPUTS_KEPT = 3;

/** How many thoughts a new session is told about. */
const CARRIED_THOUGHTS = 3;

/** The most one session may spend, in cents. One normally costs a few. */
const SESSION_LIMIT_CENTS = 500;

/** A session nobody has a use for is left this long before it is removed. */
const STRAY_AFTER_SECONDS = 120;

/** How much of an answer that could not be read to quote in the log. */
const QUOTED_CHARACTERS = 200;

/**
 * Why a turn's answer could not be used, with what there was of it. A turn
 * can end with no answer at all, and then there is nothing to quote, so it
 * says what the turn produced in its place: how many items of each type,
 * and the last thing the agent said while it worked, if it said anything.
 */
export const unreadable = (
  reason: string,
  outcome: Pick<TurnOutcome, "commentary" | "items" | "text">
): string => {
  if (outcome.text.trim() !== "") {
    return `${reason} It was: ${outcome.text.slice(0, QUOTED_CHARACTERS)}`;
  }

  const items = Object.entries(outcome.items)
    .map(([type, count]) => `${count} ${type}`)
    .join(", ");

  const produced = `The turn ended with no answer. It produced: ${items === "" ? "nothing" : items}.`;

  return outcome.commentary === null
    ? produced
    : `${produced} The last thing said while working was: ${outcome.commentary.slice(0, QUOTED_CHARACTERS)}`;
};

/** What a session of the mind is: no tools, and few words. */
export const beingFor = (
  model: string,
  effort: Effort,
  instructions: string
): Being => ({ effort, hands: false, instructions, model });

/** The ID an action goes by: one for each heartbeat, however often it is tried. */
export const callIdFor = (heartbeat: number): string => `beat-${heartbeat}`;

/** The news that is kept whole, each for itself, for the rest of the day. */
const KEPT_WHOLE: ReadonlySet<WorldEventKind> = new Set([
  "gift",
  "happened",
  "made",
  "posted",
  "read",
]);

/** The most of a day that is handed on to a new session. */
const EARLIER_KEPT = 30;

/**
 * What the day has held so far, with the news of one more turn. What Kotako
 * read, made, was given and had happen is kept, and so is the last of each
 * thing only Kotako saw: what a look round a place showed, what was come
 * across off the track, what the animals were up to.
 */
export const earlierWith = (
  earlier: readonly Earlier[],
  news: readonly WorldEvent[]
): Earlier[] => {
  let kept = [...earlier];

  for (const event of news) {
    const whole = KEPT_WHOLE.has(event.kind);

    // News that a failed turn did not take in is told again, and kept once.
    const already = kept.some(
      (one) => one.at === event.at && one.text === event.text
    );

    if (whole && !already) {
      kept.push({ at: event.at, latestOf: null, text: event.text });
    }

    if (!whole && event.aside !== undefined) {
      kept = kept.filter((one) => one.latestOf !== event.text);
      kept.push({
        at: event.at,
        latestOf: event.text,
        text: tellKotako(event),
      });
    }
  }

  return kept.slice(-EARLIER_KEPT);
};

/**
 * What the day held before a turn's own news. News that a failed turn did
 * not take in was kept from that turn, and comes again with the next. It is
 * left out here, so that it is told once, as news.
 */
const notNews = (
  earlier: readonly Earlier[],
  news: readonly WorldEvent[]
): Earlier[] =>
  earlier.filter(
    (one) =>
      !news.some((event) => event.at === one.at && event.text === one.text)
  );

const isFull = (inputs: readonly number[], limit: number): boolean =>
  inputs.length >= INPUTS_KEPT && Math.min(...inputs) > limit;

/** The message for a turn, with anything the session has not been told. */
const messageFor = (
  state: SessionState,
  observation: Observation,
  fresh: boolean,
  earlier: readonly Earlier[]
): string => {
  const lines: string[] = [];

  if (fresh && observation.known.length > 0) {
    lines.push(`What you remember best: ${observation.known.join(" ")}`);
  }

  const found = fresh ? describeFound(observation) : null;

  if (found !== null) {
    lines.push(found);
  }

  const lasting = fresh ? describeLasting(observation) : null;

  if (lasting !== null) {
    lines.push(lasting);
  }

  const wonders = fresh ? describeWonders(observation) : null;

  if (wonders !== null) {
    lines.push(wonders);
  }

  const waiting = fresh ? describeWaiting(observation) : null;

  if (waiting !== null) {
    lines.push(waiting);
  }

  if (fresh && earlier.length > 0) {
    lines.push(
      "Earlier today:",
      ...earlier.map((one) => `- ${formatClock(one.at)}: ${one.text}`)
    );
  }

  if (fresh && state.thoughts.length > 0) {
    lines.push(`Earlier, you were thinking: ${state.thoughts.join(" ")}`);
  }

  if (state.lastMove !== null) {
    lines.push(state.lastMove);
  }

  lines.push(describeObservation(observation));

  return lines.join("\n");
};

/** What to remember once a move has been made. */
const afterMove = (
  state: SessionState,
  thought: string | null,
  result: ActionResult
): Partial<SessionState> => ({
  // The model hears how its move went at the start of its next turn.
  lastMove: result.ok
    ? `Your last move worked: ${result.summary}`
    : `Your last move did not work: ${result.reason}`,
  thoughts:
    thought === null || state.thoughts.at(-1) === thought
      ? state.thoughts
      : [...state.thoughts, thought].slice(-CARRIED_THOUGHTS),
});

/** Waits for some work to be over, whether or not it went well. */
const quietly = async (work: Promise<unknown>): Promise<void> => {
  try {
    await work;
  } catch {
    // Whoever asked for the work hears how it went.
  }
};

/**
 * What the model chose, read from how its turn came out. A turn that failed
 * or whose answer cannot be read has chosen nothing, and still has its cost.
 */
const decisionIn = (outcome: TurnOutcome, spend: Spend | null): Decision => {
  if (outcome.status !== "completed") {
    throw new TurnError(outcome.error ?? "The turn failed.", spend);
  }

  const answer = parseAnswer(outcome.text);

  if (!answer.ok) {
    throw new TurnError(unreadable(answer.reason, outcome), spend);
  }

  return answer.value;
};

export const createSessionMind = (options: SessionMindOptions): Mind => {
  const { client, fixed, memory, model } = options;
  const { sessions: api } = client.beta;
  const rotateAt = options.rotateAtTokens ?? ROTATE_AT_TOKENS;
  const metadata = { purpose: "kotako-mind", world: options.world };

  const log =
    options.log ??
    ((line: string): void => {
      console.warn(line);
    });

  /** What a turn cost: its tokens, and the time the session was at work. */
  const spendOf = (usage: Usage, runningMs: number): Spend | null =>
    usage.input === 0 && usage.output === 0 && runningMs === 0
      ? null
      : {
          dollars: costOf(usage, options.price) + runningCost(runningMs),
          model,
          usage,
        };

  /**
   * Clears away the session that is being left, and at the start of each
   * day anything else left lying about. One just opened is left, as it may
   * be the one this mind is about to use.
   */
  const tidy = async (old: string | null, newDay: boolean): Promise<void> => {
    if (old !== null) {
      await removeSession(client, old, log);
    }

    if (newDay) {
      await removeStrays({ client, fixed }, metadata, STRAY_AFTER_SECONDS, log);
    }
  };

  /** Sends one message to a session and follows the turn it starts. */
  const runTurn = async (
    sessionId: string,
    text: string,
    signal: AbortSignal | undefined
  ): Promise<TurnOutcome> => {
    // The stream has to be open before the message goes, or the start of the
    // turn could be missed: it shows only what happens once it is open.
    const events = await api.events.stream(sessionId, {}, { signal });

    await api.events.send(
      sessionId,
      {
        events: [{ content: [{ text, type: "text" }], type: "user.message" }],
      },
      { signal }
    );

    return await followTurn({ events });
  };

  /** Runs the turn in the session there is, or in a new one. */
  const converse = async (
    being: Being,
    kept: string | null,
    text: string,
    signal: AbortSignal | undefined,
    onOpened: (sessionId: string) => void
  ): Promise<TurnOutcome> => {
    let sessionId = kept;

    if (sessionId === null) {
      const opened = await openSession({
        being,
        client,
        fixed,
        limitCents: SESSION_LIMIT_CENTS,
        metadata,
        signal,
      });

      sessionId = opened.id;
      onOpened(sessionId);
    }

    return await runTurn(sessionId, text, signal);
  };

  const takeTurn = async (
    observation: Observation,
    act: Act,
    signal?: AbortSignal
  ): Promise<Turn> => {
    const { heartbeat } = observation;
    let state: SessionState = { ...NEW_STATE, ...memory.load() };

    const keep = (changes: Partial<SessionState>): void => {
      state = { ...state, ...changes };
      memory.save(state);
    };

    // The choice for this heartbeat was made before a restart. It is carried
    // out as it was made: the world's record of actions makes sure that
    // happens only once.
    const { decided } = state;

    if (decided !== null && decided.heartbeat === heartbeat) {
      const result = await act({
        action: decided.action,
        id: callIdFor(heartbeat),
      });

      keep(afterMove(state, decided.thought, result));

      return { thought: decided.thought };
    }

    // What Kotako can do is asked each turn, since it can change in a day:
    // a Kotako signed in to X is offered what is done there, and a session
    // begun before that is replaced, as one is whenever its settings change.
    const abilities = options.abilities?.() ?? NO_ABILITIES;

    const being = beingFor(
      model,
      options.effort,
      instructionsWith(options.growth?.() ?? NO_GROWTH, abilities)
    );

    const settings = nameSettings(overridesFor(being));
    const newDay = state.day !== observation.day;

    const fresh =
      state.sessionId === null ||
      state.stale ||
      newDay ||
      state.settings !== settings ||
      isFull(state.inputs, rotateAt);

    const old = fresh ? state.sessionId : null;
    // A new day begins with nothing earlier in it.
    const earlier = newDay ? [] : state.today;

    const text = messageFor(
      state,
      observation,
      fresh,
      notNews(earlier, observation.news)
    );

    const today = earlierWith(earlier, observation.news);

    // The old session is cleared away while this turn runs, so that it does
    // not hold it up.
    const tidying = fresh ? tidy(old, newDay) : Promise.resolve();

    keep(
      fresh
        ? {
            day: observation.day,
            inputs: [],
            sessionId: null,
            settings,
            stale: true,
            today,
          }
        : { stale: true, today }
    );

    let outcome: TurnOutcome | null = null;

    try {
      outcome = await converse(being, state.sessionId, text, signal, (id) => {
        keep({ sessionId: id });
      });
    } catch (error) {
      await tidying;

      // A turn that was cut short is still paid for, as far as it got.
      throw error instanceof CutShortError
        ? new TurnError(error.message, spendOf(error.usage, 0))
        : new TurnError(describeError(error));
    }

    await tidying;
    const spend = spendOf(outcome.usage, outcome.runningMs);
    const { action, thought } = decisionIn(outcome, spend);

    // Kept before it is carried out, so that a restart at this point repeats
    // this choice and does not ask for another.
    // The model has now heard how its last move went.
    keep({
      decided: { action, heartbeat, thought },
      inputs: [...state.inputs, outcome.usage.input].slice(-INPUTS_KEPT),
      lastMove: null,
      stale: false,
    });
    const result = await act({ action, id: callIdFor(heartbeat) });
    keep(afterMove(state, thought, result));

    return { spend, thought };
  };

  // A turn that ran out of time may still be tidying up when the next one is
  // asked for. They share what is remembered, so the next waits its turn.
  let previous: Promise<void> = Promise.resolve();

  const inOrder = (
    observation: Observation,
    act: Act,
    signal?: AbortSignal
  ): Promise<Turn> => {
    const before = previous;

    const turn = (async (): Promise<Turn> => {
      await before;

      return await takeTurn(observation, act, signal);
    })();

    previous = quietly(turn);

    return turn;
  };

  return { moderate: options.moderate, takeTurn: inOrder };
};
