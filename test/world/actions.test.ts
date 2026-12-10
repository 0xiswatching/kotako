import { describe, expect, it } from "bun:test";

import type { Action, ActionResult } from "../../src/world/actions.ts";
import {
  HOME,
  SAY_MAX_LENGTH,
  WAIT_MAX_MINUTES,
  act,
  labelAction,
  putToBed,
  rouse,
  turnBack,
} from "../../src/world/actions.ts";
import {
  BROWSE_SECONDS,
  FISH_PLAY_SECONDS,
  INSPECT_COOLDOWN_SECONDS,
  MAKE_SECONDS,
  POST_SECONDS,
  THINK_COOLDOWN_SECONDS,
  THINK_SECONDS,
  USES,
  WANDER_COOLDOWN_SECONDS,
  WANDER_SECONDS,
  WATCH_COOLDOWN_SECONDS,
  WATCH_SECONDS,
  isUnderCover,
  offeredAt,
} from "../../src/world/activities.ts";
import {
  AWAKE_MS,
  DAY_MS,
  HOUR,
  MINUTE,
  SECOND,
  SLEEP_MS,
  WAKE_EVERY_MS,
  dayIndex,
  dayStartAt,
  isSleepTime,
} from "../../src/world/clock.ts";
import { REFUSAL_HIT } from "../../src/world/creature.ts";
import type { LandmarkId } from "../../src/world/landmarks.ts";
import {
  LANDMARKS,
  dryFor,
  isUncovered,
  walkDuration,
} from "../../src/world/landmarks.ts";
import type { PlaceId } from "../../src/world/map.ts";
import { PLACE_IDS, findRoute, routeDuration } from "../../src/world/map.ts";
import type { World } from "../../src/world/world.ts";
import { advanceWorld, createWorld } from "../../src/world/world.ts";

const SEED = 11;

/** A morning, as Kotako wakes. */
const START = dayStartAt(100 * DAY_MS);

const worldAt = (placeId: PlaceId, at = START): World => {
  const world = createWorld(SEED, at);

  return {
    ...world,
    creature: {
      ...world.creature,
      activity: { endsAt: null, kind: "idle", placeId, startedAt: at },
    },
  };
};

/** A world in which Kotako is out at a landmark that has been found. */
const worldOutAt = (landmark: LandmarkId, at = START): World => {
  const world = worldAt(LANDMARKS[landmark].near, at);

  return {
    ...world,
    creature: {
      ...world.creature,
      activity: { ...world.creature.activity, landmark },
    },
    found: [landmark],
  };
};

/** Does the action and returns the world once the activity has finished. */
const complete = (world: World, at: number) => {
  const endsAt = world.creature.activity.endsAt ?? at;

  return { at: endsAt, world: advanceWorld(world, endsAt).world };
};

/** Does one thing time after time, each as soon as Kotako may do it again. */
const keepDoing = (
  from: World,
  action: Action,
  times: number,
  restMs: number
) => {
  let world = from;
  let at = START;
  const outcomes: boolean[] = [];

  for (let round = 0; round < times; round += 1) {
    const attempt = act(world, action, at);
    outcomes.push(attempt.result.ok);
    const done = complete(attempt.world, at);
    ({ world } = done);
    at = done.at + restMs;
  }

  return { at, outcomes, world };
};

describe("going somewhere", () => {
  it("starts a walk that takes time", () => {
    const { result, world } = act(
      worldAt("den"),
      { place: "clams", type: "go_to" },
      START
    );

    expect(result.ok).toBeTruthy();
    expect(world.creature.activity).toMatchObject({
      kind: "walking",
      placeId: "den",
      route: ["den", "clams"],
    });
    expect(world.creature.activity.endsAt).toBeGreaterThan(START + 5 * SECOND);
  });

  it("reports the arrival once the walk is over", () => {
    const { world } = act(
      worldAt("den"),
      { place: "clams", type: "go_to" },
      START
    );

    const { events } = advanceWorld(world, START + 5 * MINUTE);
    expect(events).toMatchObject([
      { kind: "arrived", text: "Kotako reached the Clam Garden." },
    ]);
  });

  it("refuses a place Kotako is already at, and that stings", () => {
    const before = worldAt("seep");

    const { result, world, events } = act(
      before,
      { place: "seep", type: "go_to" },
      START
    );

    expect(result).toStrictEqual({
      ok: false,
      reason: "You are already at the Warm Seep.",
    });
    expect(world.creature.moodBump).toBeCloseTo(-REFUSAL_HIT);
    expect(world.creature.activity).toStrictEqual(before.creature.activity);
    expect(events.map((event) => event.kind)).toStrictEqual(["refused"]);
  });

  it("refuses a place that doesn't exist", () => {
    // Read from JSON, as an action from outside is: nothing has checked it.
    const action: Parameters<typeof act>[1] = JSON.parse(
      '{"place":"the moon","type":"go_to"}'
    );

    const { result } = act(worldAt("seep"), action, START);
    expect(result.ok).toBeFalsy();
  });

  it("stops Kotako going back and forth to the same place", () => {
    let world = worldAt("seep");
    let at = START;
    const outcomes: boolean[] = [];

    // Up to the Patch and back down to the Warm Seep, three times over.
    const trips: PlaceId[] = [
      "clams",
      "seep",
      "clams",
      "seep",
      "clams",
      "seep",
    ];

    for (const place of trips) {
      const attempt = act(world, { place, type: "go_to" }, at);
      outcomes.push(attempt.result.ok);
      ({ at, world } = complete(attempt.world, at));
    }

    const again = act(world, { place: "clams", type: "go_to" }, at);

    expect(outcomes).toStrictEqual([true, true, true, true, true, true]);
    expect(again.result).toStrictEqual({
      ok: false,
      reason: "You keep going back to the Clam Garden. Try somewhere else.",
    });
    expect(again.events.at(-1)).toMatchObject({
      kind: "refused",
      text: "Kotako nearly went back to the Clam Garden again, then stopped.",
    });
    expect(again.world.creature.activity).toMatchObject({
      kind: "idle",
      placeId: "seep",
    });
  });

  it("refuses anything new while Kotako is busy, except talking", () => {
    const { world } = act(
      worldAt("den"),
      { place: "clams", type: "go_to" },
      START
    );

    const soon = START + SECOND;
    expect(
      act(world, { place: "shallows", type: "go_to" }, soon).result.ok
    ).toBeFalsy();
    expect(act(world, { type: "use_place" }, soon).result.ok).toBeFalsy();
    expect(
      act(world, { minutes: 5, type: "wait" }, soon).result.ok
    ).toBeFalsy();

    const said = act(world, { text: "Nearly there.", type: "say" }, soon);
    expect(said.result.ok).toBeTruthy();
    expect(said.world.creature.activity.kind).toBe("walking");
  });
});

