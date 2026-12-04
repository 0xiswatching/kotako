import { Agent } from "agents";
import type { Connection } from "agents";
import OpenAI from "openai";

import { dayNumber } from "../world/creature.ts";
import { energyOf, moodOf } from "../world/feelings.ts";
import type { ClockMessage, ViewerState } from "../world/viewer.ts";
import { CLOCK_MESSAGE, VIEWER_EVENTS } from "../world/viewer.ts";
import { createWorld } from "../world/world.ts";
import { readBudget, restUntil, spendingDayStart } from "./budget.ts";
import type { ClockAnchor } from "./clock-anchor.ts";
import { anchorFor, readClock } from "./clock-anchor.ts";
import {
  appendEvents,
  findAction,
  loadClock,
  loadLoop,
  loadMemory,
  loadMind,
  loadWorld,
  logThought,
  logTurn,
  migrate,
  recentEvents,
  recordAction,
  saveClock,
  saveLoop,
  saveMemory,
  saveMind,
  saveWorld,
  settleTurn,
  spentSince,
} from "./db/store.ts";
import type { Step } from "./heartbeat.ts";
import { beat, createLoop } from "./heartbeat.ts";
import { remember } from "./memory/cue.ts";
import { PRICES } from "./mind/cost.ts";
import type { Mind } from "./mind/mind.ts";
import { createModerator } from "./mind/moderation.ts";
import { createSessionMind } from "./mind/session-mind.ts";
import { createWanderer } from "./mind/wanderer.ts";

/** How often the loop checks whether a heartbeat is due, in seconds. */
const TICK_SECONDS = 2;
/** With the clock sped up for development, check as often as allowed. */
const FAST_TICK_SECONDS = 1;

/** A turn that runs longer than this is given up on. */
const TURN_LIMIT_MS = 25_000;
/** No single request to the model's API may take longer than this. */
const REQUEST_LIMIT_MS = 20_000;
/** How hard the model thinks: the least that was found to behave. */
const MIND_EFFORT = "low";

const UINT32_RANGE = 4_294_967_296;

/**
 * The whole of Pikku: the world, the loop that keeps it moving, and the state
 * viewers watch. There is one instance, and everything it knows is in its
 * own SQLite database, so it picks up where it left off after a restart.
 */
export class CreatureAgent extends Agent<Env, ViewerState | null> {
  initialState: ViewerState | null = null;

  /** Created on first use, because it needs the world's seed. */
  #mind: Mind | null = null;

  /** Read from storage on first use, then kept for as long as we're awake. */
  #anchor: ClockAnchor | null = null;

  /** The heartbeat that is running now, if one is. There is only ever one. */
  #beating: Promise<void> | null = null;

