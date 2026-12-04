import type { ActivityKind } from "../../world/activities.ts";
import type { Rgb } from "./colours.ts";
import { css, darkness, fromHex, mix } from "./colours.ts";
import type { Stance } from "./staging.ts";

/**
 * Pikku, drawn from simple shapes. The drawing is made facing right with the
 * feet at the origin, about 34 units tall, and is flipped to face left.
 */

type Context = CanvasRenderingContext2D;

const TAU = Math.PI * 2;

/** Pikku's height as drawn, before any scaling. */
export const PIKKU_HEIGHT = 34;

interface Coat {
  body: string;
  ears: string;
  belly: string;
  cheeks: string;
  features: string;
}

const COAT: Readonly<Record<keyof Coat, Rgb>> = {
  belly: fromHex("#D9BC98"),
  body: fromHex("#A07C56"),
  cheeks: fromHex("#B8936B"),
  ears: fromHex("#8B6B4A"),
  features: fromHex("#2A1D12"),
};

/** How strongly the light over the map colours Pikku's coat. */
const TINT_STRENGTH = 0.5;

/**
 * Pikku's colours under the given light. Pikku takes on less of the tint
 * than the island does, so Pikku is still easy to spot after dark.
 */
const coatUnder = (tint: Rgb): Coat => {
  const amount = darkness(tint) * TINT_STRENGTH;
  const shade = (colour: Rgb): string => css(mix(colour, tint, amount));
  return {
    belly: shade(COAT.belly),
    body: shade(COAT.body),
    cheeks: shade(COAT.cheeks),
    ears: shade(COAT.ears),
    features: css(COAT.features),
  };
};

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

const paintUpright = (
  ctx: Context,
  coat: Coat,
  breath: number,
  nod: number
): void => {
  ctx.lineCap = "round";

  ctx.beginPath();
  ctx.moveTo(-7, -4);
  ctx.quadraticCurveTo(-15, -3, -18, -0.5);
  ctx.strokeStyle = coat.ears;
  ctx.lineWidth = 3.4;
  ctx.stroke();

  oval(ctx, -2.5, -1.4, 5, 2.2, coat.ears);
  oval(ctx, 5.5, -1.4, 5, 2.2, coat.ears);
  oval(ctx, 0, -10 - breath * 0.3, 9.6, 10 + breath * 0.4, coat.body);
  oval(ctx, 2.4, -8.6, 6, 7, coat.belly);
  oval(ctx, 6.2, -11.5 + nod * 0.4, 2.1, 3.6, coat.cheeks, 0.5);

  ctx.save();
  ctx.translate(nod * 0.5, nod - breath * 0.5);
  oval(ctx, -2.6, -29.5, 3.4, 3.4, coat.ears);
  oval(ctx, 8.4, -30, 3.4, 3.4, coat.ears);
  oval(ctx, -2.6, -29.3, 1.7, 1.7, coat.belly);
  oval(ctx, 8.4, -29.8, 1.7, 1.7, coat.belly);
  oval(ctx, 3, -22, 8.2, 8.2, coat.body);
  oval(ctx, 5.4, -19.4, 5.6, 4.1, coat.cheeks);
  oval(ctx, 1.6, -23.6, 1.15, 1.15, coat.features);
  oval(ctx, 8.6, -23.6, 1.15, 1.15, coat.features);
  oval(ctx, 6.2, -20.9, 1.5, 1.05, coat.features);

  ctx.beginPath();
  ctx.moveTo(3.4, -18.6);
  ctx.quadraticCurveTo(6.2, -16.2, 9, -18.6);
  ctx.strokeStyle = coat.features;
  ctx.lineWidth = 0.85;
  ctx.stroke();
  ctx.restore();
};

const paintCurled = (ctx: Context, coat: Coat, breath: number): void => {
  ctx.lineCap = "round";

  oval(ctx, -1, -6.5 - breath * 0.3, 13, 7 + breath * 0.5, coat.body);
  oval(ctx, 5.4, -13.4, 2.8, 2.8, coat.ears);
  oval(ctx, 12.4, -12.8, 2.8, 2.8, coat.ears);
  oval(ctx, 9, -7.2, 6.6, 6.4, coat.body);
  oval(ctx, 11, -5.6, 4.3, 3.2, coat.cheeks);
  oval(ctx, 12.2, -6.5, 1.2, 0.85, coat.features);

  ctx.strokeStyle = coat.features;
  ctx.lineWidth = 0.8;
  for (const eyeX of [6.8, 12.6]) {
    ctx.beginPath();
    ctx.arc(eyeX, -9, 1.3, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  }

  ctx.beginPath();
  ctx.moveTo(-12, -3.4);
  ctx.quadraticCurveTo(-3, 1.6, 6, -1.6);
  ctx.strokeStyle = coat.ears;
  ctx.lineWidth = 3.2;
  ctx.stroke();
};

/** How long one step takes, in real milliseconds. */
const STEP_MS = 430;
/** How far a step lifts Pikku. A walk is a gentle bob, not a jump. */
const STEP_HEIGHT = 2.5;
const STEP_LEAN = 0.04;
/** How long one breath takes. */
const BREATH_MS = 2600;
/** How long Pikku looks each way while having a look around. */
const GLANCE_MS = 1500;

/** How much Pikku's head dips, and how quickly, for each thing Pikku does. */
const NODS: Readonly<Partial<Record<ActivityKind, readonly [number, number]>>> =
  {
    drink: [3, 900],
    eat: [2.4, 380],
    making: [1.4, 300],
    tinker: [1.4, 300],
  };

export interface PikkuLook {
  x: number;
  y: number;
  /** How much bigger than life to draw Pikku. */
  scale: number;
  facing: 1 | -1;
  stance: Stance;
  kind: ActivityKind;
  /** The light over the map, which colours Pikku a little too. */
  tint: Rgb;
  /** Real milliseconds, for the walk, the breathing and so on. */
  time: number;
}

const paintShadow = (ctx: Context, look: PikkuLook, lift: number): void => {
  const spread = (look.stance === "curled" ? 14 : 11) * (1 - lift * 0.035);
  ctx.save();
  ctx.translate(look.x, look.y);
  ctx.scale(look.scale, look.scale);
  oval(ctx, 0, 0, spread, spread * 0.3, "rgba(30, 40, 30, 0.22)");
  ctx.restore();
};

export const paintPikku = (ctx: Context, look: PikkuLook): void => {
  const coat = coatUnder(look.tint);
  const breath = Math.sin((look.time / BREATH_MS) * TAU);
  const walking = look.stance === "walking";
  const bob = walking ? Math.abs(Math.sin((look.time / STEP_MS) * Math.PI)) : 0;
  const lift = bob * STEP_HEIGHT;

  const glance = Math.floor(look.time / GLANCE_MS) % 2 === 0 ? 1 : -1;
  const facing = look.kind === "inspecting" ? glance : look.facing;

  const [depth, period] = NODS[look.kind] ?? [0, 1];
  const nod =
    look.stance === "standing"
      ? Math.max(0, Math.sin((look.time / period) * TAU)) * depth
      : 0;

  paintShadow(ctx, look, lift);

  ctx.save();
  ctx.translate(look.x, look.y - lift * look.scale);
  ctx.scale(look.scale * facing, look.scale);
  if (walking) {
    ctx.rotate(STEP_LEAN);
    ctx.scale(1 - bob * 0.02, 1 + bob * 0.03);
  }
  if (look.stance === "curled") {
    paintCurled(ctx, coat, breath);
  } else {
    paintUpright(ctx, coat, breath, nod);
  }
  ctx.restore();
};
