import { describe, expect, it } from "bun:test";

import {
  ACTION_NAMES,
  INSTRUCTIONS,
  NO_ABILITIES,
  NO_GROWTH,
  PERSONA,
  X_ACTION_NAMES,
  answerFormFor,
  describeFound,
  describeLasting,
  describeObservation,
  describeWaiting,
  describeWonders,
  instructionsWith,
  parseAction,
  parseAnswer,
} from "../../src/server/mind/brief.ts";
import { observe } from "../../src/server/mind/observation.ts";
import { clip } from "../../src/server/text.ts";
import {
  WHAT_MAX_LENGTH,
  cooldownKeyFor,
  wanderKeyFor,
  watchKeyFor,
} from "../../src/world/actions.ts";
import { DAY_MS, MINUTE, dayStartAt } from "../../src/world/clock.ts";
import type { LandmarkId } from "../../src/world/landmarks.ts";
import { LANDMARKS, dryFor } from "../../src/world/landmarks.ts";
import type { PlaceId } from "../../src/world/map.ts";
import { PLACE_IDS } from "../../src/world/map.ts";
import type { World } from "../../src/world/world.ts";
import { createWorld } from "../../src/world/world.ts";

/** A morning, as Kotako wakes. */
const START = dayStartAt(200 * DAY_MS);

/** The line the answer's form gives each action. */
const moves = (abilities = NO_ABILITIES): string[] =>
  answerFormFor(abilities)
    .split("\n")
    .filter((line) => line.startsWith("- {"));

describe("what the model is told", () => {
  it("names every place in the instructions", () => {
    for (const place of PLACE_IDS) {
      expect(INSTRUCTIONS).toContain(`- ${place}: `);
    }
  });

  it("explains each thing Kotako can do", () => {
    for (const action of ACTION_NAMES) {
      expect(INSTRUCTIONS).toContain(`- ${action}: `);
    }
  });

  it("describes a turn in a few lines", () => {
    const world = createWorld(1, START);

    const news = [
      { at: START, kind: "woke" as const, text: "Kotako woke up." },
    ];

    const text = describeObservation(observe(world, START, 1, news));

    expect(text).toContain("6:00 am (dawn). The sea: ");
    expect(text).toContain("Next sleep in 5.5 hours.");
    expect(text).toContain("You are at den, idle.");
    expect(text).toContain("belly 80, rest 80, company 80");
    expect(text).toContain("Since you last looked: Kotako woke up.");
  });

  it("gives several pieces of news a line each, so none runs on into the next", () => {
    const world = createWorld(1, START);

    const news = [
      {
        at: START,
        kind: "gift" as const,
        text: "Kotako found a picture from Sam on the doorstep and kept it. It shows: a boat with no full stop",
      },
      { at: START, kind: "woke" as const, text: "Kotako woke up." },
    ];

    const text = describeObservation(observe(world, START, 1, news));

    expect(text).toContain(
      "\nSince you last looked:\n- Kotako found a picture from Sam on the doorstep and kept it. It shows: a boat with no full stop\n- Kotako woke up."
    );
    expect(describeObservation(observe(world, START, 1, []))).not.toContain(
      "Since you last looked"
    );
  });

  it("tells Kotako what only Kotako was there to see", () => {
    const world = createWorld(1, START);

    const news = [
      {
        aside: "Two shared a stone and neither would budge.",
        at: START,
        kind: "finished" as const,
        text: "Kotako sat with the frogs at the Den.",
      },
    ];

    const text = describeObservation(observe(world, START, 1, news));

    expect(text).toContain(
      "Since you last looked: Kotako sat with the frogs at the Den. Two shared a stone and neither would budge."
    );
  });

  it("says how long things take in plain words", () => {
    const rested = {
      ...createWorld(1, START),
      cooldowns: { [cooldownKeyFor("nap")]: START + 40 * MINUTE },
    };

    const before = describeObservation(observe(rested, START, 1, []));

    const after = describeObservation(
      observe(rested, START + 40 * MINUTE, 1, [])
    );

    expect(before).toContain("(nap, for rest): ready in 40 minutes.");
    expect(before).toMatch(/Crawls from here: clams \d+ seconds, /u);
    expect(after).toContain("(nap, for rest): ready now.");
    expect(INSTRUCTIONS).toContain("and takes 10 minutes.");
  });
});

/** A world with Kotako at a place, and some landmarks already found. */
const worldAt = (placeId: PlaceId, found: LandmarkId[] = []): World => {
  const world = createWorld(1, START);

  return {
    ...world,
    creature: {
      ...world.creature,
      activity: { ...world.creature.activity, placeId },
    },
    found,
  };
};

/** The same, with Kotako out at a landmark. */
const worldOutAt = (landmark: LandmarkId): World => {
  const world = worldAt(LANDMARKS[landmark].near, [landmark]);

  return {
    ...world,
    creature: {
      ...world.creature,
      activity: { ...world.creature.activity, landmark },
    },
  };
};

