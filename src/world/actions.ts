import type { Activity, UseKind } from "./activities.ts";
import {
  BROWSE_COOLDOWN_SECONDS,
  BROWSE_PLACE,
  BROWSE_SECONDS,
  INSPECT_COOLDOWN_SECONDS,
  INSPECT_SECONDS,
  MAKE_PLACE,
  MAKE_SECONDS,
  USES,
  WATCH_COOLDOWN_SECONDS,
  WATCH_SECONDS,
  offeredAt,
} from "./activities.ts";
import { animalsAt } from "./animals.ts";
import {
  MINUTE,
  SECOND,
  describeSpan,
  isSleepTime,
  nextWakeAt,
} from "./clock.ts";
import { REFUSAL_HIT, clampMoodBump } from "./creature.ts";
import { describeDoing } from "./describe.ts";
import type { PlaceId } from "./map.ts";
import { PLACES, PLACE_IDS, findRoute, routeDuration } from "./map.ts";
import type { World, WorldEvent } from "./world.ts";
import { advanceWorld } from "./world.ts";

/**
 * The things the mind can ask Pikku to do. The mind never changes the world
 * itself: it asks, and `act` either does it or refuses with a reason.
 */
export type Action =
  | { type: "go_to"; place: PlaceId }
  | { type: "use_place" }
  | { type: "inspect" }
  | { type: "watch" }
  | { type: "browse"; topic: string }
  | { type: "make"; what: string }
  | { type: "say"; text: string }
  | { type: "wait"; minutes: number };

export type ActionResult =
  | { ok: true; summary: string }
  | { ok: false; reason: string };

interface Acted {
  world: World;
  result: ActionResult;
  events: WorldEvent[];
}

export const HOME: PlaceId = "hollow";

export const SAY_MAX_LENGTH = 140;
export const TOPIC_MAX_LENGTH = 80;

/** The key that using the old computer goes by in the cooldowns. */
export const BROWSE_KEY = "browse";

/** The most Pikku may say about the thing to be made. */
export const WHAT_MAX_LENGTH = 80;

/** The key that using the workbench goes by in the cooldowns. */
export const MAKE_KEY = "make";
const WAIT_MIN_MINUTES = 1;
export const WAIT_MAX_MINUTES = 15;

/** How many recent actions are remembered when looking for repetition. */
const RECENT_ACTIONS = 6;

/** How many times the same action may appear among them. */
const REPEAT_LIMIT = 3;

/** A below-this need makes meeting it feel good. Above it, it is just habit. */
const REWARD_BELOW = 0.7;

/** A few words for an action, for logs and reports. */
export const labelAction = (action: Action): string => {
  switch (action.type) {
    case "go_to": {
      return `go_to ${action.place}`;
    }

    case "say": {
      return `say "${action.text}"`;
    }

    case "browse": {
      return `browse "${action.topic}"`;
    }

    case "make": {
      return `make "${action.what}"`;
    }

    case "wait": {
      return `wait ${action.minutes}m`;
    }

    default: {
      return action.type;
    }
  }
};

/** The key a use goes by in the cooldowns and the list of recent actions. */
export const cooldownKeyFor = (kind: UseKind): string => `use:${kind}`;

/** The key that looking around a place goes by in the cooldowns. */
export const inspectKeyFor = (place: PlaceId): string => `inspect:${place}`;

/** The key that sitting with a place's animals goes by in the cooldowns. */
export const watchKeyFor = (place: PlaceId): string => `watch:${place}`;

const isPlaceId = (value: string): value is PlaceId =>
  PLACE_IDS.includes(value as PlaceId);

/** Whether Pikku is in the middle of something that can't be dropped. */
const isBusy = (activity: Activity, at: number): boolean =>
  activity.kind !== "idle" &&
  activity.kind !== "waiting" &&
  activity.endsAt !== null &&
  activity.endsAt > at;

const refuse = (
  world: World,
  at: number,
  reason: string,
  note: string
): Acted => ({
  events: [{ at, kind: "refused", text: note }],
  result: { ok: false, reason },
  world: {
    ...world,
    creature: {
      ...world.creature,
      moodBump: clampMoodBump(world.creature.moodBump - REFUSAL_HIT),
    },
  },
});

