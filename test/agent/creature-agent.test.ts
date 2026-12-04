import { runInDurableObject } from "cloudflare:test";
import { env, exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

import { CREATURE_NAME } from "../../src/server/creature-agent.ts";
import type { CreatureAgent } from "../../src/server/creature-agent.ts";
import { nextWakeAt } from "../../src/world/clock.ts";
import type { ViewerState } from "../../src/world/viewer.ts";

const ORIGIN = "http://pikku.test";
const AGENT_PATH = `/agents/creature-agent/${CREATURE_NAME}`;

const upgrade = (path: string): Promise<Response> =>
  exports.default.fetch(
    new Request(`${ORIGIN}${path}`, { headers: { Upgrade: "websocket" } })
  );

interface Frame {
  type: string;
  state?: ViewerState;
  now?: number;
}

/** Connects as a viewer and collects every frame the server sends. */
const connect = async () => {
  const response = await upgrade(AGENT_PATH);
  const socket = response.webSocket;
  if (!socket) {
    throw new Error(`Expected a WebSocket, got status ${response.status}.`);
  }
  const frames: Frame[] = [];
  socket.addEventListener("message", (event) => {
    frames.push(JSON.parse(String(event.data)) as Frame);
  });
  socket.accept();
  return { frames, socket };
};

const frameOfType = (frames: Frame[], type: string): Promise<Frame> =>
  expect
    .poll(() => frames.find((frame) => frame.type === type), { timeout: 2000 })
    .toBeDefined()
    .then(() => frames.find((frame) => frame.type === type) as Frame);

const pikku = () => env.CreatureAgent.getByName(CREATURE_NAME);

describe("the Worker", () => {
  it("only serves the one Pikku", async () => {
    const response = await upgrade("/agents/creature-agent/someone-else");
    expect(response.status).toBe(404);
  });

  it("serves nothing over plain HTTP", async () => {
    const response = await exports.default.fetch(
      new Request(`${ORIGIN}${AGENT_PATH}`)
    );
    expect(response.status).toBe(404);
  });
});

describe("a viewer", () => {
  it("is sent the world and the time as it connects", async () => {
    const { frames, socket } = await connect();
    const state = await frameOfType(frames, "cf_agent_state");
    const clock = await frameOfType(frames, "pikku:clock");
    socket.close();

    expect(state.state?.creature.activity.placeId).toBe("hollow");
    expect(state.state?.clockScale).toBe(1);
    expect(clock.now).toBeGreaterThan(0);
  });

  it("cannot change anything", async () => {
    const { frames, socket } = await connect();
    const before = await frameOfType(frames, "cf_agent_state");

    socket.send(
      JSON.stringify({
        state: { ...before.state, thought: "A viewer wrote this." },
        type: "cf_agent_state",
      })
    );
    await frameOfType(frames, "cf_agent_state_error");
    socket.close();

    const thought = await runInDurableObject(
      pikku(),
      (agent: CreatureAgent) => agent.state?.thought
    );
    expect(thought).toBeNull();
  });
});

describe("the loop", () => {
  it("gives Pikku a turn when a heartbeat is due", async () => {
    const { frames, socket } = await connect();
    await frameOfType(frames, "cf_agent_state");

    // The start of the next day, when Pikku is sure to be awake.
    const morning = nextWakeAt(Date.now());
    const state = await runInDurableObject(
      pikku(),
      async (agent: CreatureAgent) => {
        await agent.beatAt(morning);
        return agent.state;
      }
    );
    socket.close();

    expect(state?.thought).toBeTypeOf("string");
    expect(state?.creature.activity.kind).not.toBe("idle");
  });

  it("does nothing until the next heartbeat is due", async () => {
    const { frames, socket } = await connect();
    await frameOfType(frames, "cf_agent_state");

    const morning = nextWakeAt(Date.now());
    const [first, second] = await runInDurableObject(
      pikku(),
      async (agent: CreatureAgent) => {
        await agent.beatAt(morning);
        const afterFirst = agent.state;
        await agent.beatAt(morning + 1);
        return [afterFirst, agent.state];
      }
    );
    socket.close();

    expect(second).toStrictEqual(first);
  });
});
