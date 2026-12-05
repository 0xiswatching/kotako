import type { AdminPage, HappeningAnswer } from "../world/admin.ts";
import { accessFor } from "./admin.ts";
import { isText, readRecord } from "./json.ts";

/**
 * The requests the admin page makes. Every one of them has to carry the
 * admin secret, and none of them is there at all until a secret is set.
 */

/** The part of Pikku's world these requests use. */
export interface AdminWorld {
  readAdmin: () => Promise<AdminPage | null>;
  pause: () => Promise<AdminPage | null>;
  resume: () => Promise<AdminPage | null>;
  placeEvent: (text: string) => Promise<HappeningAnswer>;
}

const ADMIN_PATH = "/api/admin";

export const isAdminPath = (path: string): boolean =>
  path === ADMIN_PATH || path.startsWith(`${ADMIN_PATH}/`);

/** Nothing here is for anyone else, so nothing here is to be kept. */
const PRIVATE = { "Cache-Control": "no-store" };

const notFound = (): Response =>
  new Response("Not found", { headers: PRIVATE, status: 404 });

const shown = (page: AdminPage | null): Response =>
  page === null ? notFound() : Response.json(page, { headers: PRIVATE });

/** The words a request asks to happen, if it is a request that has any. */
const textOf = async (request: Request): Promise<string> => {
  try {
    const fields = readRecord(await request.text());

    return isText(fields?.text) ? fields.text : "";
  } catch {
    return "";
  }
};

/**
 * Answers a request under the admin path. The world is only looked for once
 * the secret has been checked, so a stranger's request never reaches it.
 */
export const answerAdmin = async (
  request: Request,
  path: string,
  secret: string | undefined,
  find: () => Promise<AdminWorld>
): Promise<Response> => {
  const access = await accessFor(request.headers.get("Authorization"), secret);

  if (access === "off") {
    return notFound();
  }

  if (access === "denied") {
    return new Response("Unauthorized", {
      headers: { ...PRIVATE, "WWW-Authenticate": "Bearer" },
      status: 401,
    });
  }

  const world = await find();

  switch (`${request.method} ${path}`) {
    case `GET ${ADMIN_PATH}`: {
      return shown(await world.readAdmin());
    }

    case `POST ${ADMIN_PATH}/pause`: {
      return shown(await world.pause());
    }

    case `POST ${ADMIN_PATH}/resume`: {
      return shown(await world.resume());
    }

    case `POST ${ADMIN_PATH}/event`: {
      const answer = await world.placeEvent(await textOf(request));

      return Response.json(answer, {
        headers: PRIVATE,
        status: answer.ok ? 200 : 422,
      });
    }

    default: {
      return notFound();
    }
  }
};
