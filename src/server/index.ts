import { getAgentByName, routeAgentRequest } from "agents";

import { CREATURE_NAME } from "../world/viewer.ts";

export { CreatureAgent } from "./creature-agent.ts";

const notFound = (): Response => new Response("Not found", { status: 404 });

/** A page's worth of data, which changes too slowly to need asking for often. */
const page = (data: unknown): Response =>
  data === null
    ? notFound()
    : Response.json(data, {
        headers: { "Cache-Control": "public, max-age=5" },
      });

/**
 * Answers the pages beside the map, which only ever read. Anything else under
 * `/api/` is not there.
 */
const read = async (url: URL, env: Env): Promise<Response> => {
  const pikku = await getAgentByName(env.CreatureAgent, CREATURE_NAME, {
    locationHint: "enam",
  });
  switch (url.pathname) {
    case "/api/diary": {
      const day = Number(url.searchParams.get("day"));
      return page(
        await pikku.readDiary(Number.isInteger(day) && day > 0 ? day : null)
      );
    }
    case "/api/brain": {
      return page(await pikku.readBrain());
    }
    case "/api/memories": {
      return page(await pikku.readMemories());
    }
    default: {
      return notFound();
    }
  }
};

export default {
  fetch: async (request, env) => {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) {
      return request.method === "GET" ? await read(url, env) : notFound();
    }

    const response = await routeAgentRequest(request, env, {
      // Pikku's mind runs in the United States, so the world should too. This
      // is a hint, and only counts the first time the object is created.
      locationHint: "enam",
      // There is exactly one Pikku. Without this check, a request for any
      // other name would start a second world that never stops running.
      onBeforeConnect: (_request, route) =>
        route.name === CREATURE_NAME ? undefined : notFound(),
      // Viewers connect over a WebSocket. Nothing else is served this way.
      onBeforeRequest: notFound,
    });
    return response ?? notFound();
  },
} satisfies ExportedHandler<Env>;