const start = (
  world: World,
  activity: Activity,
  key: string | null,
  cooldown: { key: string; until: number } | null
): Acted => {
  const recentActions =
    key === null
      ? world.recentActions
      : [...world.recentActions, key].slice(-RECENT_ACTIONS);

  const cooldowns =
    cooldown === null
      ? world.cooldowns
      : { ...world.cooldowns, [cooldown.key]: cooldown.until };

  return {
    events: [],
    result: { ok: true, summary: `${describeDoing(activity)}.` },
    world: {
      ...world,
      cooldowns,
      creature: { ...world.creature, activity },
      recentActions,
    },
  };
};

const isRepetitive = (world: World, key: string): boolean =>
  world.recentActions.filter((recent) => recent === key).length >= REPEAT_LIMIT;

const startWalk = (world: World, place: string, at: number): Acted => {
  const here = world.creature.activity.placeId;

  if (!isPlaceId(place)) {
    return refuse(
      world,
      at,
      `There is no place called "${place}".`,
      "Pikku set off for somewhere that doesn't exist, then thought better of it."
    );
  }

  if (place === here) {
    return refuse(
      world,
      at,
      `You are already at ${PLACES[place].name}.`,
      `Pikku meant to head to ${PLACES[place].name}, but was already there.`
    );
  }

  const key = `go_to:${place}`;

  if (isRepetitive(world, key)) {
    return refuse(
      world,
      at,
      `You keep going back to ${PLACES[place].name}. Try somewhere else.`,
      `Pikku nearly went back to ${PLACES[place].name} again, then stopped.`
    );
  }

  const route = findRoute(here, place);

  return start(
    world,
    {
      endsAt: at + routeDuration(route),
      kind: "walking",
      placeId: here,
      route,
      startedAt: at,
    },
    key,
    null
  );
};

const startUse = (world: World, at: number): Acted => {
  const here = world.creature.activity.placeId;
  const kind = offeredAt(here);
  const use = USES[kind];
  const key = cooldownKeyFor(kind);
  const readyAt = world.cooldowns[key] ?? 0;

  if (readyAt > at) {
    return refuse(
      world,
      at,
      `You did that not long ago. Give it another ${describeSpan(readyAt - at)}.`,
      `Pikku went to do the same thing again at ${PLACES[here].name}, too soon.`
    );
  }

  if (isRepetitive(world, key)) {
    return refuse(
      world,
      at,
      "You have been doing that a lot lately. Try something different.",
      `Pikku has been at ${PLACES[here].name} a lot lately and lost interest.`
    );
  }

  const endsAt = at + use.seconds * SECOND;

  return start(
    world,
    {
      endsAt,
      kind,
      placeId: here,
      rewarding: world.creature.needs[use.serves] < REWARD_BELOW,
      startedAt: at,
    },
    key,
    { key, until: endsAt + use.cooldownSeconds * SECOND }
  );
};

const startInspect = (world: World, at: number): Acted => {
  const here = world.creature.activity.placeId;
  const key = inspectKeyFor(here);

  if ((world.cooldowns[key] ?? 0) > at) {
    return refuse(
      world,
      at,
      `You have just looked around ${PLACES[here].name}. Nothing has changed.`,
      `Pikku looked around ${PLACES[here].name} again and found nothing new.`
    );
  }

  const endsAt = at + INSPECT_SECONDS * SECOND;

  return start(
    world,
    { endsAt, kind: "inspecting", placeId: here, startedAt: at },
    key,
    { key, until: endsAt + INSPECT_COOLDOWN_SECONDS * SECOND }
  );
};

/**
 * Sits Pikku down with the animals that live beside a place. They are
 * always there, but they go shy if Pikku comes back too soon.
 */
const startWatch = (world: World, at: number): Acted => {
  const here = world.creature.activity.placeId;
  const animals = animalsAt(here);

  if (animals === null) {
    return refuse(
      world,
      at,
      `There are no animals to watch at ${PLACES[here].name}.`,
      `Pikku looked about for someone to sit with at ${PLACES[here].name}, but nobody lives there.`
    );
  }

  const key = watchKeyFor(here);
  const readyAt = world.cooldowns[key] ?? 0;

  if (readyAt > at) {
    return refuse(
      world,
      at,
      `The ${animals} have gone shy after last time. Give them another ${describeSpan(readyAt - at)}.`,
      `Pikku went to sit with the ${animals} again, but they had gone shy.`
    );
  }

  if (isRepetitive(world, key)) {
    return refuse(
      world,
      at,
      `You have spent a lot of time with the ${animals} lately. Try something different.`,
      `Pikku has sat with the ${animals} a lot lately and left them to it.`
    );
  }

  const endsAt = at + WATCH_SECONDS * SECOND;

  return start(
    world,
    {
      endsAt,
      kind: "watching",
      placeId: here,
      rewarding: world.creature.needs.social < REWARD_BELOW,
      startedAt: at,
    },
    key,
    { key, until: endsAt + WATCH_COOLDOWN_SECONDS * SECOND }
  );
};