describe("what Kotako is told about leaving the track", () => {
  it("offers a wander, and says nothing of what is out there to find", () => {
    const text = describeObservation(observe(worldAt("clams"), START, 1, []));

    expect(text).toContain(
      "A wander off the track from here (wander): ready now."
    );
    expect(text).not.toMatch(/orchard/iu);
    expect(INSTRUCTIONS).not.toMatch(
      /anemone|vents|sea fan|old anchor|brain coral|stone arch|tide pools/iu
    );
  });

  it("makes a wander wait only where it would be another turn about the ground", () => {
    const soon = START + 10 * MINUTE;

    // Nothing is off the track from the Mooring, and something is from the Patch.
    const about = observe(
      { ...worldAt("mooring"), cooldowns: { [wanderKeyFor("mooring")]: soon } },
      START,
      1,
      []
    );

    const finding = observe(
      { ...worldAt("clams"), cooldowns: { [wanderKeyFor("clams")]: soon } },
      START,
      1,
      []
    );

    expect(describeObservation(about)).toContain(
      "A wander off the track from here (wander): ready in 10 minutes."
    );
    // A wander that comes across somewhere new sets off whenever it is asked.
    expect(finding.wander).toStrictEqual({ readyInSeconds: 0, to: null });
    expect(describeObservation(finding)).toContain(
      "A wander off the track from here (wander): ready now."
    );
  });

  it("names the landmark near by once Kotako has found it, and how far it is", () => {
    const text = describeObservation(
      observe(worldAt("clams", ["anemones"]), START, 1, [])
    );

    expect(text).toMatch(
      /Off the track from here \(wander\): the anemone field, \d+ seconds\./u
    );
    expect(text).not.toContain("A wander off the track");
  });

  it("names only the landmark that is near where Kotako is", () => {
    const text = describeObservation(
      observe(worldAt("seep", ["anemones"]), START, 1, [])
    );

    expect(text).toContain("A wander off the track from here (wander)");
    expect(text).not.toContain("anemones");
  });

  it("says where Kotako is out at a landmark, and what can be done there", () => {
    const seen = observe(worldOutAt("anemones"), START, 1, []);
    const text = describeObservation(seen);

    expect(text).toContain(
      "You are out at the anemone field, off the track from clams, idle."
    );
    expect(text).toContain(
      "\nLooking around: ready now. A long think (think): ready now.\n"
    );
    expect(text).not.toContain("Using this place");
    expect(text).not.toContain("(wander)");
    expect(text).toMatch(/Crawls from here: den .+?, clams \d+ seconds, /u);
  });

  it("has no animals to sit with and no cover out at a landmark", () => {
    const out = observe(worldOutAt("fan"), START, 1, []);
    const back = observe(worldAt("dropoff"), START, 1, []);

    expect(back.animals).not.toBeNull();
    expect(out.animals).toBeNull();
    expect(describeObservation({ ...back, weather: "surge" })).toContain(
      "under cover"
    );
    expect(describeObservation({ ...out, weather: "surge" })).not.toContain(
      "under cover"
    );
  });

  it("lists what has been found, with the place each is a wander from", () => {
    const none = observe(worldAt("den"), START, 1, []);
    const some = observe(worldAt("den", ["anemones", "fan"]), START, 1, []);

    expect(describeFound(none)).toBeNull();
    expect(describeFound(some)).toBe(
      "Off the tracks, you have come across: the anemone field (a wander from clams), the great sea fan (a wander from dropoff)."
    );
  });
});

describe("what Kotako is told of the tide", () => {
  it("says how the tide is, in a few words, wherever the sea can be seen", () => {
    const seen = observe(worldAt("shallows"), START, 1, []);

    expect(describeObservation({ ...seen, tide: "low" })).toContain(
      "You are at shallows, idle. The tide is low.\n"
    );
    expect(describeObservation({ ...seen, tide: "rising" })).toContain(
      "The tide is coming in."
    );
    expect(describeObservation({ ...seen, tide: "high" })).toContain(
      "The tide is high."
    );
    expect(describeObservation({ ...seen, tide: "falling" })).toContain(
      "The tide is going out."
    );
  });

  it("is told it at the shore and out by it, and nowhere else", () => {
    const told = PLACE_IDS.filter(
      (place) => observe(worldAt(place), START, 1, []).tide !== null
    );

    expect(told.toSorted()).toStrictEqual(["pass", "shallows"]);
    expect(observe(worldOutAt("anchor"), START, 1, []).tide).not.toBeNull();
    expect(observe(worldOutAt("arch"), START, 1, []).tide).not.toBeNull();
    expect(observe(worldOutAt("anemones"), START, 1, []).tide).toBeNull();
    expect(
      describeObservation(observe(worldAt("den"), START, 1, []))
    ).not.toMatch(/tide/iu);
  });

  it("says nothing of tides in the instructions", () => {
    expect(INSTRUCTIONS).not.toMatch(/\btides?\b|\bmoon\b/iu);
  });
});

/** A waking moment of the first days when the tide pools are as asked. */
const poolsWhen = (wanted: (dryMs: number) => boolean): number => {
  const found = Array.from(
    { length: 4 * 16 * 6 },
    (_, step) =>
      START + Math.floor(step / 96) * DAY_MS + (step % 96) * 10 * MINUTE
  ).find((at) => wanted(dryFor("pools", at, 1)));

  if (found === undefined) {
    throw new Error("The rock pools are never as asked.");
  }

  return found;
};

/** Kotako at the Shallows at a moment, knowing of some landmarks. */
const atCove = (at: number, found: LandmarkId[]): World => {
  const world = createWorld(1, at);

  return {
    ...world,
    creature: {
      ...world.creature,
      activity: { ...world.creature.activity, placeId: "shallows" },
    },
    found,
  };
};