describe("using a place", () => {
  it("fills the need the place is for", () => {
    const hungry = worldAt("clams");
    hungry.creature.needs.belly = 0.2;
    const started = act(hungry, { type: "use_place" }, START);
    expect(started.world.creature.activity).toMatchObject({
      kind: "eat",
      rewarding: true,
    });
    const done = complete(started.world, START);
    expect(done.world.creature.needs.belly).toBeCloseTo(0.8);
    expect(done.world.creature.moodBump).toBeGreaterThan(0);
  });

  it("gives no lift for eating on a full belly", () => {
    const full = worldAt("clams");
    full.creature.needs.belly = 0.95;
    const started = act(full, { type: "use_place" }, START);
    expect(started.result.ok).toBeTruthy();
    expect(started.world.creature.activity.rewarding).toBeFalsy();
    expect(complete(started.world, START).world.creature.moodBump).toBe(0);
  });

  it("makes Kotako wait before doing the same thing again", () => {
    const first = complete(
      act(worldAt("clams"), { type: "use_place" }, START).world,
      START
    );

    const tooSoon = act(
      first.world,
      { type: "use_place" },
      first.at + 10 * MINUTE
    );

    expect(tooSoon.result).toStrictEqual({
      ok: false,
      reason: "You did that not long ago. Give it another 35 minutes.",
    });

    const later = act(
      first.world,
      { type: "use_place" },
      first.at + USES.eat.cooldownSeconds * SECOND
    );

    expect(later.result.ok).toBeTruthy();
  });

  it("stops Kotako doing the same thing over and over", () => {
    let world = worldAt("clams");
    let at = START;
    const outcomes: boolean[] = [];

    for (let round = 0; round < 4; round += 1) {
      const attempt = act(world, { type: "use_place" }, at);
      outcomes.push(attempt.result.ok);
      const done = complete(attempt.world, at);
      ({ world } = done);
      at = done.at + USES.eat.cooldownSeconds * SECOND;
    }

    expect(outcomes).toStrictEqual([true, true, true, false]);
  });

  it("has one thing to do at each place, and none anywhere else", () => {
    // Read from JSON, as a place an older world kept is: nothing has checked it.
    const elsewhere: PlaceId = JSON.parse('"the moon"');

    expect(PLACE_IDS.map((place) => offeredAt(place))).toStrictEqual([
      "nap",
      "eat",
      "gaze",
      "soak",
      "tinker",
      "listen",
      "greet",
      "play",
    ]);
    expect(() => offeredAt(elsewhere)).toThrow(
      "No use is defined for the moon."
    );
  });
});

describe("sitting with the animals", () => {
  it("takes a few minutes and fills the company need a little", () => {
    const lonely = worldAt("seep");
    lonely.creature.needs.company = 0.4;
    const { result, world } = act(lonely, { type: "watch" }, START);

    expect(result).toStrictEqual({
      ok: true,
      summary: "Watching the shrimp at the Warm Seep.",
    });
    expect(world.creature.activity).toMatchObject({
      endsAt: START + WATCH_SECONDS * SECOND,
      kind: "watching",
      rewarding: true,
    });
    expect(complete(world, START).world.creature.needs.company).toBeCloseTo(
      0.65
    );
  });

  it("is told afterwards, with what they were up to for Kotako alone", () => {
    const { world } = act(worldAt("clams"), { type: "watch" }, START);
    const { events } = advanceWorld(world, START + WATCH_SECONDS * SECOND);

    expect(events).toHaveLength(1);
    expect(events[0]?.kind).toBe("finished");
    expect(events[0]?.text).toBe(
      "Kotako sat with the eels at the Clam Garden."
    );
    expect(events[0]?.aside).toMatch(/^\S.+\.$/u);
  });

  it("cannot be done where no animals live", () => {
    const { result, events } = act(worldAt("pass"), { type: "watch" }, START);

    expect(result).toStrictEqual({
      ok: false,
      reason: "There are no animals to watch at the Pass.",
    });
    expect(events.at(-1)?.kind).toBe("refused");
  });

  it("leaves them shy for a while, but only the ones Kotako sat with", () => {
    const done = complete(
      act(worldAt("dropoff"), { type: "watch" }, START).world,
      START
    );

    const again = act(done.world, { type: "watch" }, done.at + MINUTE);
    const later = done.at + WATCH_COOLDOWN_SECONDS * SECOND;

    expect(again.result).toMatchObject({
      ok: false,
      reason: expect.stringContaining("The fish have gone shy"),
    });
    expect(act(done.world, { type: "watch" }, later).result.ok).toBeTruthy();
    expect(
      act(
        { ...done.world, creature: worldAt("shallows").creature },
        { type: "watch" },
        done.at + MINUTE
      ).result.ok
    ).toBeTruthy();
  });

  it("stops Kotako sitting with the same animals over and over", () => {
    const { at, outcomes, world } = keepDoing(
      worldAt("seep"),
      { type: "watch" },
      3,
      WATCH_COOLDOWN_SECONDS * SECOND
    );

    const again = act(world, { type: "watch" }, at);

    expect(outcomes).toStrictEqual([true, true, true]);
    expect(again.result).toStrictEqual({
      ok: false,
      reason:
        "You have spent a lot of time with the shrimp lately. Try something different.",
    });
    expect(again.events.at(-1)).toMatchObject({
      kind: "refused",
      text: "Kotako has sat with the shrimp a lot lately and left them to it.",
    });
  });
});

