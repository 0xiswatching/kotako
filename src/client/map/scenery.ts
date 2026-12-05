import type { Point } from "../../world/map.ts";
import {
  MAP_HEIGHT,
  MAP_WIDTH,
  PLACES,
  PLACE_IDS,
  TRACK_LINES,
} from "../../world/map.ts";
import { createRandom } from "../../world/random.ts";
import {
  distanceToLine,
  isInOval,
  isInside,
  roundedLoop,
} from "../scene/shapes.ts";

/**
 * The island as it looks in daylight, with nothing moving. It is painted once
 * and kept, then the things that change are painted over it every frame.
 *
 * Everything is in map units: the map is 1000 wide and 680 tall.
 */

type Context = CanvasRenderingContext2D;

const TAU = Math.PI * 2;

const SEA = "#62B4CB";
const SHALLOWS_FAR = "#7CC5D6";
const SHALLOWS_NEAR = "#9BD7E0";
const SAND = "#F0DFB4";
const SAND_WET = "#E2CD9A";
const GRASS = "#A9D08F";
const GRASS_DARK = "#93C07B";
const GRASS_LIGHT = "#BADB9F";
const HILL = ["#B6DA9D", "#C4E2AB", "#D2EABB"] as const;
const TRACK = "#EBDCB3";
const TRACK_EDGE = "#D6C28E";
const TREE = "#5F9F6F";
const TREE_DARK = "#4C895C";
const TREE_LIGHT = "#79B688";
const POOL = "#6DB9D6";
const POOL_LIGHT = "#A5D8E7";
const POOL_RIM = "#CDBB8A";
const REED = "#5C8C4C";
const LEAF = "#7CC562";
const LEAF_DARK = "#5FA94B";
const NEST = "#D2BE92";
const NEST_RIM = "#B9A377";
const WOOD = "#B58E5E";
const WOOD_DARK = "#8C6A41";
const TIN = "#C8D1D7";
const TIN_LINE = "#AEBAC2";
const TIN_ROOF = "#93A6B2";
const TIN_ROOF_LINE = "#7F93A0";
const SHOP_WALL = "#F6ECDC";
const SHOP_RED = "#D9705C";
const SHOP_RED_DARK = "#BF5B49";
const SHOP_CREAM = "#FBF6EA";
const SHOP_DOOR = "#4F7285";
const SHED_DOOR = "#6B5846";
const GLASS = "#BFE0EA";
const GLASS_FRAME = "#8FA9B4";
const LANTERN = "#F6D27A";
const SHADE = "rgba(40, 70, 50, 0.18)";
const FLOWERS = ["#FFFFFF", "#FBE48A", "#F6B8C4"] as const;

/** The corners the shoreline is rounded off inside, going clockwise. */
const SHORE_CORNERS: readonly Point[] = [
  { x: 140, y: 195 },
  { x: 275, y: 118 },
  { x: 415, y: 92 },
  { x: 525, y: 36 },
  { x: 655, y: 38 },
  { x: 770, y: 100 },
  { x: 850, y: 215 },
  { x: 884, y: 345 },
  { x: 904, y: 470 },
  { x: 896, y: 578 },
  { x: 806, y: 632 },
  { x: 640, y: 646 },
  { x: 482, y: 644 },
  { x: 396, y: 630 },
  { x: 352, y: 584 },
  { x: 300, y: 568 },
  { x: 248, y: 584 },
  { x: 204, y: 630 },
  { x: 136, y: 596 },
  { x: 94, y: 470 },
  { x: 88, y: 345 },
  { x: 102, y: 255 },
];

/** Where the land meets the sea. */
export const SHORE: readonly Point[] = roundedLoop(SHORE_CORNERS);

/** How far the sand reaches in from the shore. */
const BEACH = 28;

interface Oval extends Point {
  radiusX: number;
  radiusY: number;
}