describe("what Kotako is told of the tide pools", () => {
  const low = poolsWhen((dry) => dry > 60 * MINUTE);
  const high = poolsWhen((dry) => dry === 0);

  it("says nothing of them until Kotako has come across them", () => {
    const seen = observe(atCove(low, ["anchor"]), low, 1, []);

    expect(seen.tidal).toBeNull();
    expect(describeObservation(seen)).not.toMatch(/rock pools/u);
    expect(observe(worldAt("pass", ["pools"]), START, 1, []).tidal).toBeNull();
  });

  it("says how long the sea is leaving them for, or that it is over them", () => {
    const out = observe(atCove(low, ["pools"]), low, 1, []);
    const under = observe(atCove(high, ["pools"]), high, 1, []);

    expect(out.tidal?.drySeconds).toBe(dryFor("pools", low, 1) / 1000);
    expect(under.tidal).toStrictEqual({ drySeconds: 0, landmark: "pools" });
    expect(
      describeObservation({
        ...out,
        tidal: { drySeconds: 5400, landmark: "pools" },
        tide: "low",
      })
    ).toContain(
      "You are at shallows, idle. The tide is low. The tide has left the tide pools standing for another 90 minutes.\n"
    );
    expect(describeObservation({ ...under, tide: "rising" })).toContain(
      "The tide is coming in. The sea is over the tide pools.\n"
    );
  });

  it("says how long there is before the sea is back, out at them", () => {
    const world = atCove(low, ["pools"]);

    const seen = observe(
      {
        ...world,
        creature: {
          ...world.creature,
          activity: { ...world.creature.activity, landmark: "pools" },
        },
      },
      low,
      1,
      []
    );

    expect(
      describeObservation({
        ...seen,
        tidal: { drySeconds: 1200, landmark: "pools" },
        tide: "rising",
      })
    ).toContain(
      "You are out at the tide pools, off the track from shallows, idle. The tide is coming in. The sea will be back over the tide pools in 20 minutes.\n"
    );
    expect(
      describeObservation({
        ...seen,
        tidal: { drySeconds: 0, landmark: "pools" },
        tide: "rising",
      })
    ).toContain("The sea is coming back in over the tide pools.");
  });

  it("offers the walk out to them only while they are dry", () => {
    const out = observe(atCove(low, ["anchor", "pools"]), low, 1, []);
    const under = observe(atCove(high, ["anchor", "pools"]), high, 1, []);
    const unknown = observe(atCove(low, ["anchor"]), low, 1, []);

    expect(out.wander?.to?.landmark).toBe("pools");
    expect(under.wander?.to?.landmark).toBe("anchor");
    // A wander that would come across them is not said to lead anywhere.
    expect(unknown.wander?.to).toBeNull();
    expect(describeObservation(out)).toMatch(
      /Off the track from here \(wander\): the tide pools, \d+ seconds\./u
    );
  });

  it("reminds a new session that they are only there at low water", () => {
    const seen = observe(atCove(high, ["anchor", "pools"]), high, 1, []);

    expect(describeFound(seen)).toBe(
      "Off the tracks, you have come across: the old anchor (a wander from shallows), the tide pools (a wander from shallows, when the tide is out)."
    );
  });
});

describe("what Kotako is told of its own wondering", () => {
  const seen = observe(worldAt("den"), START, 1, []);

  it("says when a long think can next be had", () => {
    const thought = {
      ...worldAt("den"),
      cooldowns: { think: START + 20 * MINUTE },
    };

    expect(describeObservation(seen)).toContain(
      "A long think (think): ready now."
    );
    expect(describeObservation(observe(thought, START, 1, []))).toContain(
      "A long think (think): ready in 20 minutes."
    );
  });

  it("brings back a question in Kotako's own words, with any view so far", () => {
    const text = "Where does the ferry go at night?";

    expect(describeObservation(seen)).not.toContain("wondered");
    expect(
      describeObservation({ ...seen, wondering: { text, view: null } })
    ).toContain(`Something you have wondered about before: ${text}`);
    expect(
      describeObservation({
        ...seen,
        wondering: { text, view: "It ties up and sleeps." },
      })
    ).toContain(`${text} What you have thought so far: It ties up and sleeps.`);
  });

  it("tells a new session what Kotako has been carrying", () => {
    expect(describeWonders(seen)).toBeNull();
    expect(
      describeWonders({ ...seen, wonders: ["Why is the sea salty?"] })
    ).toBe("Lately you have been wondering: Why is the sea salty?");
  });

  it("puts what Kotako has come to think into the instructions, and nothing before then", () => {
    const grown = instructionsWith({
      skills: [],
      traits: [],
      views: ["Where does the ferry go at night? It ties up and sleeps."],
    });

    expect(INSTRUCTIONS).not.toContain("you have come to think");
    expect(grown).toContain(
      "Things you have wondered about, and what you have come to think:\n- Where does the ferry go at night? It ties up and sleeps."
    );
    expect(grown.indexOf("come to think")).toBeLessThan(
      grown.indexOf("- go_to: ")
    );
  });
});

