import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  NormalBlending,
  Points,
  ShaderMaterial,
  Vector3,
} from "three";

import type { Point } from "../../world/map.ts";
import { createRandom } from "../../world/random.ts";
import type { Weather } from "../../world/weather.ts";
import type { Ground } from "./ground.ts";
import { inlandOf } from "./ground.ts";
import { POOL, toGround } from "./island.ts";
import { CAFE, SHED } from "./layout.ts";
import { TAU, cardTime } from "./maths.ts";
import type { Rgb } from "./palette.ts";

/**
 * What hangs and rises in the water, which is what says that it is water:
 * specks adrift all round whoever is looking, and bubbles going up in
 * strings from the vents and from here and there on the reef. Each is a dot
 * moved about on the graphics card, along a way of its own.
 */

const SEED = 818;

/** How many specks there are, and the box of water about the camera they fill. */
export const SPECKS = 900;
export const SPECK_BOX: readonly [number, number, number] = [34, 14, 34];

/** How big a speck is drawn, in metres. */
const SPECK_SIZE = 0.05;

/** How many strings of bubbles there are, and how many bubbles to a string. */
export const STRINGS_ABOUT = 16;
export const BUBBLES_A_STRING = 9;

/** How far a bubble rises before it is gone, in metres. */
export const BUBBLES_RISE = 11;

/** How big a bubble is drawn, at its smallest and its biggest, in metres. */
const BUBBLE_SIZE: readonly [number, number] = [0.07, 0.16];

/** How much of each there is to see in each state of the sea. */
const SPECKS_IN: Readonly<Record<Weather, number>> = {
  calm: 0.55,
  murky: 1,
  surge: 0.9,
  warm: 0.45,
};

/**
 * A speck is somewhere in a box of water that goes where the camera goes:
 * one that leaves by one side of it comes back in at the other, so there
 * are always as many about, and none is ever seen to appear.
 */
const DRIFTING = `
  attribute float phase;
  uniform float uTime;
  uniform float uScale;
  uniform vec3 uCamera;
  uniform vec3 uBox;
  uniform vec3 uCurrent;
  varying float vSeen;
  void main() {
    vec3 own = vec3(
      sin(uTime * 0.23 + phase * 5.0),
      sin(uTime * 0.17 + phase * 3.0) * 0.6,
      cos(uTime * 0.19 + phase * 4.0)
    ) * 0.35;
    // It sinks very slowly, and goes with the current.
    vec3 gone = uCurrent * uTime + vec3(0.0, -0.035 * uTime, 0.0);
    vec3 at = position * uBox + own + gone;
    at = mod(at - uCamera + uBox * 0.5, uBox) - uBox * 0.5 + uCamera;
    vec4 seen = viewMatrix * vec4(at, 1.0);
    // It fades out towards the sides of its box, and right up against the eye.
    vec3 edge = abs(at - uCamera) / (uBox * 0.5);
    vSeen =
      (1.0 - smoothstep(0.7, 1.0, max(edge.x, max(edge.y, edge.z)))) *
      smoothstep(0.4, 1.6, -seen.z) *
      (0.45 + 0.55 * fract(phase * 0.618));
    gl_PointSize =
      ${SPECK_SIZE.toFixed(3)} * (0.6 + fract(phase * 0.37)) * uScale / max(-seen.z, 0.1);
    gl_Position = projectionMatrix * seen;
  }
`;

const DRIFTED = `
  uniform vec3 uLight;
  uniform float uShown;
  varying float vSeen;
  void main() {
    float reach = length(gl_PointCoord - 0.5) * 2.0;
    float soft = 1.0 - smoothstep(0.2, 1.0, reach);
    gl_FragColor = vec4(uLight, soft * vSeen * uShown);
    #include <colorspace_fragment>
  }
`;

/**
 * A bubble goes up its string from the sand, wobbling more the higher it
 * is and growing as the water lets go of it, and is gone at the top.
 */
const RISING = `
  attribute vec4 way;
  uniform float uTime;
  uniform float uScale;
  varying float vSeen;
  void main() {
    float rise = fract(way.x + uTime * way.y);
    float wobble = 0.05 + rise * 0.3;
    vec3 at = position + vec3(
      sin(uTime * 2.3 + way.z) * wobble,
      rise * ${BUBBLES_RISE.toFixed(1)},
      cos(uTime * 1.9 + way.z * 1.7) * wobble
    );
    vec4 seen = viewMatrix * vec4(at, 1.0);
    vSeen = smoothstep(0.0, 0.04, rise) * (1.0 - smoothstep(0.75, 1.0, rise));
    gl_PointSize =
      mix(${BUBBLE_SIZE[0].toFixed(2)}, ${BUBBLE_SIZE[1].toFixed(2)}, rise) *
      way.w * uScale / max(-seen.z, 0.1);
    gl_Position = projectionMatrix * seen;
  }
`;

/** A bubble is a ring with the light caught on one side of it. */
const RISEN = `
  uniform vec3 uLight;
  varying float vSeen;
  void main() {
    vec2 from = (gl_PointCoord - 0.5) * 2.0;
    float reach = length(from);
    float ring = smoothstep(0.55, 0.85, reach) * (1.0 - smoothstep(0.9, 1.0, reach));
    float shine = 1.0 - smoothstep(0.0, 0.35, length(from - vec2(-0.35, -0.35)));
    float within = (1.0 - smoothstep(0.85, 1.0, reach)) * 0.12;
    gl_FragColor = vec4(uLight, (ring * 0.7 + shine * 0.8 + within) * vSeen);
    #include <colorspace_fragment>
  }
`;

