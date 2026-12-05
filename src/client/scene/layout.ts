import type { ActivityKind } from "../../world/activities.ts";
import type { PlaceId, Point } from "../../world/map.ts";
import { PLACES } from "../../world/map.ts";
import { NEST, PATCH, POOL, onJetty } from "./island.ts";

/**
 * Where things stand on the island, on the world's flat map: the buildings,
 * and the spot Pikku steps over to for each thing Pikku does. The world only
 * knows which place Pikku is at; this is the staging on top of it.
 */

export interface Building {
  /** Its middle, on the map. */
  at: Point;
  /** The way its front looks, as a direction on the map. */
  front: Point;
  /** How wide it is across the front, and how deep, in map units. */
  width: number;
  depth: number;
}

const towards = (from: Point, to: Point): Point => {
  const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
  return { x: (to.x - from.x) / length, y: (to.y - from.y) / length };
};

const SHED_AT: Point = { x: 733, y: 258 };
const SHOP_AT: Point = { x: 800, y: 398 };

/** The workshop at the Shed, open at the front, which looks at the place. */
export const SHED: Building = {
  at: SHED_AT,
  depth: 22,
  front: towards(SHED_AT, PLACES.shed),
  width: 32,
};

/** The Milk Bar, whose door and awning look at the place. */
export const SHOP: Building = {
  at: SHOP_AT,
  depth: 25,
  front: towards(SHOP_AT, PLACES["milk-bar"]),
  width: 38,
};

/**
 * A point given from a building's middle: `forward` out of its front and
 * `across` to the right of someone standing in it looking out.
 */
export const fromBuilding = (
  building: Building,
  forward: number,
  across: number
): Point => ({
  x: building.at.x + building.front.x * forward - building.front.y * across,
  y: building.at.y + building.front.y * forward + building.front.x * across,
});

/** The post with the flag on it, up at the Lookout. */
export const FLAG_AT: Point = { x: 612, y: 108 };

/** Where the ferry ties up, alongside the far end of the jetty. */
export const FERRY_BERTH: Point = onJetty(86, -17);
/**
 * Where the ferry comes in from, far out and off to one side: the way
 * straight out from the jetty has an islet in it.
 */
export const FERRY_OFFING: Point = onJetty(1900, 500);
/**
 * What the ferry steers by, straight out from its berth. It comes round
 * towards this, so that it is in line with the jetty by the time it ties up.
 */
export const FERRY_LINE_UP: Point = onJetty(226, -17);

/** Where a paper boat drifts about, on the water beside the jetty. */
export const PAPER_BOAT_AT: Point = onJetty(38, 27);

export interface Stand {
  /** Where Pikku stands. */
  at: Point;
  /** What Pikku looks at from there. */
  facing: Point;
}

/** The radio on the Milk Bar's counter. */
export const RADIO_AT: Point = fromBuilding(SHOP, SHOP.depth / 2 + 1, -10);
/** The old computer under the lean-to at the side of the Milk Bar. */
export const COMPUTER_AT: Point = fromBuilding(SHOP, 3, SHOP.width / 2 + 5);
/** The workbench in the Shed, which Pikku stands at the end of. */
export const BENCH_AT: Point = fromBuilding(SHED, 2, 6.5);

const SHED_SPOT: Stand = {
  at: fromBuilding(SHED, 2, -1),
  facing: BENCH_AT,
};

/** The spot each thing Pikku does happens at, where it is not the place. */
export const SPOTS: Readonly<Partial<Record<ActivityKind, Stand>>> = {
  browsing: {
    at: fromBuilding(SHOP, 3, SHOP.width / 2 + 12),
    facing: COMPUTER_AT,
  },
  drink: { at: { x: 508, y: 405 }, facing: POOL },
  eat: { at: { x: 386, y: 207 }, facing: PATCH },
  gaze: { at: { x: 594, y: 114 }, facing: { x: 720, y: 96 } },
  greet: { at: onJetty(72, 0), facing: onJetty(72, -17) },
  listen: {
    at: fromBuilding(SHOP, SHOP.depth / 2 + 9, -10),
    facing: RADIO_AT,
  },
  making: SHED_SPOT,
  nap: { at: { x: NEST.x, y: NEST.y + 2 }, facing: PLACES.hollow },
  paddle: { at: { x: 300, y: 590 }, facing: { x: 300, y: 700 } },
  sleeping: { at: { x: NEST.x, y: NEST.y + 2 }, facing: PLACES.hollow },
  tinker: SHED_SPOT,
};

/**
 * What Pikku looks at when standing at a place with nothing in particular
 * to do: the thing the place is for.
 */
export const OUTLOOK: Readonly<Record<PlaceId, Point>> = {
  cove: { x: 300, y: 700 },
  hollow: NEST,
  jetty: { x: 800, y: 647 },
  lookout: FLAG_AT,
  "milk-bar": SHOP_AT,
  patch: PATCH,
  shed: SHED_AT,
  soak: POOL,
};

/** How far from a place the things visitors leave there lie, on the map. */
const GIFT_STEP: Point = { x: 9, y: -9 };

/** Where the things visitors leave lie, at each place. */
export const GIFTS_AT: Readonly<Record<PlaceId, Point>> = {
  cove: { x: PLACES.cove.x + GIFT_STEP.x, y: PLACES.cove.y + GIFT_STEP.y },
  hollow: {
    x: PLACES.hollow.x + GIFT_STEP.x,
    y: PLACES.hollow.y + GIFT_STEP.y,
  },
  jetty: { x: PLACES.jetty.x - 12, y: PLACES.jetty.y - 4 },
  lookout: { x: PLACES.lookout.x + 2, y: PLACES.lookout.y + 9 },
  "milk-bar": {
    x: PLACES["milk-bar"].x + GIFT_STEP.x,
    y: PLACES["milk-bar"].y + GIFT_STEP.y,
  },
  patch: { x: PLACES.patch.x + GIFT_STEP.x, y: PLACES.patch.y + GIFT_STEP.y },
  shed: { x: PLACES.shed.x + 2, y: PLACES.shed.y + 11 },
  soak: { x: PLACES.soak.x + GIFT_STEP.x, y: PLACES.soak.y + GIFT_STEP.y },
};