const HILL_TOP: Oval = { radiusX: 96, radiusY: 60, x: 590, y: 132 };
const POOL_AT: Oval = { radiusX: 33, radiusY: 18, x: 512, y: 424 };
const PATCH_AT: Oval = { radiusX: 36, radiusY: 18, x: 372, y: 188 };
const NEST_AT: Oval = { radiusX: 21, radiusY: 10, x: 198, y: 297 };
const COVE_SAND: Oval = { radiusX: 84, radiusY: 44, x: 300, y: 540 };

/** Where the jetty leaves the shore, and the angle it heads out to sea at. */
const JETTY_FROM: Point = { x: 862, y: 578 };
const JETTY_ANGLE = Math.atan2(35, 34);
const JETTY_LENGTH = 96;
const JETTY_HALF_WIDTH = 8;

/** A point given along and across the jetty, as a point on the map. */
const onJetty = (along: number, across: number): Point => ({
  x:
    JETTY_FROM.x +
    along * Math.cos(JETTY_ANGLE) -
    across * Math.sin(JETTY_ANGLE),
  y:
    JETTY_FROM.y +
    along * Math.sin(JETTY_ANGLE) +
    across * Math.cos(JETTY_ANGLE),
});

const LANTERN_FOOT = onJetty(JETTY_LENGTH - 6, -JETTY_HALF_WIDTH);
const LANTERN_HEIGHT = 20;

interface Rect extends Point {
  width: number;
  height: number;
}

const SHED_WINDOW: Rect = { height: 10, width: 14, x: 748, y: 247 };
const SHOP_WINDOWS: readonly Rect[] = [
  { height: 11, width: 16, x: 784, y: 394 },
  { height: 11, width: 15, x: 825, y: 394 },
];

/** Windows that are lit after dark. */
export const WINDOWS: readonly Rect[] = [SHED_WINDOW, ...SHOP_WINDOWS];

export interface Lamp extends Point {
  /** How far its light reaches. */
  reach: number;
}

/** Everything that throws light after dark. */
export const LAMPS: readonly Lamp[] = [
  { reach: 46, x: 755, y: 254 },
  { reach: 52, x: 792, y: 402 },
  { reach: 52, x: 832, y: 402 },
  { reach: 64, x: LANTERN_FOOT.x, y: LANTERN_FOOT.y - LANTERN_HEIGHT },
];

/** Where the ferry ties up, beside the end of the jetty. */
export const FERRY_BERTH: Point = onJetty(JETTY_LENGTH - 16, -48);

/** Where the radio's music drifts out of the Milk Bar. */
export const RADIO_AT: Point = { x: 792, y: 386 };

const oval = (
  ctx: Context,
  x: number,
  y: number,
  radiusX: number,
  radiusY: number,
  colour: string,
  rotation = 0
): void => {
  ctx.beginPath();
  ctx.ellipse(x, y, radiusX, radiusY, rotation, 0, TAU);
  ctx.fillStyle = colour;
  ctx.fill();
};

const rect = (ctx: Context, box: Rect, colour: string): void => {
  ctx.fillStyle = colour;
  ctx.fillRect(box.x, box.y, box.width, box.height);
};

const trace = (ctx: Context, points: readonly Point[], closed = false) => {
  ctx.beginPath();
  for (const [index, point] of points.entries()) {
    if (index === 0) {
      ctx.moveTo(point.x, point.y);
    } else {
      ctx.lineTo(point.x, point.y);
    }
  }
  if (closed) {
    ctx.closePath();
  }
};

const line = (
  ctx: Context,
  from: Point,
  to: Point,
  colour: string,
  width: number
): void => {
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(to.x, to.y);
  ctx.strokeStyle = colour;
  ctx.lineWidth = width;
  ctx.stroke();
};

/** Whether a point is on the grass, at least `margin` in from the sand. */
const isOnGrass = (point: Point, margin = 0): boolean =>
  isInside(SHORE, point) &&
  distanceToLine(SHORE, point, true) > BEACH + margin &&
  !isInOval(point, COVE_SAND, COVE_SAND.radiusX + margin, COVE_SAND.radiusY);