describe("sitting down to think", () => {
  it("takes a while, wherever Kotako is, and feeds curiosity a little", () => {
    const before = worldAt("pass");
    const set = act(before, { type: "think" }, START);
    const { activity } = set.world.creature;
    const done = advanceWorld(set.world, activity.endsAt ?? START);

    expect(set.result).toStrictEqual({
      ok: true,
      summary: "Sitting and thinking at the Pass.",
    });
    expect((activity.endsAt ?? 0) - START).toBe(THINK_SECONDS * SECOND);
    expect(done.events.map((event) => event.text)).toStrictEqual([
      "Kotako sat and had a long think at the Pass.",
    ]);
    expect(done.world.creature.needs.curiosity).toBeGreaterThan(
      advanceWorld(before, activity.endsAt ?? START).world.creature.needs
        .curiosity
    );
  });

  it("is not done again straight away", () => {
    const done = complete(
      act(worldAt("pass"), { type: "think" }, START).world,
      START
    );

    const soon = act(done.world, { type: "think" }, done.at + MINUTE);

    const later = act(
      done.world,
      { type: "think" },
      done.at + THINK_COOLDOWN_SECONDS * SECOND
    );

    expect(soon.result).toMatchObject({
      ok: false,
      reason: expect.stringContaining("Give it another"),
    });
    expect(later.result.ok).toBeTruthy();
  });

  it("can be done out at a landmark, and leaves Kotako there", () => {
    const set = act(worldOutAt("arch"), { type: "think" }, START);
    const done = complete(set.world, START);

    expect(set.result).toStrictEqual({
      ok: true,
      summary: "Sitting and thinking at the stone arch.",
    });
    expect(done.world.creature.activity.landmark).toBe("arch");
  });
});

describe("looking, talking and waiting", () => {
  it("looks around a place once, then finds nothing new for a while", () => {
    const first = act(worldAt("wreck"), { type: "inspect" }, START);
    expect(first.world.creature.activity.kind).toBe("inspecting");
    const done = complete(first.world, START);
    expect(
      act(done.world, { type: "inspect" }, done.at + SECOND).result.ok
    ).toBeFalsy();
    expect(
      act(
        done.world,
        { type: "inspect" },
        done.at + INSPECT_COOLDOWN_SECONDS * SECOND
      ).result.ok
    ).toBeTruthy();
  });

  it("remembers what Kotako said", () => {
    const { world, events } = act(
      worldAt("pass"),
      { text: "  G'day!  ", type: "say" },
      START
    );

    expect(world.said).toStrictEqual({ at: START, text: "G'day!" });
    expect(events).toMatchObject([
      { kind: "said", text: "Kotako wrote in ink: “G'day!”" },
    ]);
  });

  it("refuses to say nothing, or too much", () => {
    const world = worldAt("pass");
    expect(
      act(world, { text: "   ", type: "say" }, START).result.ok
    ).toBeFalsy();
    const long = "a".repeat(SAY_MAX_LENGTH + 1);
    expect(
      act(world, { text: long, type: "say" }, START).result.ok
    ).toBeFalsy();
  });

  it("waits for a sensible length of time, and can be interrupted", () => {
    const waiting = act(
      worldAt("shallows"),
      { minutes: 5000, type: "wait" },
      START
    ).world;

    expect(waiting.creature.activity).toMatchObject({
      endsAt: START + WAIT_MAX_MINUTES * MINUTE,
      kind: "waiting",
    });

    const moved = act(
      waiting,
      { place: "seep", type: "go_to" },
      START + SECOND
    );

    expect(moved.result.ok).toBeTruthy();
  });
});

