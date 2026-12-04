import type { Action, ActionResult } from "../../world/actions.ts";
import type { Observation } from "./observation.ts";

/** One request from the mind to do something, with an ID unique to the call. */
export interface ActionCall {
  id: string;
  action: Action;
}

/** Asks the world to carry out an action. The world may refuse. */
export type Act = (call: ActionCall) => ActionResult | Promise<ActionResult>;

export interface Turn {
  /** Why Pikku did what Pikku did, in a few of Pikku's own words. */
  thought: string | null;
}

/**
 * Pikku's brain. Once per heartbeat it is shown an observation, may act once,
 * and says what it was thinking. The world knows nothing about how a mind
 * decides, so one mind can be swapped for another.
 */
export interface Mind {
  takeTurn: (observation: Observation, act: Act) => Promise<Turn>;
}