const nearestTrack = (point: Point): number =>
  Math.min(...TRACK_LINES.map((track) => distanceToLine(track.points, point)));

const nearestPlace = (point: Point): number =>
  Math.min(
    ...PLACE_IDS.map((id) =>
      Math.hypot(PLACES[id].x - point.x, PLACES[id].y - point.y)
    )
  );

/** Parts of the island that are kept clear of trees. */
const CLEARINGS: readonly Oval[] = [
  { ...HILL_TOP, radiusX: 106, radiusY: 68 },
  { ...POOL_AT, radiusX: 52, radiusY: 34 },
  { ...PATCH_AT, radiusX: 54, radiusY: 32 },
  { ...NEST_AT, radiusX: 42, radiusY: 26 },
  { radiusX: 48, radiusY: 40, x: 744, y: 244 },
  { radiusX: 54, radiusY: 44, x: 812, y: 390 },
  { radiusX: 36, radiusY: 30, x: 866, y: 584 },
];

interface Tree extends Point {
  radius: number;
}

/** The tea-trees that shelter the Hollow. */
const HOLLOW_TREES: readonly Tree[] = [
  { radius: 20, x: 168, y: 270 },
  { radius: 23, x: 197, y: 254 },
  { radius: 16, x: 148, y: 298 },
  { radius: 14, x: 226, y: 246 },
  { radius: 15, x: 164, y: 324 },
];

/** A fixed seed, so the island looks the same on every visit. */
const SCENERY_SEED = 20_261_203;

const TREE_TRIES = 520;
const MAX_TREES = 46;

const scatterTrees = (random: () => number): Tree[] => {
  const trees: Tree[] = [...HOLLOW_TREES];
  for (let attempt = 0; attempt < TREE_TRIES; attempt += 1) {
    const tree: Tree = {
      radius: 9 + random() * 8,
      x: random() * MAP_WIDTH,
      y: random() * MAP_HEIGHT,
    };
    const fits =
      isOnGrass(tree, tree.radius * 0.6) &&
      nearestTrack(tree) > tree.radius + 13 &&
      nearestPlace(tree) > tree.radius + 34 &&
      !CLEARINGS.some((clearing) =>
        isInOval(tree, clearing, clearing.radiusX, clearing.radiusY)
      ) &&
      trees.every(
        (other) =>
          Math.hypot(other.x - tree.x, other.y - tree.y) >
          (other.radius + tree.radius) * 0.85
      );
    if (fits) {
      trees.push(tree);
    }
    if (trees.length >= MAX_TREES + HOLLOW_TREES.length) {
      break;
    }
  }
  return trees.toSorted((a, b) => a.y - b.y);
};

const paintSea = (ctx: Context): void => {
  ctx.fillStyle = SEA;
  ctx.fillRect(0, 0, MAP_WIDTH, MAP_HEIGHT);

  ctx.lineJoin = "round";
  trace(ctx, SHORE, true);
  ctx.strokeStyle = SHALLOWS_FAR;
  ctx.lineWidth = 120;
  ctx.stroke();
  ctx.strokeStyle = SHALLOWS_NEAR;
  ctx.lineWidth = 62;
  ctx.stroke();
};

const paintLand = (ctx: Context): void => {
  trace(ctx, SHORE, true);
  ctx.fillStyle = GRASS;
  ctx.fill();

  // Clipping to the land keeps the sand, which is a thick line drawn along
  // the shore, from spilling into the sea.
  ctx.save();
  ctx.clip();
  ctx.lineJoin = "round";
  ctx.strokeStyle = SAND;
  ctx.lineWidth = BEACH * 2;
  ctx.stroke();
  oval(
    ctx,
    COVE_SAND.x,
    COVE_SAND.y,
    COVE_SAND.radiusX,
    COVE_SAND.radiusY,
    SAND
  );
  trace(ctx, SHORE, true);
  ctx.strokeStyle = SAND_WET;
  ctx.lineWidth = 9;
  ctx.stroke();
  ctx.restore();
};