describe("wandering off the track", () => {
  it("comes across the landmark near a place, and is told what it is", () => {
    const set = act(worldAt("clams"), { type: "wander" }, START);
    const { activity } = set.world.creature;
    const done = advanceWorld(set.world, activity.endsAt ?? START);
    const [arrived] = done.events;

    expect(set.result).toStrictEqual({
      ok: true,
      summary: "Wandering off the track from the Clam Garden.",
    });
    expect(activity).toMatchObject({ finding: true, kind: "walking" });
    expect(arrived?.text).toBe(
      "Kotako wandered off the track from the Clam Garden and came across the anemone field."
    );
    expect(arrived?.aside).toBe(LANDMARKS.anemones.blurb);
    expect(done.world.creature.activity).toMatchObject({
      kind: "idle",
      landmark: "anemones",
      placeId: "clams",
    });
  });

  it("is a lift to the spirits and to curiosity, the first time", () => {
    const before = worldAt("seep");
    const set = act(before, { type: "wander" }, START);
    const done = complete(set.world, START);

    expect(done.world.found).toStrictEqual(["vents"]);
    expect(done.world.creature.moodBump).toBeGreaterThan(
      before.creature.moodBump
    );
    expect(done.world.creature.needs.curiosity).toBeGreaterThan(
      before.creature.needs.curiosity
    );
  });

  it("comes across no more than one in a day", () => {
    const found = complete(
      act(worldAt("clams"), { type: "wander" }, START).world,
      START
    );

    const later = found.at + MINUTE;

    const elsewhere = {
      ...found.world,
      creature: worldAt("seep", later).creature,
    };

    const today = act(elsewhere, { type: "wander" }, later);
    const tomorrow = act(elsewhere, { type: "wander" }, later + DAY_MS);

    expect(today.world.creature.activity.kind).toBe("wandering");
    expect(today.world.found).toStrictEqual(["anemones"]);
    expect(tomorrow.world.creature.activity).toMatchObject({ finding: true });
    expect(tomorrow.world.found).toStrictEqual(["anemones", "vents"]);
  });

  it("goes back out to one Kotako knows, as often as Kotako likes", () => {
    const known = { ...worldAt("dropoff"), found: ["fan" as const] };
    const set = act(known, { type: "wander" }, START);
    const { activity } = set.world.creature;
    const done = advanceWorld(set.world, activity.endsAt ?? START);

    expect(set.result).toStrictEqual({
      ok: true,
      summary: "Swimming to the great sea fan.",
    });
    expect(activity.finding).toBeUndefined();
    expect(set.world.cooldowns).toStrictEqual(known.cooldowns);
    expect(done.events.map((event) => event.text)).toStrictEqual([
      "Kotako reached the great sea fan.",
    ]);
    expect(done.events[0]?.aside).toBeUndefined();
  });

  it("is a turn about the place where there is nothing to come across", () => {
    const set = act(worldAt("wreck"), { type: "wander" }, START);
    const { activity } = set.world.creature;
    const done = advanceWorld(set.world, activity.endsAt ?? START);
    const [told] = done.events;

    expect(activity.kind).toBe("wandering");
    expect((activity.endsAt ?? 0) - START).toBe(WANDER_SECONDS * SECOND);
    expect(told?.text).toBe("Kotako had a wander round the Wreck.");
    expect(told?.aside).toMatch(/^The wander took in /u);
    expect(done.world.creature.activity.landmark).toBeUndefined();
  });

  it("leaves a while between one turn about a place and the next", () => {
    const done = complete(
      act(worldAt("mooring"), { type: "wander" }, START).world,
      START
    );

    const soon = act(done.world, { type: "wander" }, done.at + MINUTE);

    const later = act(
      done.world,
      { type: "wander" },
      done.at + WANDER_COOLDOWN_SECONDS * SECOND
    );

    expect(soon.result).toMatchObject({
      ok: false,
      reason: expect.stringContaining("Give it another"),
    });
    expect(later.result.ok).toBeTruthy();
  });

  it("stops Kotako wandering off from the same place over and over", () => {
    const { at, outcomes, world } = keepDoing(
      worldAt("wreck"),
      { type: "wander" },
      3,
      WANDER_COOLDOWN_SECONDS * SECOND
    );

    const again = act(world, { type: "wander" }, at);

    expect(outcomes).toStrictEqual([true, true, true]);
    expect(again.result).toStrictEqual({
      ok: false,
      reason:
        "You have wandered off from the Wreck a lot lately. Try something different.",
    });
    expect(again.events.at(-1)).toMatchObject({
      kind: "refused",
      text: "Kotako has wandered off from the Wreck a lot lately and stayed put.",
    });
  });
});

/** Every five minutes of four days, while Kotako is up. */
const WAKING = Array.from(
  { length: (4 * DAY_MS) / (5 * MINUTE) },
  (_, step) => START + step * 5 * MINUTE
).filter((at) => !isSleepTime(at));

/** A waking moment when the tide pools are as asked. */
const poolsWhen = (wanted: (dryMs: number) => boolean): number => {
  const found = WAKING.find((at) => wanted(dryFor("pools", at, SEED)));

  if (found === undefined) {
    throw new Error("The rock pools are never as asked.");
  }

  return found;
};

const HOUR_DRY = 60 * MINUTE;

/** Kotako at the Shallows, knowing of both the things off the track from it. */
const knowingCove = (at: number): World => ({
  ...worldAt("shallows", at),
  found: ["anchor", "pools"],
});

describe("wandering down to the tide pools", () => {
  const low = poolsWhen((dry) => dry > HOUR_DRY);
  const high = poolsWhen((dry) => dry === 0);

  it("comes across them from the Shallows while the tide is out", () => {
    const set = act(worldAt("shallows", low), { type: "wander" }, low);
    const { activity } = set.world.creature;
    const done = advanceWorld(set.world, activity.endsAt ?? low);

    expect(activity).toMatchObject({ finding: true, landmark: "pools" });
    expect(done.events[0]?.text).toBe(
      "Kotako wandered off the track from the Shallows and came across the tide pools."
    );
    expect(done.events[0]?.aside).toBe(LANDMARKS.pools.blurb);
    expect(done.world.found).toStrictEqual(["pools"]);
    expect(done.world.creature.activity).toMatchObject({ landmark: "pools" });
  });

  it("comes across the old anchor while the sea is over them", () => {
    const set = act(worldAt("shallows", high), { type: "wander" }, high);

    expect(set.world.creature.activity).toMatchObject({
      finding: true,
      landmark: "anchor",
    });
    expect(set.world.found).toStrictEqual(["anchor"]);
  });

  it("goes back out to them at low water, and to the boat the rest of the time", () => {
    const out = act(knowingCove(low), { type: "wander" }, low);
    const up = act(knowingCove(high), { type: "wander" }, high);

    expect(out.result).toStrictEqual({
      ok: true,
      summary: "Swimming to the tide pools.",
    });
    expect(out.world.creature.activity.landmark).toBe("pools");
    expect(up.world.creature.activity.landmark).toBe("anchor");
    expect(up.world.creature.activity.finding).toBeUndefined();
  });

  it("does not set off for them with the sea about to come back", () => {
    const closing = poolsWhen((dry) => dry > 0 && dry < 15 * MINUTE);

    // Kotako knows the pools and has come across something already today.
    const world: World = {
      ...worldAt("shallows", closing),
      found: ["pools"],
      foundOn: dayIndex(closing),
    };

    const set = act(world, { type: "wander" }, closing);

    expect(isUncovered("pools", closing, SEED)).toBeTruthy();
    expect(set.world.creature.activity.kind).toBe("wandering");
    expect(set.world.creature.activity.landmark).toBeUndefined();
  });
});

