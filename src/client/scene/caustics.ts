import type { Material } from "three";

import type { Weather } from "../../world/weather.ts";
import { cardTime, clamp } from "./maths.ts";

/**
 * The light that the waves overhead throw on everything under them: a net
 * of bright lines that never stops moving. It is worked out on the graphics
 * card for each point from where that point is, so there is no picture of
 * it to load and it never repeats.
 */

/** How many metres one turn of the pattern covers. */
const NET = 3.6;

/** How fast the net moves, as a share of the clock. */
const SPEED = 0.55;

/** How much brighter the brightest line of it is than no line at all. */
const BRIGHT = 2.1;

/** How much of the light it takes away between its lines. */
const DIM = 0.14;

/** How much of it each state of the sea lets through. */
const THROUGH: Readonly<Record<Weather, number>> = {
  calm: 1,
  murky: 0.35,
  surge: 0.12,
  warm: 0.85,
};

const SPOT = `
  varying vec2 vCausticAt;
`;

const SPOTTED = `
  vec4 underWaves = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    underWaves = instanceMatrix * underWaves;
  #endif
  underWaves = modelMatrix * underWaves;
  // What is higher is nearer the waves, and the net falls a little aslant.
  vCausticAt = (underWaves.xz + underWaves.y * vec2(0.35, 0.2)) / ${NET.toFixed(1)};
`;

/**
 * The net is the old trick of bending a grid back on itself a few times:
 * where the bends pile up there is a bright line.
 */
const LIT = `
  uniform float uCaustic;
  uniform float uCausticTime;
  varying vec2 vCausticAt;
  float causticNet(vec2 at, float time) {
    vec2 point = mod(at * 6.2831853, 6.2831853) - 250.0;
    vec2 bent = point;
    float sum = 1.0;
    for (int turn = 0; turn < 3; turn++) {
      float pace = time * (1.0 - 3.5 / float(turn + 1));
      bent = point + vec2(
        cos(pace - bent.x) + sin(pace + bent.y),
        sin(pace - bent.y) + cos(pace + bent.x)
      );
      sum += 1.0 / length(vec2(
        point.x / (sin(bent.x + pace) / 0.005),
        point.y / (cos(bent.y + pace) / 0.005)
      ));
    }
    sum = 1.17 - pow(sum / 3.0, 1.4);
    return pow(abs(sum), 8.0);
  }
`;

const LIGHTING = `
  reflectedLight.directDiffuse *=
    1.0 + uCaustic *
      (causticNet(vCausticAt, uCausticTime) * ${BRIGHT.toFixed(2)} - ${DIM.toFixed(2)});
`;

/** What the net is told each frame. */
export interface Waves {
  weather: Weather;
  /** How much of a day it is: 0 at night, 1 by day. */
  day: number;
  /** The clock that moves it. Held still, the net is still. */
  seconds: number;
}

export interface Caustics {
  /** Has a material take the light of the waves wherever the sun reaches it. */
  light: <Kind extends Material>(material: Kind) => Kind;
  update: (waves: Waves) => void;
}

/** How strong the net is at a moment, from none of it to all. */
export const causticStrength = ({
  day,
  weather,
}: Pick<Waves, "day" | "weather">): number =>
  clamp(day, 0, 1) * THROUGH[weather];

export const createCaustics = (): Caustics => {
  const strength = { value: 0 };
  const time = { value: 0 };

  return {
    light: (lit) => {
      const before = lit.onBeforeCompile;

      lit.onBeforeCompile = (shader, renderer) => {
        before.call(lit, shader, renderer);
        shader.uniforms.uCaustic = strength;
        shader.uniforms.uCausticTime = time;
        shader.vertexShader = shader.vertexShader
          .replace("#include <common>", `#include <common>\n${SPOT}`)
          .replace(
            "#include <project_vertex>",
            `#include <project_vertex>\n${SPOTTED}`
          );
        shader.fragmentShader = shader.fragmentShader
          .replace("#include <common>", `#include <common>\n${LIT}`)
          .replace(
            "#include <aomap_fragment>",
            `#include <aomap_fragment>\n${LIGHTING}`
          );
      };

      const key = lit.customProgramCacheKey();
      lit.customProgramCacheKey = () => `${key}|under waves`;

      return lit;
    },
    update: (waves) => {
      strength.value = causticStrength(waves);
      time.value = cardTime(waves.seconds) * SPEED;
    },
  };
};