const GRASS_TUFTS = 260;
const GRASS_PATCHES = 34;
const FLOWER_COUNT = 70;

const paintGrass = (ctx: Context, random: () => number): void => {
  const somewhere = (): Point => ({
    x: random() * MAP_WIDTH,
    y: random() * MAP_HEIGHT,
  });

  for (let index = 0; index < GRASS_PATCHES; index += 1) {
    const at = somewhere();
    const shade = random() < 0.5 ? GRASS_LIGHT : GRASS_DARK;
    if (isOnGrass(at, 26)) {
      ctx.globalAlpha = 0.45;
      oval(ctx, at.x, at.y, 20 + random() * 26, 9 + random() * 10, shade);
      ctx.globalAlpha = 1;
    }
  }

  ctx.lineCap = "round";
  for (let index = 0; index < GRASS_TUFTS; index += 1) {
    const at = somewhere();
    if (isOnGrass(at, 4)) {
      line(ctx, at, { x: at.x - 1.5, y: at.y - 4 }, GRASS_DARK, 1.3);
      line(
        ctx,
        { x: at.x + 3, y: at.y },
        { x: at.x + 4, y: at.y - 3.4 },
        GRASS_DARK,
        1.3
      );
    }
  }

  for (let index = 0; index < FLOWER_COUNT; index += 1) {
    const at = somewhere();
    const colour = FLOWERS[Math.floor(random() * FLOWERS.length)] ?? "#FFFFFF";
    if (isOnGrass(at, 6) && nearestTrack(at) > 9) {
      oval(ctx, at.x, at.y, 1.5, 1.5, colour);
    }
  }
};

const paintHill = (ctx: Context): void => {
  for (const [index, colour] of HILL.entries()) {
    const shrink = 1 - index * 0.3;
    oval(
      ctx,
      HILL_TOP.x,
      HILL_TOP.y - index * 5,
      HILL_TOP.radiusX * shrink,
      HILL_TOP.radiusY * shrink,
      colour
    );
  }
};

const paintTracks = (ctx: Context): void => {
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const [colour, width] of [
    [TRACK_EDGE, 12],
    [TRACK, 8],
  ] as const) {
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    for (const track of TRACK_LINES) {
      trace(ctx, track.points);
      ctx.stroke();
    }
  }
  for (const id of PLACE_IDS) {
    const place = PLACES[id];
    oval(ctx, place.x, place.y, 15, 10, TRACK_EDGE);
    oval(ctx, place.x, place.y, 13, 8.5, TRACK);
  }
};

const paintPool = (ctx: Context): void => {
  const { x, y, radiusX, radiusY } = POOL_AT;
  oval(ctx, x, y, radiusX + 5, radiusY + 4, POOL_RIM);
  oval(ctx, x, y, radiusX, radiusY, POOL);
  oval(ctx, x - 7, y - 4, radiusX * 0.5, radiusY * 0.4, POOL_LIGHT);

  ctx.lineCap = "round";
  for (const [reedX, reedY] of [
    [x - 36, y - 2],
    [x - 31, y + 7],
    [x - 26, y + 13],
    [x + 35, y],
    [x + 30, y + 9],
  ] as const) {
    line(
      ctx,
      { x: reedX, y: reedY },
      { x: reedX - 1, y: reedY - 10 },
      REED,
      1.8
    );
    line(
      ctx,
      { x: reedX + 3, y: reedY },
      { x: reedX + 5, y: reedY - 8 },
      REED,
      1.8
    );
  }
};

const LEAVES = 22;

const paintLeafyPatch = (ctx: Context, random: () => number): void => {
  const { x, y, radiusX, radiusY } = PATCH_AT;
  ctx.globalAlpha = 0.55;
  oval(ctx, x, y + 2, radiusX + 6, radiusY + 5, GRASS_DARK);
  ctx.globalAlpha = 1;
  for (let index = 0; index < LEAVES; index += 1) {
    const angle = random() * TAU;
    const reach = Math.sqrt(random());
    oval(
      ctx,
      x + Math.cos(angle) * radiusX * reach,
      y + Math.sin(angle) * radiusY * reach,
      6.5,
      3.4,
      index % 3 === 0 ? LEAF_DARK : LEAF,
      random() * Math.PI
    );
  }
};