  get #sql(): SqlStorage {
    return this.ctx.storage.sql;
  }

  /** How many world milliseconds pass for each real one. */
  get #clockScale(): number {
    const scale = Number(this.env.CLOCK_SCALE);
    return Number.isFinite(scale) && scale > 0 ? scale : 1;
  }

  /** The clock's anchor, read from storage the first time it is needed. */
  #clock(real: number): ClockAnchor {
    if (this.#anchor === null) {
      const stored = loadClock(this.#sql);
      this.#anchor = anchorFor(stored, this.#clockScale, real);
      if (this.#anchor !== stored) {
        saveClock(this.#sql, this.#anchor);
      }
    }
    return this.#anchor;
  }

  /** The world time right now. */
  #now(): number {
    const real = Date.now();
    return readClock(this.#clock(real), real);
  }

  /**
   * The world time until which Pikku must stay in bed because the mind has
   * spent its money for the day, or null if it has not.
   */
  #restUntil(real: number): number | null {
    const budget = readBudget(this.env.DAILY_BUDGET_DOLLARS);
    const spent = spentSince(this.#sql, spendingDayStart(real));
    return restUntil(budget, spent, real, this.#clock(real));
  }

  async onStart(): Promise<void> {
    migrate(this.#sql);

    if (loadWorld(this.#sql) === null) {
      const at = this.#now();
      const seed = Math.floor(Math.random() * UINT32_RANGE);
      this.ctx.storage.transactionSync(() => {
        saveWorld(this.#sql, createWorld(seed, at));
        saveLoop(this.#sql, createLoop(at));
      });
      this.#publish();
    }

    // A recurring tick drives the loop, so it can't quietly stop the way a
    // chain of one-off schedules would if one of them failed.
    const seconds = this.#clockScale > 1 ? FAST_TICK_SECONDS : TICK_SECONDS;
    const schedules = await this.listSchedules({ type: "interval" });
    const stale = schedules.filter(
      (schedule) =>
        schedule.callback === "tick" &&
        schedule.type === "interval" &&
        schedule.intervalSeconds !== seconds
    );
    await Promise.all(
      stale.map((schedule) => this.cancelSchedule(schedule.id))
    );
    await this.scheduleEvery(seconds, "tick");
  }

  /** Viewers watch. Nothing a viewer sends can change anything. */
  // oxlint-disable-next-line class-methods-use-this -- overrides an Agent hook.
  shouldConnectionBeReadonly(): boolean {
    return true;
  }

  onConnect(connection: Connection): void {
    const message: ClockMessage = { now: this.#now(), type: CLOCK_MESSAGE };
    connection.send(JSON.stringify(message));
  }

  /** Starts a heartbeat if one is due. Called by the recurring schedule. */
  tick(): void {
    this.startBeat(this.#now());
  }

  /**
   * Starts a heartbeat as of the given moment, if one is due and none is
   * running, and returns without waiting for it. A turn on a model takes
   * seconds, and scheduled jobs run one at a time, so a heartbeat run inside
   * the schedule would hold every other job up.
   */
  startBeat(at: number): boolean {
    if (this.#beating !== null || !this.#isDue(at)) {
      return false;
    }
    // A fiber keeps this object awake until the heartbeat is done.
    this.#beating = this.#settle(
      this.runFiber("heartbeat", () => this.beatAt(at))
    );
    return true;
  }

  /** Waits for the heartbeat that is running, if one is. */
  async whenIdle(): Promise<void> {
    await this.#beating;
  }

  /**
   * A heartbeat cut short by a restart needs nothing done here. Each step of
   * it was saved as it happened, and the next tick picks the turn up.
   */
  // oxlint-disable-next-line class-methods-use-this -- overrides an Agent hook.
  override async onFiberRecovered(): Promise<void> {
    await Promise.resolve();
  }

  /**
   * The mind Pikku runs on: a session on a model if there is a key and a
   * known model to use it with, and the scripted stand-in if not.
   */
  #createMind(seed: number): Mind {
    // Declared as always there, but in development it may not have been set.
    const key: string | undefined = this.env.OPENAI_API_KEY;
    const model: string = this.env.MIND_MODEL;
    const price = PRICES[model];
    if (!key || !price) {
      const why = key
        ? `no price is known for the model "${model}"`
        : "no OPENAI_API_KEY is set";
      console.warn(`Pikku is running on the stand-in mind: ${why}.`);
      return createWanderer(seed);
    }

    const client = new OpenAI({
      apiKey: key,
      maxRetries: 0,
      timeout: REQUEST_LIMIT_MS,
    });
    return createSessionMind({
      client,
      effort: MIND_EFFORT,
      // What Pikku has become and worked out goes into the instructions.
      growth: () => {
        const { skills, traits } = loadMemory(this.#sql);
        return {
          skills: skills.map((note) => note.text),
          traits: traits.map((note) => note.text),
        };
      },
      memory: {
        load: () => loadMind(this.#sql),
        save: (state) => {
          saveMind(this.#sql, state);
        },
      },
      model,
      moderate: createModerator(client),
      price,
      // Tells this world's sessions from any other world's on the same key.
      world: String(seed),
    });
  }

  /** Swaps the mind for another one. Only tests do this. */
  useMind(mind: Mind): void {
    this.#mind = mind;
  }

  /** Waits for a heartbeat, then makes room for the next one. */
  async #settle(heartbeat: Promise<void>): Promise<void> {
    try {
      await heartbeat;
    } catch (error) {
      // The loop carries on at the next tick. This is here to be noticed.
      console.error("A heartbeat failed.", error);
    } finally {
      this.#beating = null;
    }
  }

  #isDue(at: number): boolean {
    const loop = loadLoop(this.#sql);
    return loop !== null && at >= loop.nextBeatAt;
  }

  /** Runs a heartbeat as of the given moment, if one is due by then. */
  async beatAt(at: number): Promise<void> {
    const world = loadWorld(this.#sql);
    const loop = loadLoop(this.#sql);
    if (world === null || loop === null || at < loop.nextBeatAt) {
      return;
    }

    this.#mind ??= this.#createMind(world.seed);
    const realAt = Date.now();

    // Each step of the heartbeat is saved whole, then shown to viewers, so
    // that a restart part-way through a turn loses nothing and repeats
    // nothing.
    const save = (step: Step): void => {
      this.ctx.storage.transactionSync(() => {
        saveWorld(this.#sql, step.world);
        saveLoop(this.#sql, step.loop);
        appendEvents(this.#sql, step.events);
        if (step.done !== null) {
          recordAction(this.#sql, step.done);
        }
        if (step.turn !== null) {
          logTurn(this.#sql, step.turn, { ms: Date.now() - realAt, realAt });
          this.#keepThought(step);
        }
        for (const settled of step.settled) {
          settleTurn(this.#sql, settled);
        }
      });
      // The turn log is only kept here, so a failure is put where the
      // platform's own logs will have it too.
      if (step.turn !== null && !step.turn.ok) {
        console.warn(
          `Turn ${step.turn.heartbeat} failed: ${step.turn.error ?? "no reason given"}`
        );
      }
      this.#publish();
    };

    await beat(world, loop, this.#mind, at, {
      progress: {
        resultOf: (callId) => findAction(this.#sql, callId),
        save,
      },
      // Whatever comes to mind is held a little more firmly for it.
      remember: (observation) => {
        const memory = loadMemory(this.#sql);
        const found = remember(memory, observation);
        if (found.state !== memory) {
          saveMemory(this.#sql, found.state);
        }
        return found.remembered;
      },
      restUntil: this.#restUntil(realAt),
      signal: AbortSignal.timeout(TURN_LIMIT_MS),
    });
  }

  /** Writes the thought a turn ended with, if it had one, into the diary. */
  #keepThought(step: Step): void {
    const { turn } = step;
    if (turn === null || turn.thought === null) {
      return;
    }
    const { creature } = step.world;
    logThought(this.#sql, {
      accepted: turn.accepted === null ? null : Number(turn.accepted),
      action: turn.action,
      at: turn.at,
      day: dayNumber(creature, turn.at),
      energy: energyOf(creature),
      heartbeat: turn.heartbeat,
      mood: moodOf(creature),
      place: creature.activity.placeId,
      text: turn.thought,
    });
  }

  /** Sends viewers the current state of the world. */
  #publish(): void {
    const world = loadWorld(this.#sql);
    const loop = loadLoop(this.#sql);
    if (world === null || loop === null) {
      return;
    }
    this.setState({
      clockScale: this.#clockScale,
      creature: world.creature,
      events: recentEvents(this.#sql, VIEWER_EVENTS),
      said: world.said,
      seed: world.seed,
      thought: loop.thought,
    });
  }
}
