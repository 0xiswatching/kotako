import type { Activity } from "../../world/activities.ts";
import { MAP_HEIGHT, MAP_WIDTH } from "../../world/map.ts";
import { hashUnit } from "../../world/random.ts";
import type { Weather } from "../../world/weather.ts";
import type { Rgb } from "./colours.ts";
import { css, smoothstep } from "./colours.ts";
import { PIKKU_HEIGHT, paintPikku } from "./pikku.ts";
import {
  FERRY_BERTH,
  LAMPS,
  RADIO_AT,
  WAVES,
  WINDOWS,
  paintScenery,
} from "./scenery.ts";
import { lampGlowAt, tintAt } from "./sky.ts";
import type { Staged } from "./staging.ts";

/**
 * Paints the map onto a canvas. The island itself is painted once and kept;
 * each frame it is copied back, then everything that changes goes over it.
 */

type Context = CanvasRenderingContext2D;

const TAU = Math.PI * 2;

/** Everything a frame needs to know about the world. */
export interface Scene {
  /** The world time. */
  now: number;
  /** The hour on Pikku's clock. */
  hour: number;
  weather: Weather;
  activity: Activity;
  pikku: Staged;
}

export interface Painter {
  /** Matches the canvas to its size on screen. Call when that changes. */
  resize: () => void;
  /**
   * Paints one frame. `time` is real milliseconds and drives the motion, so
   * passing the same value every frame holds everything still.
   */
  paint: (scene: Scene, time: number) => void;
}

/** Sharper than this costs a lot of memory for little gain. */
const MAX_PIXEL_RATIO = 3;

/** Pikku's height on screen, in CSS pixels: never smaller or larger. */
const PIKKU_MIN_PX = 26;
const PIKKU_MAX_PX = 56;
/** Pikku's height on the map when there is room to draw Pikku that big. */
const PIKKU_MAP_HEIGHT = 52;

const WAVE_MS = 5200;

const paintWaves = (ctx: Context, time: number): void => {
  ctx.lineCap = "round";
  ctx.lineWidth = 1.6;
  for (const [index, wave] of WAVES.entries()) {
    const phase = (time / WAVE_MS + hashUnit(index, 7)) * TAU;
    const alpha = 0.16 + 0.16 * Math.sin(phase);
    ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
    ctx.beginPath();
    ctx.arc(
      wave.x + Math.cos(phase) * 3,
      wave.y,
      7,
      0.2 * Math.PI,
      0.8 * Math.PI
    );
    ctx.stroke();
  }
};

/** How far off the ferry starts and ends, out of sight past the map's edge. */
const FERRY_OFFING = { x: 130, y: -34 };
/** The share of a visit the ferry spends coming in, and the point it leaves. */
const FERRY_ARRIVES_BY = 0.3;
const FERRY_LEAVES_FROM = 0.82;
/** The ferry is drawn bigger than life, like Pikku, so it reads on the map. */
const FERRY_SCALE = 1.5;

/** How far out the ferry is, from 1 (out of sight) to 0 (tied up). */
const ferryDistance = (progress: number): number => {
  if (progress < FERRY_ARRIVES_BY) {
    return 1 - smoothstep(progress / FERRY_ARRIVES_BY);
  }
  return smoothstep((progress - FERRY_LEAVES_FROM) / (1 - FERRY_LEAVES_FROM));
};

const paintFerry = (
  ctx: Context,
  activity: Activity,
  scene: Scene,
  time: number
) => {
  if (activity.kind !== "greet" || activity.endsAt === null) {
    return;
  }
  const length = Math.max(1, activity.endsAt - activity.startedAt);
  const out = ferryDistance((scene.now - activity.startedAt) / length);

  ctx.save();
  ctx.translate(
    FERRY_BERTH.x + FERRY_OFFING.x * out,
    FERRY_BERTH.y + FERRY_OFFING.y * out + Math.sin(time / 700) * 1.2
  );
  ctx.scale(FERRY_SCALE, FERRY_SCALE);

  ctx.fillStyle = "#F7F4EC";
  ctx.beginPath();
  ctx.moveTo(-28, 0);
  ctx.lineTo(27, 0);
  ctx.lineTo(21, 10);
  ctx.lineTo(-23, 10);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#D9705C";
  ctx.fillRect(-25, 4.5, 48, 2.4);

  ctx.fillStyle = "#E9E4D8";
  ctx.fillRect(-15, -12, 24, 12);
  ctx.fillStyle = "#8FC3D4";
  for (const x of [-12, -5, 2]) {
    ctx.fillRect(x, -9, 4.5, 4.5);
  }
  ctx.fillStyle = "#D9705C";
  ctx.fillRect(-3, -20, 6, 8);
  ctx.fillStyle = "#3D3A36";
  ctx.fillRect(-3, -20, 6, 2);
  ctx.restore();
};

