import type { AdminPage, Busy, TurnSeen } from "../../world/admin.ts";
import { formatClock } from "../../world/clock.ts";

/**
 * How the admin page says things: money, lengths of time, and what the loop
 * is up to.
 */

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** Below this much, an amount of money is given to a tenth of a cent. */
const SMALL_DOLLARS = 0.1;

/** An amount of money. Small amounts are given more closely. */
export const dollars = (amount: number): string => {
  if (amount === 0) {
    return "$0";
  }

  return `$${amount.toFixed(amount < SMALL_DOLLARS ? 3 : 2)}`;
};

/** A length of real time, in the largest unit that fits it. */
export const span = (ms: number): string => {
  const steps: [number, string][] = [
    [DAY, "d"],
    [HOUR, "h"],
    [MINUTE, "min"],
    [SECOND, "s"],
  ];

  const [size, unit] = steps.find(([step]) => ms >= step) ?? [SECOND, "s"];

  return `${Math.max(0, Math.floor(ms / size))} ${unit}`;
};

/** Anything more recent than this happened just now. */
const JUST_NOW = 2 * SECOND;

/** How long before the page was read something happened. */
export const ago = (now: number, then: number): string =>
  now - then < JUST_NOW ? "just now" : `${span(now - then)} ago`;

/** How long after the page was read something will happen. */
export const until = (now: number, then: number): string =>
  `in ${span(then - now)}`;

const DATE = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

/** A real day, by its date in UTC, which is the day money is counted by. */
export const dayLabel = (dayStart: number): string => DATE.format(dayStart);

/** A share of a whole, as a percentage. */
export const share = (part: number | null): string =>
  part === null ? "Not known yet" : `${Math.round(part * 100)}%`;

/** A turn from the log, in a line. */
export const describeTurn = (turn: TurnSeen | null, now: number): string => {
  if (turn === null) {
    return "None yet";
  }

  const when = `${ago(now, turn.realAt)}, took ${span(turn.ms)}`;

  return turn.ok
    ? `${when}: ${turn.action ?? "no action"}`
    : `${when}, failed: ${turn.error ?? "no reason given"}`;
};

const BUSY: Readonly<Record<Busy, string>> = {
  gift: "looking at a gift",
  heartbeat: "a turn",
  make: "making something",
  read: "looking something up",
  sleep: "going over the day",
};

/** What is under way beside the world itself, in a line. */
export const describeBusy = (busy: readonly Busy[]): string =>
  busy.length === 0 ? "Nothing" : busy.map((name) => BUSY[name]).join(", ");

/** Whether the loop is being driven, going by its last tick. */
export const describeTick = (page: AdminPage): string =>
  page.loop.tickedAt === null
    ? "Not since the last restart"
    : ago(page.now, page.loop.tickedAt);

/** Whether Pikku is running, and if not why not, in a sentence. */
export const describeState = (page: AdminPage): string => {
  if (page.paused !== null) {
    return `Paused ${ago(page.now, page.paused.since)}. Pikku sleeps until resumed, and nothing that costs money is started.`;
  }

  if (page.money.spent) {
    return "The day’s money is spent. Pikku is in bed until the next day begins.";
  }

  return page.loop.standIn
    ? "Running on the scripted stand-in, which costs nothing."
    : "Running.";
};

/** Where word of trouble is sent, for saying that it is not set. */
const NOBODY = "ALERT_WEBHOOK_URL is not set";

/**
 * What the watch over Pikku makes of things, and whether anyone is told. A
 * Pikku from before there was a watch keeps none, and a paused Pikku is as
 * its keeper left it, so it is not watched.
 */
export const describeWatch = ({ paused, watch }: AdminPage): string => {
  if (watch === undefined) {
    return "This Pikku keeps no watch yet.";
  }

  if (paused !== null) {
    return "Not kept while Pikku is paused.";
  }

  if (watch.trouble !== null) {
    return watch.tells
      ? watch.trouble
      : `${watch.trouble} Nobody is told: ${NOBODY}.`;
  }

  return watch.tells
    ? "All is well. Word is sent if that changes."
    : `All is well. Nobody is told if that changes: ${NOBODY}.`;
};

/** What has been spent today, against the limit if there is one. */
export const describeSpent = (money: AdminPage["money"]): string =>
  money.budget === null
    ? `${dollars(money.spentToday)}, with no limit`
    : `${dollars(money.spentToday)} of ${dollars(money.budget)}`;

/** The island's time and the day of Pikku's life. */
export const describeIsland = (island: AdminPage["island"]): string =>
  `${formatClock(island.at)}, day ${island.day}`;