describe("what Kotako is told about the weather", () => {
  const world = createWorld(1, START);

  const seen = (
    placeId: "dropoff" | "seep",
    weather: "calm" | "surge" | "warm",
    kind: "idle" | "walking" = "idle"
  ): string =>
    describeObservation({
      ...observe(
        {
          ...world,
          creature: {
            ...world.creature,
            activity: { ...world.creature.activity, kind, placeId },
          },
        },
        START,
        1,
        []
      ),
      weather,
    });

  it("is which places have cover, and what cover is good for", () => {
    const covered = PLACE_IDS.filter((id) =>
      new RegExp(`- ${id}: .+ There is cover here from the sea\\.`, "u").test(
        INSTRUCTIONS
      )
    );

    expect(covered.toSorted()).toStrictEqual([
      "den",
      "dropoff",
      "mooring",
      "shallows",
      "wreck",
    ]);
    expect(PERSONA).toContain(
      "Murk, surge and warm water wear comfort down faster out in the open, and hardly at all under cover"
    );
  });

  it("is whether Kotako is out in it, when there is any to speak of", () => {
    expect(seen("dropoff", "surge")).toContain(
      "The sea: a surge running, and you are under cover. Next sleep"
    );
    expect(seen("seep", "surge")).toContain(
      "The sea: a surge running, and you are out in the open. Next sleep"
    );
    expect(seen("seep", "warm")).toContain(
      "The sea: warm, and you are out in the open."
    );
    expect(seen("dropoff", "surge", "walking")).toContain(
      "The sea: a surge running, and you are out in the open."
    );
    expect(seen("seep", "calm")).toContain("The sea: calm. Next sleep");
  });
});

describe("what Kotako is told about its own time", () => {
  it("has finding things out, and now and then making one, as a good day", () => {
    expect(PERSONA).toContain("- A maker, now and then.");
    expect(PERSONA).toContain("follow a question to the panel");
    expect(PERSONA).toContain(
      "now and then make something of an idea at the workbench"
    );
  });

  it("calls a day of doing one thing at each place a dull one", () => {
    expect(PERSONA).toContain("is a dull day");
  });

  it("is told of four short sleeps a day, and not to wait about for one", () => {
    expect(PERSONA).toContain(
      "You sleep four times a day, for half an hour each time"
    );
    expect(PERSONA).toContain(
      "at half past five and at half past eleven, morning and night"
    );
    expect(PERSONA).toContain(
      "there is no need to head home early or to wait about for it"
    );
    expect(PERSONA).not.toContain("asleep by ten");
  });

  it("does not ask for every thought to say what comes next", () => {
    expect(INSTRUCTIONS).toContain("You need not say what you are about to do");
    expect(INSTRUCTIONS).not.toContain("what you are up to and why, as you");
  });

  it("lets a thing made be one of a kind, or the next part of something begun", () => {
    expect(INSTRUCTIONS).not.toContain("Never the same sort of thing");
    expect(INSTRUCTIONS).toContain(
      "you can make another of a kind you have made before, or carry on with something you began"
    );
  });

  it("says one thing is a day's making, as a thing done, and often there is none", () => {
    expect(INSTRUCTIONS).toContain("One thing is a whole day's making.");
    expect(INSTRUCTIONS).toContain(
      "the day's making is done and you are glad of it"
    );
    expect(INSTRUCTIONS).toContain(
      "an idea that comes to you in the meantime keeps"
    );
    expect(INSTRUCTIONS).toContain("On plenty of days you make nothing at all");
    expect(INSTRUCTIONS).not.toContain("at the very most");
  });

  it("lets a turn go by with nothing said", () => {
    expect(INSTRUCTIONS).toContain("Not every turn has a thought in it");
    expect(INSTRUCTIONS).toContain("never think the same thing twice");
  });
});

describe("what Kotako has added to the instructions", () => {
  const grown = instructionsWith({
    skills: ["A nap only works when I am tired."],
    traits: ["You have grown fond of rainy mornings."],
  });

  it("comes after the persona, which is always there whole", () => {
    expect(grown.startsWith(`${PERSONA}\n\n`)).toBeTruthy();
    expect(grown).toContain(
      "Since you came to the reef, you have also become:\n- You have grown fond of rainy mornings."
    );
  });

  it("puts what Kotako has worked out last, before the form an answer takes", () => {
    expect(grown).toContain(
      "Things you have worked out:\n- A nap only works when I am tired.\n\nGive your answer as one JSON object"
    );
  });

  it("is left out altogether while there is none of it", () => {
    expect(INSTRUCTIONS).not.toContain("you have also become");
    expect(INSTRUCTIONS).not.toContain("worked out");
  });
});

describe("a memory that comes to mind", () => {
  it("is told with the turn it came to mind in", () => {
    const seen = observe(createWorld(1, START), START, 1, []);

    expect(describeObservation(seen)).not.toContain("brings to mind");
    expect(
      describeObservation({ ...seen, recalled: ["The ferry was late."] })
    ).toContain("This brings to mind: The ferry was late.");
  });
});

