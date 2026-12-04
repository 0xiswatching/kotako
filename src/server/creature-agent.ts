import { Agent } from "agents";
import type { Connection } from "agents";
import OpenAI from "openai";

import { DAY_MS, dayIndex, dayStartAt, isSleepTime } from "../world/clock.ts";
import { dayNumber } from "../world/creature.ts";
import { energyOf, moodOf } from "../world/feelings.ts";
import type { BrainPage, DiaryPage, MemoriesPage } from "../world/pages.ts";
import type { ClockMessage, ViewerState } from "../world/viewer.ts";
import { CLOCK_MESSAGE, VIEWER_EVENTS } from "../world/viewer.ts";
import type { WorldEvent } from "../world/world.ts";
import { createWorld } from "../world/world.ts";
import { readBudget, restUntil, spendingDayStart } from "./budget.ts";
import type { ClockAnchor } from "./clock-anchor.ts";
import { anchorFor, readClock } from "./clock-anchor.ts";
import {
  abandonReads,
  abandonSleeps,
  appendEvents,
  beginRead,
  beginSleep,
  endRead,
  endSleep,
  eventsBetween,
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
  loadInterests,
  markTold,
  nextRead,
  queueRead,
  saveInterests,
  settleTurn,
  snapshotMemory,
  spentSince,
  thoughtsOn,
  untoldReads,
} from "./db/store.ts";
import type { Looked } from "./db/store.ts";
import { diaryOf } from "./diary.ts";
import type { Step } from "./heartbeat.ts";
import { beat, createLoop } from "./heartbeat.ts";
import type { Reader } from "./jobs/reader.ts";
import { createReader, fitReading } from "./jobs/reader.ts";
import type { Sleeper } from "./jobs/sleep.ts";
import { composeDay, createSleeper, fitOnly } from "./jobs/sleep.ts";
import { remember } from "./memory/cue.ts";
import { feed, keenest } from "./memory/interests.ts";
import { SLOTS, consolidate, strengthOn } from "./memory/memory.ts";
import { PERSONA } from "./mind/brief.ts";
import { PRICES } from "./mind/cost.ts";
import type { Mind, Spend } from "./mind/mind.ts";
import { TurnError } from "./mind/mind.ts";
import type { Moderate } from "./mind/moderation.ts";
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
/** Going over a day is given up on if it takes longer than this. */
const SLEEP_LIMIT_MS = 120_000;
const SLEEP_EFFORT = "low";
/** Looking something up is given up on if it takes longer than this. */
const READ_LIMIT_MS = 30_000;
const READER_EFFORT = "low";
/** How many of the things Pikku has been curious about the mind is told. */
const CURIOUS_SHOWN = 3;

/** What Pikku is told, and viewers are shown, when a look is over. */
const newsOf = (looked: Looked, at: number): WorldEvent => {
  const { reading } = looked;
  if (reading !== null) {
    return {
      at,
      kind: "read",
      link: reading.url,
      text: `Pikku read \u201C${reading.title}\u201D on ${reading.site}: ${reading.summary}`,
    };
  }
  return {
    at,
    kind: "read",
    text: looked.ok
      ? `Pikku looked up \u201C${looked.topic}\u201D and found nothing worth reading.`
      : "The old computer froze before Pikku could read anything.",
  };
};