const paintNest = (ctx: Context): void => {
  const { x, y, radiusX, radiusY } = NEST_AT;
  oval(ctx, x, y + 1, radiusX + 5, radiusY + 3, NEST_RIM);
  oval(ctx, x, y, radiusX, radiusY, NEST);
};

const PLANK_GAP = 8;

const paintJetty = (ctx: Context): void => {
  ctx.save();
  ctx.translate(JETTY_FROM.x, JETTY_FROM.y);
  ctx.rotate(JETTY_ANGLE);
  ctx.fillStyle = WOOD;
  ctx.fillRect(0, -JETTY_HALF_WIDTH, JETTY_LENGTH, JETTY_HALF_WIDTH * 2);
  for (let along = PLANK_GAP; along < JETTY_LENGTH; along += PLANK_GAP) {
    line(
      ctx,
      { x: along, y: -JETTY_HALF_WIDTH },
      { x: along, y: JETTY_HALF_WIDTH },
      WOOD_DARK,
      0.8
    );
  }
  for (const along of [10, 52, JETTY_LENGTH - 4]) {
    oval(ctx, along, -JETTY_HALF_WIDTH - 1, 2.8, 2.8, WOOD_DARK);
    oval(ctx, along, JETTY_HALF_WIDTH + 1, 2.8, 2.8, WOOD_DARK);
  }
  ctx.restore();

  const top = { x: LANTERN_FOOT.x, y: LANTERN_FOOT.y - LANTERN_HEIGHT };
  ctx.lineCap = "round";
  line(ctx, LANTERN_FOOT, top, WOOD_DARK, 2.2);
  oval(ctx, top.x, top.y, 3.6, 3.6, LANTERN);
};

const paintWindow = (ctx: Context, box: Rect): void => {
  rect(
    ctx,
    {
      height: box.height + 2,
      width: box.width + 2,
      x: box.x - 1,
      y: box.y - 1,
    },
    GLASS_FRAME
  );
  rect(ctx, box, GLASS);
};

const paintShed = (ctx: Context): void => {
  const wall: Rect = { height: 30, width: 56, x: 716, y: 238 };
  oval(ctx, wall.x + wall.width / 2, wall.y + wall.height + 1, 33, 4.5, SHADE);
  rect(ctx, wall, TIN);
  for (let x = wall.x + 7; x < wall.x + wall.width; x += 7) {
    line(ctx, { x, y: wall.y }, { x, y: wall.y + wall.height }, TIN_LINE, 0.8);
  }

  trace(
    ctx,
    [
      { x: wall.x - 5, y: wall.y + 2 },
      { x: wall.x + wall.width + 5, y: wall.y + 2 },
      { x: wall.x + wall.width - 2, y: wall.y - 16 },
      { x: wall.x + 2, y: wall.y - 16 },
    ],
    true
  );
  ctx.fillStyle = TIN_ROOF;
  ctx.fill();
  for (let x = wall.x + 5; x < wall.x + wall.width; x += 8) {
    line(
      ctx,
      { x, y: wall.y + 1 },
      { x: x + 1, y: wall.y - 15 },
      TIN_ROOF_LINE,
      0.8
    );
  }

  rect(ctx, { height: 20, width: 13, x: 724, y: 248 }, SHED_DOOR);
  paintWindow(ctx, SHED_WINDOW);
};

const AWNING_STRIPE = 8.5;