/**
 * Sits Pikku down at the old computer. The world knows nothing of the web:
 * it only says whether Pikku may look, and how long the looking takes.
 */
const startBrowse = (world: World, topic: string, at: number): Acted => {
  const here = world.creature.activity.placeId;
  const computer = PLACES[BROWSE_PLACE].name;

  if (here !== BROWSE_PLACE) {
    return refuse(
      world,
      at,
      `There is nothing to look things up on here. The old computer is at ${computer}.`,
      `Pikku wanted to look something up, but the old computer is at ${computer}.`
    );
  }

  const wanted = topic.trim();

  if (wanted.length === 0 || wanted.length > TOPIC_MAX_LENGTH) {
    return refuse(
      world,
      at,
      wanted.length === 0
        ? "You sat down at the old computer with nothing to look up."
        : `That is too much to look up at once. Keep it under ${TOPIC_MAX_LENGTH} characters.`,
      "Pikku sat down at the old computer and forgot what for."
    );
  }

  const readyAt = world.cooldowns[BROWSE_KEY] ?? 0;

  if (readyAt > at) {
    return refuse(
      world,
      at,
      `The old computer is having a rest after last time. Give it another ${describeSpan(readyAt - at)}.`,
      "Pikku tried the old computer again, but it needs a rest."
    );
  }

  const endsAt = at + BROWSE_SECONDS * SECOND;

  return start(
    world,
    { endsAt, kind: "browsing", placeId: here, startedAt: at },
    BROWSE_KEY,
    { key: BROWSE_KEY, until: endsAt + BROWSE_COOLDOWN_SECONDS * SECOND }
  );
};

/**
 * Sets Pikku to work at the workbench. The world knows nothing of how a
 * thing gets made: it only says whether Pikku may start, and how long the
 * making takes.
 */
const startMake = (world: World, what: string, at: number): Acted => {
  const here = world.creature.activity.placeId;
  const shed = PLACES[MAKE_PLACE].name;

  if (here !== MAKE_PLACE) {
    return refuse(
      world,
      at,
      `There is nothing to make things with here. The workbench is in ${shed}.`,
      `Pikku wanted to make something, but the workbench is in ${shed}.`
    );
  }

  const wanted = what.trim();

  if (wanted.length === 0 || wanted.length > WHAT_MAX_LENGTH) {
    return refuse(
      world,
      at,
      wanted.length === 0
        ? "You stood at the workbench with nothing in mind to make."
        : `That is too much to make at once. Say it in under ${WHAT_MAX_LENGTH} characters.`,
      "Pikku stood at the workbench and forgot what for."
    );
  }

  const readyAt = world.cooldowns[MAKE_KEY] ?? 0;

  if (readyAt > at) {
    return refuse(
      world,
      at,
      "You have made your one thing for today. The workbench is put away until tomorrow.",
      "Pikku went to make something else, but one thing a day is the rule."
    );
  }

  const endsAt = at + MAKE_SECONDS * SECOND;

  return start(
    world,
    // Making a thing is its own reward, however it comes out.
    { endsAt, kind: "making", placeId: here, rewarding: true, startedAt: at },
    MAKE_KEY,
    // One thing a day: the bench is not Pikku's again until Pikku next wakes.
    { key: MAKE_KEY, until: nextWakeAt(at) }
  );
};

const say = (world: World, text: string, at: number): Acted => {
  const trimmed = text.trim();

  if (trimmed.length === 0) {
    return refuse(
      world,
      at,
      "You opened your mouth but had nothing to say.",
      "Pikku went to say something and forgot what."
    );
  }

  if (trimmed.length > SAY_MAX_LENGTH) {
    return refuse(
      world,
      at,
      `That is too much to say at once. Keep it under ${SAY_MAX_LENGTH} characters.`,
      "Pikku had too much to say and got in a muddle."
    );
  }

  return {
    events: [{ at, kind: "said", text: `Pikku said: “${trimmed}”` }],
    result: { ok: true, summary: "You said it out loud." },
    world: { ...world, said: { at, text: trimmed } },
  };
};