describe("the sea coming back over the tide pools", () => {
  const low = poolsWhen((dry) => dry > HOUR_DRY);
  const high = poolsWhen((dry) => dry === 0);

  it("walks Kotako back up to the Shallows, and says so", () => {
    const turned = turnBack(worldOutAt("pools", high), high);
    const walk = turned?.world.creature.activity;

    const back = advanceWorld(
      turned?.world ?? worldAt("shallows"),
      walk?.endsAt ?? 0
    );

    expect(turned?.events).toStrictEqual([
      {
        at: high,
        kind: "happened",
        text: "The tide came in over the tide pools, and Kotako went back down to the Shallows.",
      },
    ]);
    expect(walk).toMatchObject({
      kind: "walking",
      leaving: "pools",
      route: ["shallows"],
    });
    expect(walk?.endsAt).toBe(
      high + walkDuration({ leaving: "pools", route: ["shallows"] })
    );
    expect(back.world.creature.activity).toMatchObject({
      kind: "idle",
      placeId: "shallows",
    });
    expect(back.world.creature.activity.landmark).toBeUndefined();
  });

  it("leaves Kotako be while the pools are dry, and anywhere else", () => {
    expect(turnBack(worldOutAt("pools", low), low)).toBeNull();
    expect(turnBack(worldOutAt("anchor", high), high)).toBeNull();
    expect(turnBack(worldAt("shallows", high), high)).toBeNull();
  });

  it("lets Kotako finish what it is doing first", () => {
    const out = worldOutAt("pools", high);

    const busy: World = {
      ...out,
      creature: {
        ...out.creature,
        activity: {
          ...out.creature.activity,
          endsAt: high + 2 * MINUTE,
          kind: "inspecting",
        },
      },
    };

    expect(turnBack(busy, high)).toBeNull();
    expect(turnBack(busy, high + 2 * MINUTE)).not.toBeNull();
  });

  it("does not turn round a walk that is already on its way", () => {
    const turned = turnBack(worldOutAt("pools", high), high);

    expect(turned).not.toBeNull();
    expect(turnBack(turned?.world ?? worldAt("shallows"), high)).toBeNull();
  });
});

describe("out at a landmark", () => {
  it("lets Kotako look around, and tells what stands there", () => {
    const set = act(worldOutAt("vents"), { type: "inspect" }, START);
    const { activity } = set.world.creature;
    const done = advanceWorld(set.world, activity.endsAt ?? START);
    const [told] = done.events;

    expect(set.result).toStrictEqual({
      ok: true,
      summary: "Having a good look around the bubble vents.",
    });
    expect(told?.text).toBe("Kotako had a good look around the bubble vents.");
    expect(told?.aside).toMatch(/^There (?:is|are) /u);
    expect(told?.aside).not.toMatch(/frogs|rabbits|birds|fish/iu);
    expect(done.world.creature.activity.landmark).toBe("vents");
  });

  it("keeps a look round there apart from a look round the place", () => {
    const looked = complete(
      act(worldOutAt("vents"), { type: "inspect" }, START).world,
      START
    );

    const back = { ...looked.world, creature: worldAt("seep").creature };

    expect(
      act(looked.world, { type: "inspect" }, looked.at + SECOND).result.ok
    ).toBeFalsy();
    expect(
      act(back, { type: "inspect" }, looked.at + SECOND).result.ok
    ).toBeTruthy();
  });

  it("lets Kotako sit a while and talk, and stay where Kotako is", () => {
    const waited = act(worldOutAt("arch"), { minutes: 5, type: "wait" }, START);

    const said = act(worldOutAt("arch"), { text: "Hm.", type: "say" }, START);

    expect(waited.world.creature.activity).toMatchObject({
      kind: "waiting",
      landmark: "arch",
    });
    expect(complete(waited.world, START).world.creature.activity.landmark).toBe(
      "arch"
    );
    expect(said.result.ok).toBeTruthy();
  });

  it("has nothing to use, nobody to sit with and no further to go", () => {
    const out = worldOutAt("anchor");

    const away: ActionResult = {
      ok: false,
      reason:
        "You are out at the old anchor. That can only be done back at the Shallows.",
    };

    expect(act(out, { type: "use_place" }, START).result).toStrictEqual(away);
    expect(act(out, { type: "watch" }, START).result).toStrictEqual(away);
    expect(act(out, { type: "wander" }, START).result).toMatchObject({
      ok: false,
      reason: expect.stringContaining("no further to go"),
    });
  });

  it("has no computer and no workbench, even beside where they are", () => {
    const beside = (placeId: PlaceId): World => ({
      ...worldAt(placeId),
      creature: {
        ...worldAt(placeId).creature,
        activity: {
          endsAt: null,
          kind: "idle",
          landmark: "coral",
          placeId,
          startedAt: START,
        },
      },
    });

    expect(
      act(beside("mooring"), { topic: "boats", type: "browse" }, START).result
        .ok
    ).toBeFalsy();
    expect(
      act(beside("wreck"), { type: "make", what: "a boat" }, START).result.ok
    ).toBeFalsy();
  });

  it("is out in the open, whatever cover the place has", () => {
    const { activity } = worldOutAt("fan").creature;

    expect(isUnderCover(worldAt("dropoff").creature.activity)).toBeTruthy();
    expect(isUnderCover(activity)).toBeFalsy();
  });

  it("is a walk back to the place it is off the track from", () => {
    const set = act(
      worldOutAt("anemones"),
      { place: "clams", type: "go_to" },
      START
    );

    const { activity } = set.world.creature;
    const done = complete(set.world, START);

    expect(set.result).toStrictEqual({
      ok: true,
      summary: "Swimming to the Clam Garden.",
    });
    expect((activity.endsAt ?? 0) - START).toBe(
      walkDuration({ landmark: "anemones", route: ["clams"] })
    );
    expect(done.world.creature.activity).toStrictEqual({
      endsAt: null,
      kind: "idle",
      placeId: "clams",
      startedAt: done.at,
    });
  });

  it("is a longer walk to anywhere else, back by way of the place", () => {
    const set = act(
      worldOutAt("anemones"),
      { place: "den", type: "go_to" },
      START
    );

    const { activity } = set.world.creature;
    const done = complete(set.world, START);

    expect((activity.endsAt ?? 0) - START).toBeGreaterThan(
      routeDuration(findRoute("clams", "den"))
    );
    expect(done.world.creature.activity).toMatchObject({
      kind: "idle",
      placeId: "den",
    });
    expect(done.world.creature.activity.landmark).toBeUndefined();
  });

  it("is where Kotako walks home from at bedtime, even from beside the bed", () => {
    const bedtime = START + AWAKE_MS;
    const put = putToBed(worldOutAt("coral", bedtime), bedtime);
    const { activity } = put.world.creature;

    expect(activity).toMatchObject({
      kind: "walking",
      leaving: "coral",
      placeId: HOME,
    });
    expect((activity.endsAt ?? 0) - bedtime).toBe(
      walkDuration({ landmark: "coral", route: [HOME] })
    );
  });
});

