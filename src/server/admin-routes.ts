import type {
  AdminGifts,
  AdminPage,
  GiftRemoval,
  HappeningAnswer,
  TestTold,
  XConnect,
} from "../world/admin.ts";
import { ADMIN_GIFTS_MOST, ADMIN_GIFTS_SHOWN } from "../world/admin.ts";
import { accessFor } from "./admin.ts";
import { isText, readRecord } from "./json.ts";

/**
 * The requests an admin makes, from the admin page or from the command
 * line. Every one of them has to carry the admin secret, and none of them
 * is there at all until a secret is set.
 */

/** The part of Pikku's world these requests use. */
export interface AdminWorld {
  readAdmin: () => Promise<AdminPage | null>;
  pause: () => Promise<AdminPage | null>;
  resume: () => Promise<AdminPage | null>;
  placeEvent: (text: string) => Promise<HappeningAnswer>;
  listGifts: (limit: number) => Promise<AdminGifts>;
  removeGift: (id: string) => Promise<GiftRemoval>;
  testAlert: () => Promise<TestTold>;
  connectX: (origin: string) => Promise<XConnect>;
  disconnectX: () => Promise<AdminPage | null>;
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

/** One field of a request's JSON, if it has it and it is text. */
const fieldOf = async (request: Request, field: string): Promise<string> => {
  try {
    const value = readRecord(await request.text())?.[field];

    return isText(value) ? value : "";
  } catch {
    return "";
  }
};

/** How many gifts a request asks to be shown: a whole number, within reason. */
const limitOf = (request: Request): number => {
  const asked = Number(new URL(request.url).searchParams.get("limit"));

  return Number.isInteger(asked) && asked > 0
    ? Math.min(asked, ADMIN_GIFTS_MOST)
    : ADMIN_GIFTS_SHOWN;
};

/** Why a gift could not be removed, as a status. */
const REMOVAL_STATUS = { refused: 409, removed: 409, unknown: 404 } as const;

/**
 * Why a test line could not be sent, as a status: there is nowhere set to
 * send it, or the address that is set would not take it.
 */
const UNTOLD_STATUS = { off: 409, unsent: 502 } as const;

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
      const answer = await world.placeEvent(await fieldOf(request, "text"));

      return Response.json(answer, {
        headers: PRIVATE,
        status: answer.ok ? 200 : 422,
      });
    }

    case `GET ${ADMIN_PATH}/gifts`: {
      return Response.json(await world.listGifts(limitOf(request)), {
        headers: PRIVATE,
      });
    }

    case `POST ${ADMIN_PATH}/gifts/remove`: {
      const answer = await world.removeGift(await fieldOf(request, "id"));

      return Response.json(answer, {
        headers: PRIVATE,
        status: answer.ok ? 200 : REMOVAL_STATUS[answer.why],
      });
    }

    case `POST ${ADMIN_PATH}/alert`: {
      const answer = await world.testAlert();

      return Response.json(answer, {
        headers: PRIVATE,
        status: answer.ok ? 200 : UNTOLD_STATUS[answer.why],
      });
    }

    case `POST ${ADMIN_PATH}/x/connect`: {
      // X sends the browser back to the address this was asked at.
      const answer = await world.connectX(new URL(request.url).origin);

      return Response.json(answer, {
        headers: PRIVATE,
        status: answer.ok ? 200 : 409,
      });
    }

    case `POST ${ADMIN_PATH}/x/disconnect`: {
      return shown(await world.disconnectX());
    }

    default: {
      return notFound();
    }
  }
};