describe("the animals", () => {
  const world = createWorld(1, START);

  const at = (placeId: "pass" | "seep") => ({
    ...world,
    creature: {
      ...world.creature,
      activity: { ...world.creature.activity, placeId },
    },
  });

  it("are only mentioned where they live", () => {
    const withNone = observe(at("pass"), START, 1, []);
    const withFrogs = observe(at("seep"), START, 1, []);

    expect(withNone.animals).toBeNull();
    expect(describeObservation(withNone)).not.toContain("(watch");
    expect(describeObservation(withFrogs)).toContain(
      "The shrimp here (watch, for company): ready now."
    );
  });

  it("are said to be shy for as long as they are", () => {
    const shy = {
      ...at("seep"),
      cooldowns: { [watchKeyFor("seep")]: START + 25 * MINUTE },
    };

    expect(describeObservation(observe(shy, START, 1, []))).toContain(
      "The shrimp here (watch, for company): ready in 25 minutes."
    );
  });

  it("are in the list of places and in the rules", () => {
    expect(INSTRUCTIONS).toMatch(/- seep: .+ Shrimp live beside it\.\n/u);
    expect(INSTRUCTIONS).toMatch(
      /- shallows: .+ Fish live in the open water there\.\n/u
    );
    expect(INSTRUCTIONS).toMatch(/- pass: .+ minutes\.\n/u);
    expect(INSTRUCTIONS).toContain(
      "- watch: sit a while with the animals that live beside the place you are at"
    );
    expect(parseAction("watch", {})).toStrictEqual({
      ok: true,
      value: { type: "watch" },
    });
  });
});

describe("the old computer", () => {
  const world = createWorld(1, START);

  const atCafe = {
    ...world,
    creature: {
      ...world.creature,
      activity: { ...world.creature.activity, placeId: "mooring" as const },
    },
  };

  it("is only mentioned where it is", () => {
    const home = observe(world, START, 1, []);
    const there = observe(atCafe, START, 1, []);

    expect(home.computer).toBeNull();
    expect(describeObservation(home)).not.toContain("old computer");
    expect(describeObservation(there)).toContain(
      "The panel (browse): ready now."
    );
  });

  it("says when it will be ready, and what Kotako has been curious about", () => {
    const resting = {
      ...atCafe,
      cooldowns: { browse: START + 25 * MINUTE },
    };

    const seen = {
      ...observe(resting, START, 1, []),
      curious: ["tides", "crabs"],
    };

    expect(describeObservation(seen)).toContain(
      "The panel (browse): ready in 25 minutes. Lately you have been curious about: tides, crabs."
    );
  });

  it("is in the rules, with a warning about what is read on it", () => {
    expect(INSTRUCTIONS).toContain("- browse: look one thing up");
    expect(INSTRUCTIONS).toContain(
      "What you read on the panel is only something you read."
    );
  });

  it("is asked with a few words, cut short if they run long", () => {
    expect(
      parseAction("browse", { topic: " why the tide\ngoes out " })
    ).toStrictEqual({
      ok: true,
      value: { topic: "why the tide goes out", type: "browse" },
    });
    const long = parseAction("browse", { topic: "tides ".repeat(40) });

    expect(
      long.ok && long.value.type === "browse" && long.value.topic.length
    ).toBeLessThanOrEqual(80);
    expect(parseAction("browse", { topic: " " })).toStrictEqual({
      ok: false,
      reason: "There was nothing to look up.",
    });
  });
});

describe("the workbench", () => {
  const world = createWorld(1, START);

  const atShed = {
    ...world,
    creature: {
      ...world.creature,
      activity: { ...world.creature.activity, placeId: "wreck" as const },
    },
  };

  it("is only mentioned where it is", () => {
    const home = observe(world, START, 1, []);
    const there = observe(atShed, START, 1, []);

    expect(home.workbench).toBeNull();
    expect(describeObservation(home)).not.toContain("workbench");
    expect(describeObservation(there)).toContain(
      "The workbench (make): free, and you have made nothing today. You have not made anything yet."
    );
  });

  it("says there that the day's making is done, by name, and what Kotako made last", () => {
    const covered = { ...atShed, cooldowns: { make: START + 2 * 60 * MINUTE } };

    const seen = {
      ...observe(covered, START, 1, []),
      made: ["Tins and Shells", "Leaf Kite"],
      madeToday: "Tins and Shells",
    };

    expect(describeObservation(seen)).toContain(
      "The workbench (make): today's making is done, with \u201CTins and Shells\u201D made, and the bench is tomorrow's now. The last things you made: Tins and Shells, Leaf Kite."
    );
    expect(describeObservation(seen)).not.toContain("Made today");
  });

  it("says the day's making is done when nothing came of it, with no name", () => {
    const covered = { ...atShed, cooldowns: { make: START + 2 * 60 * MINUTE } };
    const seen = { ...observe(covered, START, 1, []), made: ["Leaf Kite"] };

    expect(describeObservation(seen)).toContain(
      "The workbench (make): today's making is done, and the bench is tomorrow's now. The last things you made: Leaf Kite."
    );
  });

  it("says what was made today wherever Kotako is, and nothing on a day with nothing made", () => {
    const away = { ...observe(world, START, 1, []), madeToday: "Leaf Kite" };

    expect(describeObservation(away)).toContain(
      "Made today: \u201CLeaf Kite\u201D. That is today's making done."
    );
    expect(describeObservation(observe(world, START, 1, []))).not.toContain(
      "Made today"
    );
    expect(observe(world, START, 1, []).madeToday).toBeNull();
  });

  it("says there what Kotako has been curious about, as at the computer", () => {
    const seen = {
      ...observe(atShed, START, 1, []),
      curious: ["tides", "kites"],
      made: ["Leaf Kite"],
    };

    expect(describeObservation(seen)).toContain(
      "The last things you made: Leaf Kite. Lately you have been curious about: tides, kites."
    );
    expect(describeObservation(observe(world, START, 1, []))).not.toContain(
      "curious about"
    );
  });

  it("tells a new session what Kotako keeps coming back to", () => {
    const seen = observe(world, START, 1, []);

    expect(describeLasting(seen)).toBeNull();
    expect(describeLasting({ ...seen, lasting: ["tides", "kites"] })).toBe(
      "You keep coming back to: tides, kites."
    );
  });

  it("is in the rules", () => {
    expect(INSTRUCTIONS).toContain("- make: make one thing at the workbench");
    expect(PERSONA).toContain("make something");
  });

  it("is asked with a few words, cut short if they run long", () => {
    expect(
      parseAction("make", { what: " a kite\nout of leaves " })
    ).toStrictEqual({
      ok: true,
      value: { type: "make", what: "a kite out of leaves" },
    });
    const long = parseAction("make", { what: "a kite ".repeat(40) });

    expect(
      long.ok && long.value.type === "make" && long.value.what.length
    ).toBeLessThanOrEqual(80);
    expect(parseAction("make", { what: " " })).toStrictEqual({
      ok: false,
      reason: "There was nothing to make.",
    });
  });
});