describe("looking something up", () => {
  const browse = { topic: "why the tide goes out", type: "browse" } as const;

  it("sits Kotako at the old computer for a while, which feeds curiosity", () => {
    const hungry = worldAt("mooring");
    hungry.creature.needs.curiosity = 0.2;
    const { result, world } = act(hungry, browse, START);
    const after = complete(world, START);

    expect(result).toStrictEqual({
      ok: true,
      summary: "Looking something up on the panel at the Mooring.",
    });
    expect(world.creature.activity).toMatchObject({
      endsAt: START + BROWSE_SECONDS * SECOND,
      kind: "browsing",
    });
    expect(after.world.creature.needs.curiosity).toBeCloseTo(0.6);
  });

  it("can only be done where the computer is", () => {
    const { events, result, world } = act(worldAt("wreck"), browse, START);

    expect(result).toStrictEqual({
      ok: false,
      reason:
        "There is nothing to look things up on here. The panel is at the Mooring.",
    });
    expect(events.map((event) => event.kind)).toStrictEqual(["refused"]);
    expect(world.creature.activity.kind).toBe("idle");
  });

  it("needs something to look up, and not too much of it", () => {
    const nothing = act(worldAt("mooring"), { ...browse, topic: "  " }, START);

    const tooMuch = act(
      worldAt("mooring"),
      { ...browse, topic: "tides ".repeat(20) },
      START
    );

    expect(nothing.result.ok).toBeFalsy();
    expect(tooMuch.result).toMatchObject({
      ok: false,
      reason:
        "That is too much to look up at once. Keep it to 80 characters or fewer.",
    });
  });

  it("gives the old computer a long rest between goes", () => {
    const first = complete(act(worldAt("mooring"), browse, START).world, START);

    const soon = act(first.world, browse, first.at + 15 * MINUTE);
    const later = act(first.world, browse, first.at + 60 * MINUTE);

    expect(soon.result).toStrictEqual({
      ok: false,
      reason:
        "The panel is having a rest after last time. Give it another 45 minutes.",
    });
    expect(later.result.ok).toBeTruthy();
  });
});