/** A day that could not be gone over is tried once more, after a pause. */
const SLEEP_ATTEMPTS = 2;
const SLEEP_RETRY_MS = 60_000;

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

  /** What goes over each day while Pikku sleeps, once it is known if anything does. */
  #sleeper: Sleeper | null | undefined;

  /** The going-over that is under way now, if one is. */
  #sleeping: Promise<void> | null = null;

  /** A client for OpenAI's API, once it is known if there is a key for one. */
  #client: OpenAI | null | undefined;

  /** What looks things up on the web, once it is known if anything does. */
  #reader: Reader | null | undefined;

  /** The look that is under way now, if one is. */
  #reading: Promise<void> | null = null;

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
    // Whatever was going over a day, or looking something up, when the
    // server stopped has gone with it.
    abandonSleeps(this.#sql);
    abandonReads(this.#sql);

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

  /** Starts whatever is due. Called by the recurring schedule. */
  tick(): void {
    const at = this.#now();
    this.tellReads(at);
    this.startRead();
    this.startSleep(at);
    this.startBeat(at);
  }

  /**
   * Starts looking up the next thing Pikku asked the old computer for, if
   * anything is waiting, and returns without waiting for it.
   */
  startRead(): boolean {
    const world = loadWorld(this.#sql);
    const next = this.#reading === null ? nextRead(this.#sql) : null;
    if (world === null || next === null) {
      return false;
    }
    const reader = this.#readerFor(world.seed);
    // It costs money, so nothing is looked up once the day's is spent.
    if (reader === null || this.#restUntil(Date.now()) !== null) {
      endRead(this.#sql, next.id, {
        error: "There was nothing to look it up with.",
        ms: 0,
        ok: false,
        reading: null,
        spend: null,
      });
      return false;
    }
    beginRead(this.#sql, next.id);
    this.#mind ??= this.#createMind(world.seed);
    const { moderate } = this.#mind;
    this.#reading = this.#settleRead(
      this.runFiber("read", () =>
        this.#look(reader, moderate, next.id, next.topic)
      )
    );
    return true;
  }

  /** Waits for the look that is under way, if one is. */
  async whenRead(): Promise<void> {
    await this.#reading;
  }

  async #settleRead(work: Promise<void>): Promise<void> {
    try {
      await work;
    } catch (error) {
      console.error("Looking something up failed.", error);
    } finally {
      this.#reading = null;
    }
  }

  /** Looks one thing up, checks what was found, and keeps it for Pikku. */
  async #look(
    reader: Reader,
    moderate: Moderate,
    id: number,
    topic: string
  ): Promise<void> {
    const startedAt = Date.now();
    // What looking cost is kept even if what follows the looking fails.
    let spend: Spend | null = null;
    try {
      const read = await reader(topic, AbortSignal.timeout(READ_LIMIT_MS));
      ({ spend } = read);
      const reading =
        read.reading === null ? null : await fitReading(read.reading, moderate);
      endRead(this.#sql, id, {
        error: null,
        ms: Date.now() - startedAt,
        ok: true,
        reading,
        spend,
      });
    } catch (error) {
      const why = error instanceof Error ? error.message : String(error);
      console.warn(`Looking up "${topic}" failed: ${why}`);
      endRead(this.#sql, id, {
        error: why,
        ms: Date.now() - startedAt,
        ok: false,
        reading: null,
        spend: error instanceof TurnError ? error.spend : spend,
      });
    }
  }

  /**
   * Tells Pikku, and viewers, how any look that is over went. It is told as
   * news, so the mind hears of it at its next turn. Nothing is told while a
   * heartbeat is running, which keeps its own copy of the news.
   */
  tellReads(at: number): boolean {
    const world = loadWorld(this.#sql);
    const loop = loadLoop(this.#sql);
    const over = this.#beating === null ? untoldReads(this.#sql) : [];
    if (world === null || loop === null || over.length === 0) {
      return false;
    }
    const news = over.map((looked) => newsOf(looked, at));
    const subjects = over.flatMap((looked) => looked.reading?.subjects ?? []);
    this.ctx.storage.transactionSync(() => {
      appendEvents(this.#sql, news);
      saveLoop(this.#sql, { ...loop, inbox: [...loop.inbox, ...news] });
      for (const looked of over) {
        markTold(this.#sql, looked.id, at);
      }
      // What Pikku reads about is what Pikku is taken to be curious about.
      saveInterests(
        this.#sql,
        feed(loadInterests(this.#sql), subjects, dayNumber(world.creature, at))
      );
    });
    this.#publish();
    return true;
  }

  /**
   * Starts a heartbeat as of the given moment, if one is due and none is
   * running, and returns without waiting for it. A turn on a model takes
   * seconds, and scheduled jobs run one at a time, so a heartbeat run inside
   * the schedule would hold every other job up.
   */
  startBeat(at: number): boolean {
    // No turn is given while memory is being gone over: the mind would start
    // its day with instructions that are about to change.
    if (this.#beating !== null || this.#sleeping !== null || !this.#isDue(at)) {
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
   * Starts going over the day, if Pikku has gone to bed for the night and it
   * has not been gone over, and returns without waiting.
   */
  startSleep(at: number): boolean {
    if (this.#sleeping !== null || !isSleepTime(at)) {
      return false;
    }
    const world = loadWorld(this.#sql);
    if (world === null || world.creature.activity.kind !== "sleeping") {
      return false;
    }
    const sleeper = this.#sleeperFor(world.seed);
    // It costs money, so it waits with everything else once the day's is spent.
    if (sleeper === null || this.#restUntil(Date.now()) !== null) {
      return false;
    }
    const day = dayNumber(world.creature, at);
    const start = {
      at,
      attempts: SLEEP_ATTEMPTS,
      realAt: Date.now(),
      retryAfterMs: SLEEP_RETRY_MS,
    };
    if (!beginSleep(this.#sql, day, start)) {
      return false;
    }
    this.#mind ??= this.#createMind(world.seed);
    const { moderate } = this.#mind;
    this.#sleeping = this.#settleSleep(
      this.runFiber("sleep", () => this.#goOver(sleeper, moderate, day, at))
    );
    return true;
  }

  /** Waits for the going-over that is under way, if one is. */
  async whenRested(): Promise<void> {
    await this.#sleeping;
  }

  /** Waits for a day to be gone over, then lets the next thing start. */
  async #settleSleep(work: Promise<void>): Promise<void> {
    try {
      await work;
    } catch (error) {
      console.error("Going over the day failed.", error);
    } finally {
      this.#sleeping = null;
    }
  }

  /**
   * Goes over one day: asks for what is worth keeping, checks it, and lets
   * the rules decide. Memory is copied first, and changed all at once.
   */
  async #goOver(
    sleeper: Sleeper,
    moderate: Moderate,
    day: number,
    at: number
  ): Promise<void> {
    const startedAt = Date.now();
    const thoughts = thoughtsOn(this.#sql, day);
    const events = eventsBetween(this.#sql, dayStartAt(at), at + 1);
    const blank = { error: null, proposal: null, report: null, spend: null };
    if (thoughts.length === 0) {
      // A day with no thoughts in it leaves nothing to remember.
      endSleep(this.#sql, day, { ...blank, ms: 0, ok: true });
      return;
    }

    // What asking cost is kept even if what follows the asking fails.
    let spend: Spend | null = null;
    try {
      const slept = await sleeper(
        {
          day,
          diary: composeDay(thoughts, events),
          memory: loadMemory(this.#sql),
        },
        AbortSignal.timeout(SLEEP_LIMIT_MS)
      );
      ({ spend } = slept);
      const fit = await fitOnly(slept.proposal, moderate);
      this.ctx.storage.transactionSync(() => {
        const memory = loadMemory(this.#sql);
        snapshotMemory(this.#sql, day, Date.now(), memory);
        const { report, state } = consolidate(memory, fit.proposal, day);
        saveMemory(this.#sql, state);
        endSleep(this.#sql, day, {
          error: null,
          ms: Date.now() - startedAt,
          ok: true,
          proposal: fit.proposal,
          report: { ...report, verdicts: [...fit.unfit, ...report.verdicts] },
          spend,
        });
      });
    } catch (error) {
      const why = error instanceof Error ? error.message : String(error);
      console.warn(`Going over day ${day} failed: ${why}`);
      endSleep(this.#sql, day, {
        ...blank,
        error: why,
        ms: Date.now() - startedAt,
        ok: false,
        spend: error instanceof TurnError ? error.spend : spend,
      });
    }
  }

  /** A client for OpenAI's API, or null if there is no key to use one with. */
  #openai(): OpenAI | null {
    if (this.#client === undefined) {
      // Declared as always there, but in development it may not have been set.
      const key: string | undefined = this.env.OPENAI_API_KEY;
      this.#client = key
        ? new OpenAI({ apiKey: key, maxRetries: 0, timeout: REQUEST_LIMIT_MS })
        : null;
    }
    return this.#client;
  }

  /**
   * What goes over each day: a model, if the mind is on one and there is a
   * known model for this too. Otherwise nothing does, and nothing is kept.
   */
  #sleeperFor(seed: number): Sleeper | null {
    if (this.#sleeper === undefined) {
      const client = this.#openai();
      const model: string = this.env.SLEEP_MODEL;
      const price = PRICES[model];
      const awake = PRICES[this.env.MIND_MODEL as string] !== undefined;
      this.#sleeper =
        client && price && awake
          ? createSleeper({
              client,
              effort: SLEEP_EFFORT,
              log: (line) => {
                console.warn(line);
              },
              model,
              price,
              world: String(seed),
            })
          : null;
    }
    return this.#sleeper;
  }

  /**
   * What looks things up: a model that can search the web, if the mind is on
   * a model and there is a known one for this too. Otherwise nothing does.
   */
  #readerFor(seed: number): Reader | null {
    if (this.#reader === undefined) {
      const client = this.#openai();
      const model: string = this.env.READER_MODEL;
      const price = PRICES[model];
      const awake = PRICES[this.env.MIND_MODEL as string] !== undefined;
      this.#reader =
        client && price && awake
          ? createReader({
              client,
              effort: READER_EFFORT,
              log: (line) => {
                console.warn(line);
              },
              model,
              price,
              world: String(seed),
            })
          : null;
    }
    return this.#reader;
  }

  /** Swaps what looks things up for something else. Only tests do this. */
  useReader(reader: Reader): void {
    this.#reader = reader;
  }

  /** Swaps what goes over each day for something else. Only tests do this. */
  useSleeper(sleeper: Sleeper): void {
    this.#sleeper = sleeper;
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
    const client = this.#openai();
    const model: string = this.env.MIND_MODEL;
    const price = PRICES[model];
    if (!client || !price) {
      const why = client
        ? `no price is known for the model "${model}"`
        : "no OPENAI_API_KEY is set";
      console.warn(`Pikku is running on the stand-in mind: ${why}.`);
      return createWanderer(seed);
    }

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
          this.#queueLook(step);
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
        return {
          ...found.remembered,
          curious: keenest(
            loadInterests(this.#sql),
            observation.day,
            CURIOUS_SHOWN
          ),
        };
      },
      restUntil: this.#restUntil(realAt),
      signal: AbortSignal.timeout(TURN_LIMIT_MS),
    });
  }

  /** Puts what Pikku sat down to look up in the queue for the reader. */
  #queueLook(step: Step): void {
    const { done } = step;
    if (done === null || done.action.type !== "browse" || !done.result.ok) {
      return;
    }
    queueRead(this.#sql, {
      at: done.at,
      callId: done.callId,
      day: dayNumber(step.world.creature, done.at),
      realAt: Date.now(),
      topic: done.action.topic,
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

  /**
   * One day of the diary, for its page: today's, unless another is asked
   * for. Null if there is no such day.
   */
  readDiary(day: number | null): DiaryPage | null {
    const world = loadWorld(this.#sql);
    if (world === null) {
      return null;
    }
    const today = dayNumber(world.creature, this.#now());
    const wanted = day ?? today;
    if (wanted < 1 || wanted > today) {
      return null;
    }
    const from = (dayIndex(world.creature.bornAt) + wanted - 1) * DAY_MS;
    return {
      day: wanted,
      entries: diaryOf(
        thoughtsOn(this.#sql, wanted),
        eventsBetween(this.#sql, from, from + DAY_MS)
      ),
      today,
    };
  }

  /** Who Pikku is: the persona, and what Pikku has added to it. */
  readBrain(): BrainPage {
    const { skills, traits } = loadMemory(this.#sql);
    return {
      persona: PERSONA,
      skills: skills.map(({ madeOn, text }) => ({ madeOn, text })),
      traits: traits.map(({ madeOn, text }) => ({ madeOn, text })),
    };
  }

  /** What Pikku remembers, with how firmly each memory is held today. */
  readMemories(): MemoriesPage | null {
    const world = loadWorld(this.#sql);
    if (world === null) {
      return null;
    }
    const today = dayNumber(world.creature, this.#now());
    const memories = loadMemory(this.#sql).memories.map((memory) => ({
      id: memory.id,
      madeOn: memory.madeOn,
      recalls: memory.recalls,
      strength: strengthOn(memory, today),
      text: memory.text,
      tier: memory.tier,
    }));
    return {
      memories: memories.toSorted(
        (first, second) => second.strength - first.strength
      ),
      slots: SLOTS,
      today,
    };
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