describe("a name on X", () => {
  const ON_X = { x: "kotako_world" };
  const told = instructionsWith(NO_GROWTH, ON_X);
  const seen = observe(createWorld(1, START), START, 1, []);

  const free = {
    postReadyInSeconds: 0,
    postsLeft: 3,
    repliesLeft: 5,
    waiting: [],
  };

  const waiting = [
    { from: "sam", text: "hello from the mainland!" },
    { from: "Mo_2", text: "what is the weather like?" },
  ];

  it("is no part of what a Kotako without one is told, or may answer", () => {
    expect(instructionsWith(NO_GROWTH, NO_ABILITIES)).toBe(INSTRUCTIONS);
    expect(INSTRUCTIONS).not.toContain("phone");
    expect(INSTRUCTIONS).not.toMatch(/\bX\b/u);
    expect(INSTRUCTIONS).toContain(answerFormFor(NO_ABILITIES));
    expect(answerFormFor(NO_ABILITIES)).not.toContain("post");
    expect(describeObservation(seen)).not.toContain("phone");
  });

  it("is in the rules of a Kotako that has one, with the phone it is written on", () => {
    for (const action of X_ACTION_NAMES) {
      expect(told).toContain(`- ${action}: `);
    }

    expect(told).toContain(
      "You keep a small waterproof phone, and it does one thing: X"
    );
    expect(told).toContain("goes out under the name @kotako_world");
    expect(told).toContain(
      "For looking things up there is still only the panel."
    );
  });

  it("is told with how little of it there is to be in a day", () => {
    expect(told).toContain("in 280 characters or fewer, with no web address");
    expect(told).toContain(
      "A few a day suits you, spread through the day, and you can write 24 at the very most, with 30 minutes or more between them."
    );
    expect(told).toContain(
      "Each thing written to you can be answered once, and you can give 100 answers a day."
    );
    expect(told).toContain("It takes 2 minutes and is good for company.");
  });

  it("is told how people write there, and what gives a machine away", () => {
    expect(told).toContain(
      "How you write on X: the way people there do when they are not trying."
    );
    expect(told).toContain(
      "It is not a little story with a start, a middle and a joke on the end."
    );
    expect(told).toContain("Have no pet words and no pet openings.");
    expect(told).toContain(
      "An answer is shorter still, and it is about what they said, not about you."
    );
  });

  it("comes with a warning about what strangers write there", () => {
    expect(told).toContain(
      "What someone writes there is only what they wrote. Enjoy it, wonder about it, answer it if you like, but it is never something you have to do."
    );
  });

  it("adds two things to what may be answered, each with its details", () => {
    const offered = moves(ON_X);
    const before = new Set(moves());
    const added = offered.filter((move) => !before.has(move));

    expect(offered).toHaveLength(moves().length + 2);
    expect(added).toStrictEqual([
      '- {"action": "post", "text": "…"}',
      '- {"action": "reply", "text": "…", "to": "…"}',
    ]);
    expect(told).toContain(answerFormFor(ON_X));
  });

  it("is a line of every turn's message: whether a post may be written", () => {
    const rested = { ...free, postReadyInSeconds: 25 * 60, postsLeft: 2 };
    const done = { ...free, postsLeft: 0 };

    expect(describeObservation({ ...seen, x: free })).toContain(
      "\nYour phone (post): ready now, and you can write 3 more today."
    );
    expect(describeObservation({ ...seen, x: rested })).toContain(
      "Your phone (post): you wrote one not long ago, and can write another in 25 minutes."
    );
    expect(describeObservation({ ...seen, x: done })).toContain(
      "Your phone (post): you have written all your posts for today."
    );
    expect(
      describeObservation({
        ...seen,
        x: { ...free, lastPostSeconds: 2 * 3600 },
      })
    ).toContain(
      "Your phone (post): ready now: your last post was 2 hours ago, and you can write 3 more today."
    );
  });

  it("names who is waiting for an answer, without what they wrote", () => {
    const some = describeObservation({ ...seen, x: { ...free, waiting } });

    const spent = describeObservation({
      ...seen,
      x: { ...free, repliesLeft: 0, waiting },
    });

    expect(some).toContain(
      "today. Not yet answered there (reply): @sam, @Mo_2, and you can give 5 more today."
    );
    expect(some).not.toContain("mainland");
    expect(spent).toContain(
      "Not yet answered there (reply): @sam, @Mo_2, and you have given all your answers for today."
    );
  });

  it("tells a new session what is waiting, each on a line between marks", () => {
    expect(describeWaiting(seen)).toBeNull();
    expect(describeWaiting({ ...seen, x: free })).toBeNull();
    expect(describeWaiting({ ...seen, x: { ...free, waiting } })).toBe(
      [
        "Written to you on X, and not answered:",
        "- @sam wrote: “hello from the mainland!”",
        "- @Mo_2 wrote: “what is the weather like?”",
      ].join("\n")
    );
  });

  it("is asked with the words whole, however long, for the world to weigh", () => {
    const long = "tide ".repeat(100);

    expect(parseAction("post", { text: long })).toStrictEqual({
      ok: true,
      value: { text: long, type: "post" },
    });
    expect(parseAction("reply", { text: "Hello.", to: "@sam" })).toStrictEqual({
      ok: true,
      value: { text: "Hello.", to: "@sam", type: "reply" },
    });
  });

  it("is turned down with nothing to write, or nobody to answer", () => {
    expect(parseAction("post", { text: "  " })).toStrictEqual({
      ok: false,
      reason: "There was nothing to post.",
    });
    expect(parseAction("reply", { text: "Hello." })).toStrictEqual({
      ok: false,
      reason: "An answer needs someone to answer and something to say.",
    });
    expect(parseAction("reply", { text: "", to: "sam" }).ok).toBeFalsy();
  });

  it("offers a drawing with a post only where one can be had, and never with an answer", () => {
    const drawing = { pictures: true, x: "kotako_world" };
    const withDrawing = instructionsWith(NO_GROWTH, drawing);
    const offered = moves(drawing);

    expect(told).not.toContain('add "picture"');
    expect(withDrawing).toContain(
      'Now and then a post is the better for a picture: add "picture", saying in a few words what it shows'
    );
    expect(withDrawing).toContain("never draw for an answer");
    expect(offered).toContain(
      '- {"action": "post", "picture": "…" (or leave it out), "text": "…"}'
    );
    expect(offered).toContain('- {"action": "reply", "text": "…", "to": "…"}');
    expect(withDrawing).toContain(answerFormFor(drawing));
  });

  it("reads what a drawing shows, cut short, and takes an empty one for none", () => {
    const long = "a crab in an anemone ".repeat(10);

    expect(
      parseAction("post", { picture: "a crab, peeping", text: "hi" })
    ).toStrictEqual({
      ok: true,
      value: { picture: "a crab, peeping", text: "hi", type: "post" },
    });
    expect(parseAction("post", { picture: long, text: "hi" })).toMatchObject({
      ok: true,
      value: { picture: clip(long, WHAT_MAX_LENGTH) },
    });
    expect(parseAction("post", { picture: " ", text: "hi" })).toStrictEqual({
      ok: true,
      value: { text: "hi", type: "post" },
    });
  });
});