describe("writing something for X", () => {
  const post = {
    text: "The tide went out and left a crab.",
    type: "post",
  } as const;

  const reply = {
    text: "It was a small one.",
    to: "@sam",
    type: "reply",
  } as const;

  const refused = (text: string) =>
    act(worldAt("mooring"), { ...post, text }, START);

  it("has Kotako stop with the phone for a little while, which is a little company", () => {
    const lonely = worldAt("wreck");
    lonely.creature.needs.company = 0.2;
    const { events, result, world } = act(lonely, post, START);
    const after = complete(world, START);

    expect(result).toStrictEqual({
      ok: true,
      summary: "Writing something on the phone at the Wreck.",
    });
    expect(events).toStrictEqual([]);
    expect(world.creature.activity).toStrictEqual({
      endsAt: START + POST_SECONDS * SECOND,
      kind: "posting",
      placeId: "wreck",
      startedAt: START,
    });
    expect(after.world.creature.needs.company).toBeCloseTo(0.35, 2);
  });

  it("lets an answer be written in the middle of something else, and nothing but an answer", () => {
    const walking = act(
      worldAt("den"),
      { place: "clams", type: "go_to" },
      START
    );

    const soon = START + 10 * SECOND;
    const answered = act(walking.world, reply, soon);
    const posted = act(walking.world, post, soon);

    expect(answered.result).toStrictEqual({
      ok: true,
      summary: "You answered on your phone without leaving off.",
    });
    expect(answered.events).toStrictEqual([]);
    // The walk goes on as it was, and the answer takes no time.
    expect(answered.world.creature.activity).toStrictEqual(
      walking.world.creature.activity
    );
    expect(posted.result.ok).toBeFalsy();
    // What could not be written is refused in the middle of something too.
    expect(
      act(walking.world, { ...reply, to: "" }, soon).result.ok
    ).toBeFalsy();
  });

  it("can be done anywhere, and out at a landmark, where it leaves Kotako", () => {
    for (const place of PLACE_IDS) {
      expect(act(worldAt(place), reply, START).result.ok).toBeTruthy();
    }

    const out = act(worldOutAt("arch"), post, START);
    const done = complete(out.world, START);

    expect(out.result.ok).toBeTruthy();
    expect(out.world.creature.activity.landmark).toBe("arch");
    expect(done.world.creature.activity.landmark).toBe("arch");
  });

  it("may be done again straight away, as far as the world is concerned", () => {
    const first = complete(act(worldAt("mooring"), post, START).world, START);

    expect(act(first.world, post, first.at).result.ok).toBeTruthy();
  });

  it("is written in the logs as what it is, with its words", () => {
    expect(labelAction(post)).toBe('post "The tide went out and left a crab."');
    expect(labelAction(reply)).toBe('reply @sam "It was a small one."');
    expect(labelAction({ ...post, picture: "a crab" })).toBe(
      'post "The tide went out and left a crab." with "a crab"'
    );
  });

  it("is turned away whole if the words could not go out", () => {
    const muddled = refused(" \n ");

    expect(muddled.result).toStrictEqual({
      ok: false,
      reason: "You got your phone out with nothing to write.",
    });
    expect(muddled.events.map((event) => event.text)).toStrictEqual([
      "Kotako got the phone out to write something and got in a muddle.",
    ]);
    expect(muddled.world.creature.activity.kind).toBe("idle");
    expect(refused("x".repeat(281)).result).toStrictEqual({
      ok: false,
      reason:
        "That is too long for one post. Keep it to 280 characters or fewer.",
    });
    expect(refused("More at kotako.world").result).toStrictEqual({
      ok: false,
      reason:
        "A post cannot carry a web address, or anything that looks like one. Leave it out, and put a space after every full stop.",
    });
    expect(refused("Low tide #reef").result).toStrictEqual({
      ok: false,
      reason:
        "A post cannot carry a tag, which is a word with # or $ in front of it. Say it in plain words.",
    });
    expect(refused(`Found this: a1${"b2c3".repeat(8)}`).result).toStrictEqual({
      ok: false,
      reason:
        "A post cannot carry a long run of letters and digits. Leave it out.",
    });
  });

  it("is turned away as an answer if it names nobody who could be answered", () => {
    const { events, result } = act(
      worldAt("mooring"),
      { ...reply, to: "the one who wrote" },
      START
    );

    expect(result).toStrictEqual({
      ok: false,
      reason:
        "There is nobody by that name to answer. Name them as they are named to you.",
    });
    expect(events.map((event) => event.kind)).toStrictEqual(["refused"]);
  });
});

describe("bedtime", () => {
  const bedtime = START + AWAKE_MS;

  it("walks Kotako home, then sleeps until the next waking", () => {
    const walkingHome = putToBed(worldAt("seep", bedtime), bedtime).world;
    expect(walkingHome.creature.activity).toMatchObject({
      kind: "walking",
      route: ["seep", "clams", HOME],
    });

    const arrival = walkingHome.creature.activity.endsAt ?? 0;
    const asleep = putToBed(walkingHome, arrival);
    expect(asleep.world.creature.activity).toStrictEqual({
      endsAt: bedtime + SLEEP_MS,
      kind: "sleeping",
      placeId: HOME,
      startedAt: arrival,
    });
    expect(asleep.events.map((event) => event.kind)).toStrictEqual([
      "arrived",
      "slept",
    ]);
  });

  it("changes nothing when Kotako is already asleep or still busy", () => {
    const asleep = putToBed(worldAt(HOME, bedtime), bedtime).world;
    expect(
      putToBed(asleep, bedtime + MINUTE).world.creature.activity
    ).toStrictEqual(asleep.creature.activity);

    const eating = act(
      worldAt("clams", bedtime),
      { type: "use_place" },
      bedtime
    ).world;

    expect(
      putToBed(eating, bedtime + SECOND).world.creature.activity.kind
    ).toBe("eat");
  });

  it("wakes Kotako half an hour on", () => {
    const asleep = putToBed(worldAt(HOME, bedtime), bedtime).world;
    const { world, events } = advanceWorld(asleep, bedtime + SLEEP_MS);
    expect(world.creature.activity.kind).toBe("idle");
    expect(events).toMatchObject([{ kind: "woke", text: "Kotako woke up." }]);
  });

  it("keeps Kotako in bed for as long as asked, to the first waking after", () => {
    const until = START + 2 * DAY_MS + HOUR;
    const asleep = putToBed(worldAt(HOME, bedtime), bedtime, until).world;

    expect(asleep.creature.activity.endsAt).toBe(
      START + 2 * DAY_MS + WAKE_EVERY_MS
    );
  });

  it("lets Kotako up at once from a long sleep, if it is no time for sleep", () => {
    const midday = START + AWAKE_MS / 2;
    const kept = putToBed(worldAt(HOME, START), START, START + 9 * DAY_MS);
    const { world, events } = rouse(kept.world, midday);

    expect(kept.world.creature.activity.endsAt).toBe(
      START + 9 * DAY_MS + WAKE_EVERY_MS
    );
    expect(world.creature.activity).toMatchObject({
      kind: "idle",
      placeId: HOME,
    });
    expect(events).toStrictEqual([
      { at: midday, kind: "woke", text: "Kotako woke up." },
    ]);
  });

  it("lets Kotako up later, at the first waking after a moment that is given", () => {
    const midday = START + AWAKE_MS / 2;
    const kept = putToBed(worldAt(HOME, START), START, START + 9 * DAY_MS);
    const { world, events } = rouse(kept.world, midday, START + DAY_MS + HOUR);

    expect(world.creature.activity).toMatchObject({
      endsAt: START + DAY_MS + WAKE_EVERY_MS,
      kind: "sleeping",
    });
    expect(events).toStrictEqual([]);
  });

  it("lets a long sleep end with the sleep that is under way", () => {
    const sleeping = bedtime + 10 * MINUTE;
    const kept = putToBed(worldAt(HOME, START), START, START + 9 * DAY_MS);
    const { world, events } = rouse(kept.world, sleeping);

    expect(world.creature.activity).toMatchObject({
      endsAt: bedtime + SLEEP_MS,
      kind: "sleeping",
    });
    expect(events).toStrictEqual([]);
  });

  it("leaves an ordinary sleep, and a Kotako who is up, alone", () => {
    const asleep = putToBed(worldAt(HOME, bedtime), bedtime).world;
    const up = worldAt("shallows", START);

    expect(
      rouse(asleep, bedtime + MINUTE).world.creature.activity
    ).toStrictEqual(asleep.creature.activity);
    expect(rouse(up, START + MINUTE).world.creature.activity).toStrictEqual(
      up.creature.activity
    );
  });

  it("says so when Kotako turns in before bedtime", () => {
    const midday = START + AWAKE_MS / 2;
    const { events } = putToBed(worldAt(HOME, midday), midday, midday + 1);

    expect(events).toMatchObject([
      { kind: "slept", text: "Kotako was worn out and turned in early." },
    ]);
  });
});

