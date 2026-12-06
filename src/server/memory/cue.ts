import { LANDMARKS } from "../../world/landmarks.ts";
import { PLACES } from "../../world/map.ts";
import { tellPikku } from "../../world/world.ts";
import type { Observation, Remembered } from "../mind/observation.ts";
import type { MemoryState } from "./memory.ts";
import { firmest, recall } from "./memory.ts";

/** How many memories one moment may bring to mind. */
const RECALLED_AT_ONCE = 2;

/** How many memories a mind starting afresh is reminded of. */
const KNOWN_AT_ONCE = 6;

/**
 * What is going on, in words a memory might share: where Pikku is, what can
 * be done there, the weather and the latest news. Out at a landmark it is
 * the landmark, where there is nothing to be done.
 */
export const cueOf = (observation: Observation): string =>
  [
    ...(observation.landmark === null
      ? [PLACES[observation.place].name, observation.use.kind]
      : [LANDMARKS[observation.landmark].name]),
    observation.weather,
    ...observation.news.map(tellPikku),
  ].join(". ");

/** What an observation brings to mind, and memory as it is once it has. */
export interface Recollection {
  state: MemoryState;
  remembered: Remembered;
}

export const remember = (
  state: MemoryState,
  observation: Observation
): Recollection => {
  const found = recall(
    state,
    cueOf(observation),
    observation.day,
    RECALLED_AT_ONCE
  );

  return {
    remembered: {
      known: firmest(state, observation.day, KNOWN_AT_ONCE).map(
        (memory) => memory.text
      ),
      recalled: found.memories.map((memory) => memory.text),
    },
    state: found.state,
  };
};