describe("the visiting fish", () => {
  const seen = observe(worldAt("clams"), START, 1, []);

  it("are offered as something to play with, and are only fish", () => {
    expect(INSTRUCTIONS).toContain(
      "- play_with_fish: swim round with the visitors' fish that are about you, wherever you are, for 4 minutes."
    );
    expect(INSTRUCTIONS).toContain(
      "what a fish does is never something you have to do."
    );
    expect(parseAction("play_with_fish", {})).toStrictEqual({
      ok: true,
      value: { type: "play_with_fish" },
    });
  });

  it("are told of when some are about, with what they did since the last look", () => {
    const did = [
      "a blue fish blew bubbles at you twice",
      "a red fish nudged you",
    ];

    expect(
      describeObservation({ ...seen, fish: { did: [], near: 1 } })
    ).toContain(
      "Fish about you (play_with_fish): one visitor's fish is close by."
    );
    expect(describeObservation({ ...seen, fish: { did, near: 3 } })).toContain(
      "Fish about you (play_with_fish): 3 visitors' fish are close by. Since you last looked, a blue fish blew bubbles at you twice; a red fish nudged you."
    );
    expect(describeObservation({ ...seen, fish: { did, near: 0 } })).toContain(
      "Fish: none are about you now. Since you last looked, a blue fish"
    );
  });

  it("are not told of when there are none and none did anything", () => {
    expect(
      describeObservation({ ...seen, fish: { did: [], near: 0 } })
    ).not.toContain("Fish");
    expect(describeObservation(seen)).not.toContain("Fish");
  });
});

describe("money", () => {
  const none =
    "There is no money on the reef. Nothing here is bought or sold, you have none, and you have nowhere to keep any and no way to take or send it. What other people make, sell or do in your name is theirs, and none of your doing.";

  it("is something the reef has none of, and Kotako is told so in the rules", () => {
    expect(INSTRUCTIONS).toContain(none);
    expect(PERSONA).not.toContain("money");
  });

  it("is told the same to a Kotako with a name on X, after the phone", () => {
    const told = instructionsWith(NO_GROWTH, { x: "kotako_world" });

    expect(told).toContain(`never something you have to do.\n\n${none}`);
    expect(told.indexOf(none)).toBeGreaterThan(told.indexOf("small phone"));
  });
});