describe("making something", () => {
  const make = { type: "make", what: "a kite out of leaves" } as const;

  it("sets Kotako to work at the workbench for a good while", () => {
    const bored = worldAt("wreck");
    bored.creature.needs.curiosity = 0.2;
    const { result, world } = act(bored, make, START);
    const after = advanceWorld(world, START + MAKE_SECONDS * SECOND);

    expect(result).toStrictEqual({
      ok: true,
      summary: "Making something at the workbench in the Wreck.",
    });
    expect(world.creature.activity).toMatchObject({
      endsAt: START + MAKE_SECONDS * SECOND,
      kind: "making",
      rewarding: true,
    });
    expect(after.world.creature.needs.curiosity).toBeCloseTo(0.7);
    expect(after.events.map((event) => event.text)).toContain(
      "Kotako put the tools down at the workbench in the Wreck."
    );
  });

  it("can only be done where the workbench is", () => {
    const { events, result, world } = act(worldAt("mooring"), make, START);

    expect(result).toStrictEqual({
      ok: false,
      reason:
        "There is nothing to make things with here. The workbench is in the Wreck.",
    });
    expect(events.map((event) => event.kind)).toStrictEqual(["refused"]);
    expect(world.creature.activity.kind).toBe("idle");
  });

  it("needs something to make, said in a few words", () => {
    const nothing = act(worldAt("wreck"), { ...make, what: "  " }, START);

    const tooMuch = act(
      worldAt("wreck"),
      { ...make, what: "a kite ".repeat(20) },
      START
    );

    expect(nothing.result.ok).toBeFalsy();
    expect(tooMuch.result).toMatchObject({
      ok: false,
      reason:
        "That is too much to make at once. Say it in 80 characters or fewer.",
    });
  });

  it("has done a day's making with one thing, and keeps another idea for tomorrow", () => {
    const first = complete(act(worldAt("wreck"), make, START).world, START);
    const sameDay = act(first.world, make, START + 10 * 60 * MINUTE);
    const nextDay = act(first.world, make, START + DAY_MS);

    expect(sameDay.result).toStrictEqual({
      ok: false,
      reason: "Today's making is done. This idea will keep until tomorrow.",
    });
    expect(sameDay.events.map((event) => event.text)).toStrictEqual([
      "Kotako came to the workbench with another idea, and kept it for tomorrow.",
    ]);
    expect(nextDay.result.ok).toBeTruthy();
  });

  it("is a different thing from tinkering, which stays as it was", () => {
    const made = complete(act(worldAt("wreck"), make, START).world, START);
    const tinkering = act(made.world, { type: "use_place" }, made.at);

    expect(tinkering.result).toStrictEqual({
      ok: true,
      summary: "Tinkering in the Wreck.",
    });
  });
});

describe("playing with the visiting fish", () => {
  it("takes a few minutes wherever Kotako is, and is good company", () => {
    const lonely = worldAt("clams");
    lonely.creature.needs.company = 0.4;
    const { result, world } = act(lonely, { type: "play_with_fish" }, START);

    expect(result).toStrictEqual({
      ok: true,
      summary: "Playing with the visiting fish at the Clam Garden.",
    });
    expect(world.creature.activity).toMatchObject({
      endsAt: START + FISH_PLAY_SECONDS * SECOND,
      kind: "with_fish",
      rewarding: true,
    });
    expect(complete(world, START).world.creature.needs.company).toBeCloseTo(
      0.65
    );
  });

  it("can be had out at a landmark, and is told afterwards", () => {
    const { world } = act(
      worldOutAt("arch"),
      { type: "play_with_fish" },
      START
    );

    const { events } = advanceWorld(world, START + FISH_PLAY_SECONDS * SECOND);

    expect(world.creature.activity.landmark).toBe("arch");
    expect(events[0]?.text).toMatch(
      /^Kotako played with the visiting fish at /u
    );
  });

  it("is labelled as it is asked for", () => {
    expect(labelAction({ type: "play_with_fish" })).toBe("play_with_fish");
  });
});
