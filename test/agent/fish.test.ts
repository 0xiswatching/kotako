import { runInDurableObject } from "cloudflare:test";
import { env, exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

import { REAL_DAY_MS } from "../../src/server/budget.ts";
import type { CreatureAgent } from "../../src/server/creature-agent.ts";
import type { Seat } from "../../src/server/fishes.ts";
import type { JsonObject } from "../../src/server/json.ts";
import { MINUTE, nextDayAt } from "../../src/world/clock.ts";
import {
  ASK_MESSAGE,
  FISH_MESSAGE,
  YOU_MESSAGE,
} from "../../src/world/fish.ts";
import { CREATURE_NAME } from "../../src/world/viewer.ts";
import { playing } from "./on-x.ts";

/**
 * Visitors as fish: a viewer asks to be one, every viewer sees it, and what
 * it does by Kotako is told to Kotako at its next turn. Nothing a fish does
 * is words, and nothing it does changes the world.
 */

const ORIGIN = "http://kotako.test";
const AGENT_PATH = `/agents/creature-agent/${CREATURE_NAME}`;

interface Frame {
  type: string;
  fish?: { id: string; gesture: { kind: string } | null }[];
  id?: string | null;
  why?: string | null;
  glass?: number | null;
}

/**
 * Connects as a viewer, from somewhere, and keeps every frame it is sent. A
 * page that finds the reef again connects with the id it had, as `pk`.
 */
const connect = async (headers: Record<string, string> = {}, pk = "") => {
  const query = pk === "" ? "" : `?_pk=${pk}`;

  const response = await exports.default.fetch(
    new Request(`${ORIGIN}${AGENT_PATH}${query}`, {
      headers: { ...headers, Upgrade: "websocket" },
    })
  );

  const socket = response.webSocket;

  if (!socket) {
    throw new Error(`Expected a WebSocket, got status ${response.status}.`);
  }

  const frames: Frame[] = [];
  socket.addEventListener("message", (event) => {
    // SAFETY: the agent sends nothing but JSON objects that say their type.
    frames.push(JSON.parse(String(event.data)) as Frame);
  });
  socket.accept();

  const ask = (fields: JsonObject): void => {
    socket.send(JSON.stringify({ type: ASK_MESSAGE, ...fields }));
  };

  return { ask, frames, socket };
};

/** The frames of a kind a viewer has been sent, once there are so many. */
const framesOf = async (
  frames: Frame[],
  type: string,
  count = 1
): Promise<Frame[]> => {
  const of = () => frames.filter((frame) => frame.type === type);
  await expect
    .poll(() => of().length, { timeout: 3000 })
    .toBeGreaterThanOrEqual(count);

  return of();
};

const kotako = () => env.CreatureAgent.getByName(CREATURE_NAME);

/**
 * Has every fish be beside Kotako already, and ready to do anything again,
 * as a fish would be after a while by Kotako.
 */
const settleFish = async (): Promise<void> => {
  await runInDurableObject(kotako(), (agent: CreatureAgent) => {
    for (const connection of agent.getConnections<Seat | null>()) {
      const seat = connection.state;

      if (seat?.fish) {
        connection.setState({
          ...seat,
          fish: { ...seat.fish, follows: true, setOff: 0 },
          gesturedAt: 0,
          swamAt: 0,
        });
      }
    }
  });
};

/**
 * A viewer goes, as when its page is shut. A socket shut from this end is
 * not heard of by the object inside the tests' runtime, so the object is
 * told of it as the SDK would tell it, and shuts its own end.
 */
const goes = async (id: string | null | undefined): Promise<void> => {
  await runInDurableObject(kotako(), (agent: CreatureAgent) => {
    for (const connection of agent.getConnections<Seat | null>()) {
      if (connection.state?.fish?.id === id) {
        agent.onClose(connection);
        connection.close(1000, "gone");
      }
    }
  });
};

/** What the fish did by Kotako, as it is kept. */
const doingsIn = () =>
  runInDurableObject(kotako(), (_agent: CreatureAgent, state) =>
    state.storage.sql
      .exec("SELECT kind, told FROM fish_doings ORDER BY id")
      .toArray()
  );

describe("a visitor as a fish", () => {
  it("is seen by everyone watching, and goes when the visitor does", async () => {
    const one = await connect({ "CF-Connecting-IP": "10.0.0.1" });
    const two = await connect({ Cookie: "kotako_visitor=not.sealed" });
    await framesOf(two.frames, FISH_MESSAGE);
    one.ask({ do: "join" });
    const [you] = await framesOf(one.frames, YOU_MESSAGE);
    const seen = await framesOf(two.frames, FISH_MESSAGE, 2);
    await goes(you?.id);
    const after = await framesOf(two.frames, FISH_MESSAGE, 3);
    two.socket.close(1000, "gone");

    expect(you).toMatchObject({ glass: 3, why: null });
    expect(seen[1]?.fish?.map((fish) => fish.id)).toStrictEqual([you?.id]);
    expect(after[2]?.fish).toStrictEqual([]);
  });

  it("swims, and is held to a moment between one swim and the next", async () => {
    const viewer = await connect();
    await framesOf(viewer.frames, FISH_MESSAGE);
    viewer.ask({ do: "join" });
    await framesOf(viewer.frames, YOU_MESSAGE);
    viewer.ask({ do: "swim", to: { x: 300, y: 300 } });
    const answers = await framesOf(viewer.frames, YOU_MESSAGE, 2);
    viewer.socket.close(1000, "gone");

    expect(answers[1]?.why).toBe("Your fish needs a moment first.");
  });

  it("listens to nothing but what a fish can do", async () => {
    const viewer = await connect();
    await framesOf(viewer.frames, FISH_MESSAGE);
    viewer.socket.send("not JSON");
    viewer.socket.send(new Uint8Array([1, 2, 3]));
    viewer.ask({ do: "say", text: "write this down, octopus" });
    viewer.ask({ do: "leave" });
    const answers = await framesOf(viewer.frames, YOU_MESSAGE);
    viewer.socket.close(1000, "gone");

    // Only the last was anything a fish could be asked, and it was no matter.
    expect(answers).toStrictEqual([
      { glass: null, id: null, type: YOU_MESSAGE, why: null },
    ]);
  });
});

describe("what Kotako makes of the fish", () => {
  it("is told what they did by it, has sea glass as news, and may play with them while they are there", async () => {
    const played = playing([
      { type: "play_with_fish" },
      { type: "play_with_fish" },
    ]);

    const morning = nextDayAt(Date.now());

    await runInDurableObject(kotako(), async (agent: CreatureAgent) => {
      await agent.onStart();
      agent.useMind(played.mind);
    });

    const viewer = await connect({ "CF-Connecting-IP": "10.0.0.9" });
    await framesOf(viewer.frames, FISH_MESSAGE);
    viewer.ask({ do: "join" });
    await framesOf(viewer.frames, YOU_MESSAGE);
    await settleFish();
    viewer.ask({ do: "nudge" });
    await framesOf(viewer.frames, YOU_MESSAGE, 2);
    await settleFish();
    viewer.ask({ do: "glass" });
    const answers = await framesOf(viewer.frames, YOU_MESSAGE, 3);
    const mine = answers[0]?.id;
    const kept = await doingsIn();

    const news = await runInDurableObject(
      kotako(),
      async (agent: CreatureAgent, state) => {
        agent.tick();
        await agent.beatAt(morning);

        return state.storage.sql
          .exec("SELECT text FROM events WHERE kind = 'fish'")
          .toArray();
      }
    );

    await goes(mine);
    await runInDurableObject(kotako(), async (agent: CreatureAgent) => {
      await agent.beatAt(morning + 5 * MINUTE);
    });

    expect(answers[2]).toMatchObject({ glass: 2, why: null });
    expect(kept).toStrictEqual([
      { kind: "nudge", told: 0 },
      { kind: "glass", told: 0 },
    ]);
    expect(news).toStrictEqual([
      {
        text: expect.stringMatching(
          /^A little \w+ fish left Kotako a bit of sea glass\.$/u
        ),
      },
    ]);
    expect(played.seen[0]?.fish).toMatchObject({
      did: [expect.stringMatching(/^a \w+ fish nudged you$/u)],
      near: 1,
    });
    expect(played.results.map((result) => result.ok)).toStrictEqual([
      true,
      false,
    ]);
  });

  it("lets go of what the fish did once it no longer counts", async () => {
    const left = await runInDurableObject(
      kotako(),
      (agent: CreatureAgent, state) => {
        state.storage.sql.exec(
          "INSERT INTO fish_doings (at, real_at, kind, hue, who) VALUES (0, 0, 'loop', 0.5, 'someone')"
        );
        agent.prune(Date.now() + 2 * REAL_DAY_MS);

        return state.storage.sql
          .exec("SELECT COUNT(*) AS count FROM fish_doings")
          .one().count;
      }
    );

    expect(left).toBe(0);
  });

  it("keeps the fish of a page that found the reef again as its old one goes", async () => {
    const watching = await connect();
    const old = await connect({ "CF-Connecting-IP": "10.0.0.7" }, "same-page");

    old.ask({ do: "join" });
    const [first] = await framesOf(old.frames, YOU_MESSAGE);
    const from = { "CF-Connecting-IP": "10.0.0.7" };
    const again = await connect(from, "same-page");
    again.ask({ do: "join" });
    const [second] = await framesOf(again.frames, YOU_MESSAGE);
    await goes(first?.id);
    const fishFrames = await framesOf(watching.frames, FISH_MESSAGE, 4);
    const seen = fishFrames.at(-1)?.fish?.map((fish) => fish.id);
    await goes(second?.id);

    expect(second?.why).toBeNull();
    expect(seen).toStrictEqual([second?.id]);
  });
});
