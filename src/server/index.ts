import { routeAgentRequest } from "agents";

import { CREATURE_NAME } from "./creature-agent.ts";

export { CreatureAgent } from "./creature-agent.ts";

const notFound = (): Response => new Response("Not found", { status: 404 });

export default {
  fetch: async (request, env) => {
    const response = await routeAgentRequest(request, env, {
      // Pikku's mind runs in the United States, so the world should too. This
      // is a hint, and only counts the first time the object is created.
      locationHint: "enam",
      // There is exactly one Pikku. Without this check, a request for any
      // other name would start a second world that never stops running.
      onBeforeConnect: (_request, route) =>
        route.name === CREATURE_NAME ? undefined : notFound(),
      // Viewers connect over a WebSocket. Nothing is served over plain HTTP.
      onBeforeRequest: notFound,
    });
    return response ?? notFound();
  },
} satisfies ExportedHandler<Env>;
