import { handle } from "@astrojs/cloudflare/handler";

import world from "./index.ts";
import { isWorlds } from "./paths.ts";

export { CreatureAgent } from "./creature-agent.ts";

/**
 * The Worker as it is deployed: the world, and beside it the part of the
 * site that is worked out when it is asked for. Nearly all of the site is
 * plain files, but the docs' assistant and the docs' search are answered by
 * code, which Blume builds and Astro's adapter runs.
 *
 * A build of the site takes this file as the Worker's entry. In development
 * and in the tests the world runs alone, from `index.ts`.
 */
export default {
  fetch: async (request, env, context) =>
    isWorlds(new URL(request.url).pathname)
      ? await world.fetch(request, env)
      : await handle(request, env, context),
} satisfies ExportedHandler<Env>;