/** Where one string of bubbles comes up, on the map. */
export interface Source extends Point {
  /** How fast its bubbles rise, as a share of the way up each second. */
  pace: number;
}

/** How far out over the edge of the reef a string may come up, and how far in. */
const OUT_TO = -8;

/**
 * Where the strings come up. The vents at the Warm Seep send up three, the
 * wreck and the mooring block one each, and the rest are scattered over the
 * reef, the same ones every time.
 */
export const bubbleSources = (): Source[] => {
  const random = createRandom(SEED);

  const kept: Source[] = [
    { pace: 0.2, x: POOL.x - 4, y: POOL.y + 2 },
    { pace: 0.17, x: POOL.x + 5, y: POOL.y - 3 },
    { pace: 0.23, x: POOL.x + 1, y: POOL.y + 5 },
    { pace: 0.12, x: SHED.at.x + 6, y: SHED.at.y + 3 },
    { pace: 0.1, x: CAFE.at.x - 5, y: CAFE.at.y - 4 },
  ];

  while (kept.length < STRINGS_ABOUT) {
    const point = { x: 60 + random() * 880, y: 40 + random() * 600 };

    if (inlandOf(point) > OUT_TO) {
      kept.push({ ...point, pace: 0.08 + random() * 0.08 });
    }
  }

  return kept;
};

/** What the water is told each frame. */
export interface Drift {
  seconds: number;
  weather: Weather;
  /** Where the camera is, in metres. */
  camera: readonly [number, number, number];
  /** The colour of the light in the water, for lighting what is adrift in it. */
  light: Rgb;
  /** How dark it is, from 0 to 1. */
  dark: number;
  /** How many pixels a metre covers, one metre from the camera. */
  scale: number;
}

export interface Adrift {
  group: Group;
  update: (drift: Drift) => void;
  dispose: () => void;
}

/** How much of the specks shows: less in clear water, and less in the dark. */
export const specksShown = (weather: Weather, dark: number): number =>
  SPECKS_IN[weather] * (1 - 0.55 * dark);

export const createAdrift = (ground: Ground): Adrift => {
  const random = createRandom(SEED + 1);
  const spots: number[] = [];
  const phases: number[] = [];

  for (let speck = 0; speck < SPECKS; speck += 1) {
    spots.push(random(), random(), random());
    phases.push(random() * 40);
  }

  const water = new BufferGeometry();
  water.setAttribute(
    "position",
    new BufferAttribute(new Float32Array(spots), 3)
  );
  water.setAttribute("phase", new BufferAttribute(new Float32Array(phases), 1));

  const drifted = {
    uBox: { value: new Vector3(...SPECK_BOX) },
    uCamera: { value: new Vector3() },
    uCurrent: { value: new Vector3(0.11, 0, 0.05) },
    uLight: { value: new Color(1, 1, 1) },
    uScale: { value: 1000 },
    uShown: { value: 1 },
    uTime: { value: 0 },
  };

  const specks = new Points(
    water,
    new ShaderMaterial({
      blending: NormalBlending,
      depthWrite: false,
      fragmentShader: DRIFTED,
      transparent: true,
      uniforms: drifted,
      vertexShader: DRIFTING,
    })
  );

  specks.frustumCulled = false;
  specks.renderOrder = 3;

  const feet: number[] = [];
  const ways: number[] = [];

  for (const source of bubbleSources()) {
    const spot = toGround(source);
    const floor = ground.heightAt(spot.x, spot.z);

    for (let bubble = 0; bubble < BUBBLES_A_STRING; bubble += 1) {
      feet.push(spot.x, floor, spot.z);
      // Where it is on its way up, how fast it goes, its wobble and its size.
      ways.push(
        (bubble + random() * 0.6) / BUBBLES_A_STRING,
        source.pace * (0.85 + random() * 0.3),
        random() * TAU,
        0.6 + random() * 0.8
      );
    }
  }

  const strings = new BufferGeometry();
  strings.setAttribute(
    "position",
    new BufferAttribute(new Float32Array(feet), 3)
  );
  strings.setAttribute("way", new BufferAttribute(new Float32Array(ways), 4));

  const risen = {
    uLight: { value: new Color(1, 1, 1) },
    uScale: { value: 1000 },
    uTime: { value: 0 },
  };

  const bubbles = new Points(
    strings,
    new ShaderMaterial({
      blending: AdditiveBlending,
      depthWrite: false,
      fragmentShader: RISEN,
      transparent: true,
      uniforms: risen,
      vertexShader: RISING,
    })
  );

  bubbles.frustumCulled = false;
  bubbles.renderOrder = 3;

  const group = new Group();
  group.add(specks, bubbles);

  return {
    dispose: () => {
      water.dispose();
      strings.dispose();
      specks.material.dispose();
      bubbles.material.dispose();
    },
    group,
    update: ({ camera, dark, light, scale, seconds, weather }) => {
      const time = cardTime(seconds);
      // What is adrift is paler than the water it is in, or it would not show.
      const [red, green, blue] = light;
      drifted.uTime.value = time;
      drifted.uScale.value = scale;
      drifted.uCamera.value.set(...camera);
      drifted.uLight.value.setRGB(
        0.45 + red * 0.55,
        0.45 + green * 0.55,
        0.45 + blue * 0.55
      );
      drifted.uShown.value = specksShown(weather, dark);
      risen.uTime.value = time;
      risen.uScale.value = scale;
      risen.uLight.value.setRGB(
        0.5 + red * 0.5,
        0.5 + green * 0.5,
        0.5 + blue * 0.5
      );
    },
  };
};