const startWait = (world: World, minutes: number, at: number): Acted => {
  const clamped = Math.min(
    WAIT_MAX_MINUTES,
    Math.max(WAIT_MIN_MINUTES, Number.isFinite(minutes) ? minutes : 0)
  );

  return start(
    world,
    {
      endsAt: at + Math.round(clamped * MINUTE),
      kind: "waiting",
      placeId: world.creature.activity.placeId,
      startedAt: at,
    },
    null,
    null
  );
};

/**
 * Carries out one action at the given moment, or refuses it. A refusal
 * changes nothing except Pikku's mood, which takes a knock.
 */
export const act = (world: World, action: Action, at: number): Acted => {
  const advanced = advanceWorld(world, at);
  const current = advanced.world;
  const { activity } = current.creature;

  let acted: Acted;

  if (action.type === "say") {
    acted = say(current, action.text, at);
  } else if (isBusy(activity, at)) {
    const doing = describeDoing(activity).toLowerCase();
    acted = refuse(
      current,
      at,
      `You are busy: ${doing}. Wait until that is done.`,
      "Pikku tried to do two things at once."
    );
  } else if (action.type === "go_to") {
    acted = startWalk(current, action.place, at);
  } else if (action.type === "use_place") {
    acted = startUse(current, at);
  } else if (action.type === "inspect") {
    acted = startInspect(current, at);
  } else if (action.type === "watch") {
    acted = startWatch(current, at);
  } else if (action.type === "browse") {
    acted = startBrowse(current, action.topic, at);
  } else if (action.type === "make") {
    acted = startMake(current, action.what, at);
  } else {
    acted = startWait(current, action.minutes, at);
  }

  return { ...acted, events: [...advanced.events, ...acted.events] };
};

/**
 * Sends Pikku to bed. Safe to call again and again: it lets whatever Pikku is
 * doing finish, then walks home, then sleeps until the next day starts.
 *
 * Pikku can be kept in bed for longer by giving a later moment as `until`:
 * the sleep then lasts to the first morning after it.
 */
export const putToBed = (
  world: World,
  at: number,
  until = at
): { world: World; events: WorldEvent[] } => {
  const advanced = advanceWorld(world, at);
  const current = advanced.world;
  const { activity } = current.creature;

  if (activity.kind === "sleeping" || isBusy(activity, at)) {
    return advanced;
  }

  if (activity.placeId !== HOME) {
    const route = findRoute(activity.placeId, HOME);

    const walk: Activity = {
      endsAt: at + routeDuration(route),
      kind: "walking",
      placeId: activity.placeId,
      route,
      startedAt: at,
    };

    return {
      events: advanced.events,
      world: { ...current, creature: { ...current.creature, activity: walk } },
    };
  }

  const sleep: Activity = {
    endsAt: nextWakeAt(Math.max(at, until)),
    kind: "sleeping",
    placeId: HOME,
    startedAt: at,
  };

  const text = isSleepTime(at)
    ? `Pikku curled up in ${PLACES[HOME].name}.`
    : "Pikku was worn out and turned in early.";

  return {
    events: [...advanced.events, { at, kind: "slept", text }],
    world: { ...current, creature: { ...current.creature, activity: sleep } },
  };
};

/**
 * Lets Pikku up from a sleep that was to last longer than a night, such as
 * one Pikku was kept in. By day Pikku wakes at once. By night Pikku sleeps on
 * until the morning, as on any other night. It changes nothing if Pikku is
 * not asleep.
 */
export const rouse = (
  world: World,
  at: number
): { world: World; events: WorldEvent[] } => {
  const advanced = advanceWorld(world, at);
  const current = advanced.world;
  const { activity } = current.creature;
  const wakeAt = isSleepTime(at) ? nextWakeAt(at) : at;

  if (
    activity.kind !== "sleeping" ||
    activity.endsAt === null ||
    activity.endsAt <= wakeAt
  ) {
    return advanced;
  }

  const sooner: Activity = { ...activity, endsAt: wakeAt };

  const woken = advanceWorld(
    { ...current, creature: { ...current.creature, activity: sooner } },
    at
  );

  return { events: [...advanced.events, ...woken.events], world: woken.world };
};
