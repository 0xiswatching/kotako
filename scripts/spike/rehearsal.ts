import type Anthropic from "@anthropic-ai/sdk";

import type { Effort } from "../../src/server/mind/ask-once.ts";
import type { Price, Usage } from "../../src/server/mind/cost.ts";
import { NO_USAGE } from "../../src/server/mind/cost.ts";
import type { Turn } from "../../src/server/mind/mind.ts";
import { TurnError } from "../../src/server/mind/mind.ts";
import {
  createModerator,
  isFitToShow,
} from "../../src/server/mind/moderation.ts";
import { observe } from "../../src/server/mind/observation.ts";
import type { SessionState } from "../../src/server/mind/session-mind.ts";
import { createSessionMind } from "../../src/server/mind/session-mind.ts";
import type { Fixtures } from "../../src/server/mind/sessions.ts";
import {
  createFixtures,
  removeSession,
} from "../../src/server/mind/sessions.ts";
import type { Action } from "../../src/world/actions.ts";
import { DAY_MS, HOUR, MINUTE } from "../../src/world/clock.ts";
import { createWorld } from "../../src/world/world.ts";
import type { Budget } from "./budget.ts";

/**
 * A rehearsal of Kotako's mind against the real Claude API: the mind as the
 * world runs it, given a few turns one after another, with each thing it
 * thinks checked as the world checks it. It is what the paid test runs.
 *
 * The world it is shown stands still, but for the clock: the rehearsal is of
 * the mind and the API, and not of the reef.
 */

/** How one turn of the rehearsal went. */
export interface Rehearsed {
  heartbeat: number;
  /** How long the turn took, in milliseconds. */
  ms: number;
  ok: boolean;
  /** Why it failed, if it did. */
  error: string | null;
  /** What the mind chose to do, if it chose. */
  action: Action["type"] | null;
  thought: string | null;
  /** Whether its thought passed the check. Null if it had none. */
  fit: boolean | null;
  dollars: number;
  usage: Usage;
}

export interface Rehearsal {
  model: string;
  turns: Rehearsed[];
  /** What the checks on its thoughts came to. */
  checks: { count: number; dollars: number };
  /** The session that was left in place, if it was asked to be. */
  kept: string | null;
}

export interface RehearseOptions {
  client: Anthropic;
  model: string;
  effort: Effort;
  price: Price;
  /** How many turns to take, at the most. */
  turns: number;
  /** What the run may spend. It stops when that is gone. */
  budget: Budget;
  /** How long a turn is given, in milliseconds. */
  timeoutMs: number;
  /** Whether to leave the session where it can be looked at afterwards. */
  keep: boolean;
  log: (line: string) => void;
  /** The time, in milliseconds. Tests give their own. */
  now?: () => number;
}

/** The world every rehearsal is of: the same reef, at six in the morning. */
const SEED = 1;
const START = 200 * DAY_MS + 6 * HOUR;

/** How far apart the turns are, as the world would have them. */
const BETWEEN_TURNS = 5 * MINUTE;

/**
 * The name the rehearsal's agent and environment go by. They are made the
 * first time and found again after, and are left in place: they cost nothing
 * to keep, and the next run uses them.
 */
export const REHEARSAL_WORLD = "rehearsal";

/**
 * A turn's failure, as the mind reports one. Anything else that is thrown is
 * a fault in this code and not a turn that failed, so it is thrown on.
 */
export const asFailure = (cause: unknown): TurnError => {
  if (cause instanceof TurnError) {
    return cause;
  }

  throw cause;
};

/** What the mind remembers between turns, where it can be read afterwards. */
interface Remembered {
  state: SessionState | null;
}

export const rehearse = async (
  options: RehearseOptions
): Promise<Rehearsal> => {
  const { budget, client, log, model } = options;
  const now = options.now ?? (() => performance.now());
  const world = createWorld(SEED, START);
  const checks = { count: 0, dollars: 0 };
  let fixtures: Fixtures | null = null;
  // Kept in a box, so that what a turn last wrote can be read afterwards.
  const remembered: Remembered = { state: null };

  const moderate = createModerator({
    client,
    onSpend: (dollars) => {
      checks.count += 1;
      checks.dollars += dollars;
      budget.spend(dollars);
    },
  });

  const mind = createSessionMind({
    client,
    effort: options.effort,
    fixed: createFixtures({
      client,
      memory: {
        load: () => fixtures,
        save: (next) => {
          fixtures = next;
        },
      },
      model,
      world: REHEARSAL_WORLD,
    }),
    log,
    memory: {
      load: () => remembered.state,
      save: (next) => {
        remembered.state = next;
      },
    },
    model,
    moderate,
    price: options.price,
    world: REHEARSAL_WORLD,
  });

  /** One turn, with whatever it chose and however it ended. */
  const take = async (heartbeat: number): Promise<Rehearsed> => {
    const began = now();
    let action: Action["type"] | null = null;
    let turn: Turn | null = null;
    let failure: TurnError | null = null;

    try {
      turn = await mind.takeTurn(
        observe(world, START + heartbeat * BETWEEN_TURNS, heartbeat, []),
        (call) => {
          action = call.action.type;

          return { ok: true, summary: "Done." };
        },
        AbortSignal.timeout(options.timeoutMs)
      );
    } catch (error) {
      failure = asFailure(error);
    }

    const spend = turn?.spend ?? failure?.spend ?? null;
    const thought = turn?.thought ?? null;
    budget.spend(spend?.dollars ?? 0);

    return {
      action,
      dollars: spend?.dollars ?? 0,
      error: failure?.message ?? null,
      fit: thought === null ? null : await isFitToShow(moderate, thought),
      heartbeat,
      ms: now() - began,
      ok: failure === null,
      thought,
      usage: spend?.usage ?? NO_USAGE,
    };
  };

  const turns: Rehearsed[] = [];

  for (let heartbeat = 1; heartbeat <= options.turns; heartbeat += 1) {
    if (budget.isSpent()) {
      log(`Stopped after ${turns.length} turns: the budget is spent.`);
      break;
    }

    // oxlint-disable-next-line no-await-in-loop -- the turns of a session come one after another.
    const taken = await take(heartbeat);
    turns.push(taken);

    log(
      taken.ok
        ? `Turn ${heartbeat}: ${taken.action ?? "nothing"} in ${Math.round(taken.ms)} ms. ${taken.thought ?? "(no thought)"}`
        : `Turn ${heartbeat} failed: ${taken.error ?? "no reason given"}`
    );
  }

  const sessionId = remembered.state?.sessionId ?? null;

  if (sessionId !== null && !options.keep) {
    await removeSession(client, sessionId, log);
  }

  return {
    checks,
    kept: options.keep ? sessionId : null,
    model,
    turns,
  };
};
