import type { BufferGeometry } from "three";

import { furnish } from "./furnishings.ts";
import type { Ground } from "./ground.ts";
import { buildJetty } from "./jetty.ts";
import { toGeometry } from "./kit.ts";
import type { Vec } from "./kit.ts";
import { buildMilkBar } from "./milk-bar.ts";
import { plant } from "./planting.ts";
import { layStone } from "./shoreline.ts";
import { createSite } from "./site.ts";
import { buildWorkshop } from "./workshop.ts";

/** Everything that stands on the island, ready to draw. */
export interface Scenery {
  /** All that is matte: stone, timber, tiles and leaves. */
  solid: BufferGeometry;
  /** The glass of the lamps and the windows, which glows after dark. */
  glass: BufferGeometry;
  /** Where each lamp hangs. */
  lamps: readonly Vec[];
}

export const buildScenery = (ground: Ground): Scenery => {
  const site = createSite(ground);
  layStone(site);
  plant(site);
  buildJetty(site);
  buildWorkshop(site);
  buildMilkBar(site);
  furnish(site);
  return {
    glass: toGeometry(site.glass),
    lamps: site.lamps,
    solid: toGeometry(site.solid),
  };
};