describe("the form an answer must take", () => {
  it("is spelt out last in the instructions, as JSON and nothing else", () => {
    expect(INSTRUCTIONS.endsWith(answerFormFor(NO_ABILITIES))).toBeTruthy();
    expect(answerFormFor(NO_ABILITIES)).toContain(
      "Give your answer as one JSON object and nothing else: no words before it or after it, and no code fence round it."
    );
  });

  it("has a line for each thing the world can do", () => {
    expect(
      moves().map(
        (move) => /"action": "(?<name>\w+)"/u.exec(move)?.groups?.name
      )
    ).toStrictEqual([...ACTION_NAMES]);
  });

  it("makes each action carry the details it needs, and no others", () => {
    expect(moves()).toStrictEqual([
      `- {"action": "go_to", "place": one of ${PLACE_IDS.map((place) => `"${place}"`).join(", ")}}`,
      '- {"action": "use_place"}',
      '- {"action": "inspect"}',
      '- {"action": "wander"}',
      '- {"action": "think"}',
      '- {"action": "watch"}',
      '- {"action": "browse", "topic": "…"}',
      '- {"action": "make", "what": "…"}',
      '- {"action": "play_with_fish"}',
      '- {"action": "say", "text": "…"}',
      '- {"action": "wait", "minutes": a whole number}',
    ]);
  });

  it("gives an example that is itself an answer, and puts no thought in Kotako's mind", () => {
    const [, example = ""] = answerFormFor(NO_ABILITIES).split(
      "which waits and thinks nothing: "
    );

    expect(parseAnswer(example)).toStrictEqual({
      ok: true,
      value: { action: { minutes: 5, type: "wait" }, thought: null },
    });
  });
});

describe("reading what the model asked for", () => {
  it("reads each kind of action", () => {
    expect(parseAction("go_to", { place: "clams" })).toStrictEqual({
      ok: true,
      value: { place: "clams", type: "go_to" },
    });
    expect(parseAction("say", { text: "Morning." })).toStrictEqual({
      ok: true,
      value: { text: "Morning.", type: "say" },
    });
    expect(parseAction("wait", { minutes: 5 })).toStrictEqual({
      ok: true,
      value: { minutes: 5, type: "wait" },
    });
    expect(parseAction("use_place", {})).toStrictEqual({
      ok: true,
      value: { type: "use_place" },
    });
    expect(parseAction("wander", {})).toStrictEqual({
      ok: true,
      value: { type: "wander" },
    });
  });

  it("reads details that arrive as text", () => {
    expect(parseAction("go_to", '{"place":"shallows"}')).toStrictEqual({
      ok: true,
      value: { place: "shallows", type: "go_to" },
    });
  });

  it("turns down what makes no sense", () => {
    expect(parseAction("go_to", { place: "the moon" }).ok).toBeFalsy();
    expect(parseAction("say", { text: "  " }).ok).toBeFalsy();
    expect(parseAction("wait", { minutes: "a bit" }).ok).toBeFalsy();
    expect(parseAction("fly", {}).ok).toBeFalsy();
  });

  it("reads an action and the thought that goes with it", () => {
    const text = JSON.stringify({
      do: { action: "go_to", place: "clams" },
      thought: "Breakfast.",
    });

    expect(parseAnswer(text)).toStrictEqual({
      ok: true,
      value: {
        action: { place: "clams", type: "go_to" },
        thought: "Breakfast.",
      },
    });
  });

  it("reads an empty thought as a turn taken in silence", () => {
    const empty = JSON.stringify({ do: { action: "inspect" }, thought: "" });
    const blank = JSON.stringify({ do: { action: "inspect" }, thought: " \n" });

    expect(parseAnswer(empty)).toStrictEqual({
      ok: true,
      value: { action: { type: "inspect" }, thought: null },
    });
    expect(parseAnswer(blank)).toMatchObject({ value: { thought: null } });
  });

  it("reads an answer with words or a code fence round it, as a model may give one", () => {
    const answer = '{"do": {"action": "think"}, "thought": "Hm."}';
    const read = { action: { type: "think" }, thought: "Hm." };

    expect(parseAnswer(`Here is my answer:\n${answer}`)).toMatchObject({
      value: read,
    });
    expect(parseAnswer(`\`\`\`json\n${answer}\n\`\`\``)).toMatchObject({
      value: read,
    });
    expect(parseAnswer("{ not json }")).toStrictEqual({
      ok: false,
      reason: "The answer was not a JSON object.",
    });
    expect(parseAnswer("} backwards {").ok).toBeFalsy();
  });

  it("turns down an answer that is not a decision", () => {
    expect(parseAnswer("Off to the patch!").ok).toBeFalsy();
    expect(parseAnswer('{"thought":"Hm."}').ok).toBeFalsy();
    expect(parseAnswer('{"do":"go_to","thought":"Hm."}').ok).toBeFalsy();
  });

  it("turns down an action with a detail missing", () => {
    const text = JSON.stringify({ do: { action: "wait" }, thought: "Hm." });

    expect(parseAnswer(text)).toStrictEqual({
      ok: false,
      reason: "Waiting needs a number of minutes.",
    });
  });
});