const paintMilkBar = (ctx: Context): void => {
  const wall: Rect = { height: 32, width: 68, x: 778, y: 382 };
  oval(ctx, wall.x + wall.width / 2, wall.y + wall.height + 1, 40, 5, SHADE);
  rect(ctx, wall, SHOP_WALL);

  rect(
    ctx,
    { height: 15, width: wall.width + 8, x: wall.x - 4, y: wall.y - 14 },
    SHOP_RED
  );
  rect(
    ctx,
    { height: 3, width: wall.width + 8, x: wall.x - 4, y: wall.y - 14 },
    SHOP_RED_DARK
  );
  rect(
    ctx,
    { height: 8, width: 40, x: wall.x + 14, y: wall.y - 10 },
    SHOP_CREAM
  );
  for (const x of [wall.x + 19, wall.x + 29, wall.x + 39]) {
    rect(ctx, { height: 2, width: 7, x, y: wall.y - 7 }, SHOP_RED_DARK);
  }

  for (let index = 0; index * AWNING_STRIPE < wall.width; index += 1) {
    const colour = index % 2 === 0 ? SHOP_RED : SHOP_CREAM;
    const x = wall.x + index * AWNING_STRIPE;
    rect(ctx, { height: 7, width: AWNING_STRIPE, x, y: wall.y + 1 }, colour);
    oval(ctx, x + AWNING_STRIPE / 2, wall.y + 8, AWNING_STRIPE / 2, 3, colour);
  }

  rect(ctx, { height: 20, width: 13, x: 806, y: 394 }, SHOP_DOOR);
  for (const box of SHOP_WINDOWS) {
    paintWindow(ctx, box);
  }
};

const paintLookoutPost = (ctx: Context): void => {
  const foot = { x: 618, y: 112 };
  const top = { x: 618, y: 90 };
  ctx.lineCap = "round";
  line(ctx, foot, top, WOOD_DARK, 2.2);
  trace(
    ctx,
    [top, { x: top.x + 13, y: top.y + 4.5 }, { x: top.x, y: top.y + 9 }],
    true
  );
  ctx.fillStyle = SHOP_RED;
  ctx.fill();
};

const paintTree = (ctx: Context, { x, y, radius }: Tree): void => {
  oval(
    ctx,
    x + radius * 0.15,
    y + radius * 0.78,
    radius * 0.92,
    radius * 0.36,
    SHADE
  );
  oval(ctx, x, y, radius, radius, TREE_DARK);
  oval(
    ctx,
    x - radius * 0.16,
    y - radius * 0.2,
    radius * 0.78,
    radius * 0.78,
    TREE
  );
  oval(
    ctx,
    x - radius * 0.3,
    y - radius * 0.36,
    radius * 0.38,
    radius * 0.38,
    TREE_LIGHT
  );
};

/** Paints the whole island as it stands, in daylight. */
export const paintScenery = (ctx: Context): void => {
  const random = createRandom(SCENERY_SEED);

  paintSea(ctx);
  paintLand(ctx);
  paintGrass(ctx, random);
  paintHill(ctx);
  paintTracks(ctx);
  paintPool(ctx);
  paintLeafyPatch(ctx, random);
  paintNest(ctx);
  paintJetty(ctx);
  paintShed(ctx);
  paintMilkBar(ctx);
  paintLookoutPost(ctx);
  for (const tree of scatterTrees(random)) {
    paintTree(ctx, tree);
  }
};

const WAVE_TRIES = 160;
const MAX_WAVES = 30;
/** Waves keep this far out, clear of the shallows. */
const WAVE_OFFING = 66;

/** Spots out at sea where a small wave comes and goes. */
export const WAVES: readonly Point[] = (() => {
  const random = createRandom(SCENERY_SEED + 1);
  const waves: Point[] = [];
  for (let attempt = 0; attempt < WAVE_TRIES; attempt += 1) {
    const at = { x: random() * MAP_WIDTH, y: random() * MAP_HEIGHT };
    const clear =
      !isInside(SHORE, at) &&
      distanceToLine(SHORE, at, true) > WAVE_OFFING &&
      waves.every((other) => Math.hypot(other.x - at.x, other.y - at.y) > 46);
    if (clear && waves.length < MAX_WAVES) {
      waves.push(at);
    }
  }
  return waves;
})();