const paintLight = (ctx: Context, tint: Rgb): void => {
  ctx.save();
  ctx.globalCompositeOperation = "multiply";
  ctx.fillStyle = css(tint);
  ctx.fillRect(0, 0, MAP_WIDTH, MAP_HEIGHT);
  ctx.restore();
};

const paintLamps = (ctx: Context, glow: number): void => {
  if (glow <= 0) {
    return;
  }
  ctx.fillStyle = `rgba(255, 222, 150, ${0.92 * glow})`;
  for (const box of WINDOWS) {
    ctx.fillRect(box.x, box.y, box.width, box.height);
  }

  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (const lamp of LAMPS) {
    const light = ctx.createRadialGradient(
      lamp.x,
      lamp.y,
      0,
      lamp.x,
      lamp.y,
      lamp.reach
    );
    light.addColorStop(0, `rgba(255, 196, 110, ${0.5 * glow})`);
    light.addColorStop(1, "rgba(255, 196, 110, 0)");
    ctx.fillStyle = light;
    ctx.beginPath();
    ctx.arc(lamp.x, lamp.y, lamp.reach, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
};

const FLOATING = 3;
const FLOAT_MS = 2600;

/** Letters that drift up and fade: the z's of a sleeper, the radio's notes. */
const paintFloating = (
  ctx: Context,
  glyph: string,
  x: number,
  y: number,
  scale: number,
  time: number
): void => {
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (let index = 0; index < FLOATING; index += 1) {
    const rise = (time / FLOAT_MS + index / FLOATING) % 1;
    const size = (5 + rise * 5) * scale;
    ctx.font = `600 ${size}px "Figtree Variable", sans-serif`;
    ctx.fillStyle = `rgba(255, 255, 255, ${Math.sin(rise * Math.PI) * 0.95})`;
    ctx.fillText(
      glyph,
      x + (rise * 9 + Math.sin(rise * TAU) * 2) * scale,
      y - rise * 20 * scale
    );
  }
};

const RIPPLES = 2;
const RIPPLE_MS = 1800;

const paintRipples = (
  ctx: Context,
  pikku: Staged,
  scale: number,
  time: number
) => {
  ctx.lineWidth = 1.2;
  for (let index = 0; index < RIPPLES; index += 1) {
    const spread = (time / RIPPLE_MS + index / RIPPLES) % 1;
    ctx.strokeStyle = `rgba(255, 255, 255, ${(1 - spread) * 0.7})`;
    ctx.beginPath();
    ctx.ellipse(
      pikku.x,
      pikku.y,
      (9 + spread * 16) * scale,
      (2.6 + spread * 4.6) * scale,
      0,
      0,
      TAU
    );
    ctx.stroke();
  }
};

/** The little flourishes that go with what Pikku is doing. */
const paintFlourish = (
  ctx: Context,
  pikku: Staged,
  scale: number,
  time: number
) => {
  if (pikku.stance === "curled") {
    paintFloating(
      ctx,
      "z",
      pikku.x + 12 * scale,
      pikku.y - 16 * scale,
      scale,
      time
    );
  }
  if (pikku.kind === "listen") {
    paintFloating(ctx, "♪", RADIO_AT.x, RADIO_AT.y, 1.5, time);
  }
  if (pikku.kind === "paddle" && pikku.stance === "standing") {
    paintRipples(ctx, pikku, scale, time);
  }
};

const RAINDROPS = 110;

const paintRain = (ctx: Context, time: number): void => {
  ctx.strokeStyle = "rgba(236, 244, 255, 0.5)";
  ctx.lineWidth = 1.2;
  ctx.lineCap = "round";
  ctx.beginPath();
  for (let index = 0; index < RAINDROPS; index += 1) {
    const speed = 0.5 + hashUnit(index, 3) * 0.26;
    const y =
      ((hashUnit(index, 2) * MAP_HEIGHT + time * speed) % (MAP_HEIGHT + 40)) -
      20;
    const x = hashUnit(index, 1) * (MAP_WIDTH + 140) - y * 0.2;
    ctx.moveTo(x, y);
    ctx.lineTo(x - 2.8, y + 14);
  }
  ctx.stroke();
};

const GUSTS = 7;

const paintWind = (ctx: Context, time: number): void => {
  ctx.lineWidth = 1.7;
  ctx.lineCap = "round";
  for (let index = 0; index < GUSTS; index += 1) {
    const period = 5200 + hashUnit(index, 6) * 2800;
    const across = (time / period + hashUnit(index, 4)) % 1;
    const x = -140 + across * (MAP_WIDTH + 280);
    const y = 60 + hashUnit(index, 5) * (MAP_HEIGHT - 120);
    ctx.strokeStyle = `rgba(255, 255, 255, ${Math.sin(across * Math.PI) * 0.55})`;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.bezierCurveTo(x + 30, y - 9, x + 62, y + 9, x + 96, y);
    ctx.arc(x + 96, y - 6, 6, 0.5 * Math.PI, -0.9 * Math.PI, true);
    ctx.stroke();
  }
};

/** The glare of a hot day, low in one corner of the map. */
const paintGlare = (ctx: Context): void => {
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const glare = ctx.createRadialGradient(120, 30, 0, 120, 30, 440);
  glare.addColorStop(0, "rgba(255, 226, 160, 0.16)");
  glare.addColorStop(1, "rgba(255, 226, 160, 0)");
  ctx.fillStyle = glare;
  ctx.fillRect(0, 0, MAP_WIDTH, MAP_HEIGHT);
  ctx.restore();
};

const paintWeather = (ctx: Context, weather: Weather, time: number): void => {
  if (weather === "rain") {
    paintRain(ctx, time);
  } else if (weather === "breezy") {
    paintWind(ctx, time);
  } else if (weather === "hot") {
    paintGlare(ctx);
  }
};

export const createPainter = (canvas: HTMLCanvasElement): Painter => {
  const context = canvas.getContext("2d");
  let scenery: HTMLCanvasElement | null = null;
  /** Canvas pixels per map unit. */
  let pixelsPerUnit = 0;

  const resize = (): void => {
    const ratio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
    const width = Math.round(canvas.clientWidth * ratio);
    if (width === 0 || (scenery !== null && width === canvas.width)) {
      return;
    }
    canvas.width = width;
    canvas.height = Math.round((width * MAP_HEIGHT) / MAP_WIDTH);
    pixelsPerUnit = width / MAP_WIDTH;

    scenery = document.createElement("canvas");
    scenery.width = canvas.width;
    scenery.height = canvas.height;
    const backdrop = scenery.getContext("2d");
    if (backdrop) {
      backdrop.scale(pixelsPerUnit, pixelsPerUnit);
      paintScenery(backdrop);
    }
  };

  const paint = (scene: Scene, time: number): void => {
    if (!(context && scenery) || canvas.clientWidth === 0) {
      return;
    }
    const cssPerUnit = canvas.clientWidth / MAP_WIDTH;
    const heightPx = Math.min(
      PIKKU_MAX_PX,
      Math.max(PIKKU_MIN_PX, PIKKU_MAP_HEIGHT * cssPerUnit)
    );
    const scale = heightPx / cssPerUnit / PIKKU_HEIGHT;
    const tint = tintAt(scene.hour, scene.weather);

    context.setTransform(1, 0, 0, 1, 0, 0);
    context.drawImage(scenery, 0, 0);
    context.setTransform(pixelsPerUnit, 0, 0, pixelsPerUnit, 0, 0);

    paintWaves(context, time);
    paintFerry(context, scene.activity, scene, time);
    paintLight(context, tint);
    paintLamps(context, lampGlowAt(scene.hour));
    paintPikku(context, {
      facing: scene.pikku.facing,
      kind: scene.pikku.kind,
      scale,
      stance: scene.pikku.stance,
      time,
      tint,
      x: scene.pikku.x,
      y: scene.pikku.y,
    });
    paintFlourish(context, scene.pikku, scale, time);
    paintWeather(context, scene.weather, time);
  };

  return { paint, resize };
};
