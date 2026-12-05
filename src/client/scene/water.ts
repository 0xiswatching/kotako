import {
  BufferAttribute,
  BufferGeometry,
  Mesh,
  MeshLambertMaterial,
} from "three";

import type { Ground } from "./ground.ts";
import { POOL_LEVEL } from "./ground.ts";
import { METRES_PER_UNIT, POOL, toGround } from "./island.ts";
import { TAU, smoothstep } from "./maths.ts";
import type { Mirror } from "./mirror.ts";
import type { Rgb } from "./palette.ts";
import { POOL_WATER, SEA, SEA_DEEP, SEA_SHALLOW, blend } from "./palette.ts";

/**
 * The sea, and the pool at the Soak. The water is a thin sheet of colour
 * that lets the seabed show through in the shallows and hides it out deep,
 * with a slow swell to break its surface into facets. The sea also shows
 * what stands over it, upside down, as still water does.
 */

/** How many squares the sea is across. */
const SQUARES = 150;
/** Half the width of the part with fine squares, in metres. */
const NEAR = 130;
/** How far the sea runs past that, to the horizon. */
const FAR = 2600;

/** Stretches a row of even steps so they are fine near the island. */
const spread = (step: number): number =>
  step * (NEAR + FAR * Math.abs(step) ** 5);

/** How deep the water is before it is its mid colour, and its deep one. */
const MID_DEPTH = 1.4;
const DEEP_DEPTH = 4.5;

const colourAt = (depth: number): readonly [...Rgb, number] => {
  const mid = smoothstep(depth / MID_DEPTH);
  const deep = smoothstep((depth - MID_DEPTH) / (DEEP_DEPTH - MID_DEPTH));
  const colour = blend(blend(SEA_SHALLOW, SEA, mid), SEA_DEEP, deep);
  return [...colour, 0.5 + 0.28 * mid + 0.22 * deep];
};

const seaGeometry = (ground: Ground): BufferGeometry => {
  const across = SQUARES + 1;
  const positions = new Float32Array(across * across * 3);
  const colours = new Float32Array(across * across * 4);
  for (let row = 0; row < across; row += 1) {
    for (let column = 0; column < across; column += 1) {
      const x = spread((column / SQUARES) * 2 - 1);
      const z = spread((row / SQUARES) * 2 - 1);
      const index = row * across + column;
      positions.set([x, 0, z], index * 3);
      colours.set(colourAt(-ground.heightAt(x, z)), index * 4);
    }
  }
  const corners: number[] = [];
  for (let row = 0; row < SQUARES; row += 1) {
    for (let column = 0; column < SQUARES; column += 1) {
      const a = row * across + column;
      const b = a + 1;
      const c = a + across + 1;
      const d = a + across;
      corners.push(a, d, b, b, d, c);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(positions, 3));
  geometry.setAttribute("color", new BufferAttribute(colours, 4));
  geometry.setIndex(corners);
  geometry.computeVertexNormals();
  return geometry;
};

const POOL_SIDES = 14;
/** How much of its bed the pool hides, in its middle and at its edge. */
const POOL_MIDDLE = 0.78;
const POOL_EDGE = 0.3;

const poolGeometry = (): BufferGeometry => {
  const middle = toGround(POOL);
  const positions: number[] = [];
  const colours: number[] = [];
  const rim = (index: number): readonly [number, number, number] => {
    const angle = (index / POOL_SIDES) * TAU;
    return [
      middle.x + Math.cos(angle) * POOL.radiusX * METRES_PER_UNIT * 1.05,
      POOL_LEVEL,
      middle.z + Math.sin(angle) * POOL.radiusY * METRES_PER_UNIT * 1.05,
    ];
  };
  for (let index = 0; index < POOL_SIDES; index += 1) {
    positions.push(
      middle.x,
      POOL_LEVEL,
      middle.z,
      ...rim(index + 1),
      ...rim(index)
    );
    colours.push(
      ...POOL_WATER,
      POOL_MIDDLE,
      ...SEA_SHALLOW,
      POOL_EDGE,
      ...SEA_SHALLOW,
      POOL_EDGE
    );
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    "position",
    new BufferAttribute(new Float32Array(positions), 3)
  );
  geometry.setAttribute(
    "color",
    new BufferAttribute(new Float32Array(colours), 4)
  );
  geometry.computeVertexNormals();
  return geometry;
};

/** The swell, written for the graphics card. Heights are in metres. */
const SWELL = `
  uniform float uTime;
  float swell(vec2 at) {
    float near = 1.0 - smoothstep(160.0, 520.0, length(at));
    return near * 0.028 * (
      sin(at.x * 0.61 + uTime * 0.9) +
      sin(at.y * 0.47 - uTime * 0.7) +
      sin((at.x + at.y) * 0.29 + uTime * 0.55)
    );
  }
`;

/** Where each point of the sea is in the mirror's picture. */
const MIRRORED_AT = `
  uniform mat4 uMirrorMatrix;
  varying vec4 vMirror;
`;

/**
 * Lays the mirror's picture over the sea. The water shows more of it the
 * more nearly it is looked along, and each facet of the swell shows it from
 * a little to one side, which is what breaks a reflection up.
 */
const MIRRORED = `
  uniform sampler2D uMirror;
  uniform float uShine;
  varying vec4 vMirror;
`;
const MIRROR = `
  vec3 level = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  float along = 1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0);
  vec2 aside = (normal - level).xy * 0.5;
  vec4 mirrored = texture2DProj(
    uMirror,
    vec4(vMirror.xy + aside * vMirror.w, vMirror.zw)
  );
  float shine = uShine * mix(0.3, 1.0, along * along);
  outgoingLight = outgoingLight * (1.0 - mirrored.a * shine) + mirrored.rgb * shine;
  diffuseColor.a = mix(diffuseColor.a, 1.0, mirrored.a * shine * 0.8);
`;

/** How much of each colour the water keeps after dark. */
const AFTER_DARK: Rgb = [0.4, 0.5, 0.74];

export interface Water {
  sea: Mesh;
  pool: Mesh;
  /**
   * Moves the swell on, dulls the water by how dark it is, from 0 to 1, and
   * sets how much the sea shows of what is over it, from 0 to 1. `seconds`
   * only ever needs to keep going up.
   */
  update: (seconds: number, dark: number, shine: number) => void;
}

export const createWater = (ground: Ground, mirror: Mirror): Water => {
  const time = { value: 0 };
  const shine = { value: 0 };

  const sheet = (mirrored: boolean): MeshLambertMaterial => {
    const material = new MeshLambertMaterial({
      depthWrite: false,
      flatShading: true,
      transparent: true,
      vertexColors: true,
    });
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = time;
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", `#include <common>\n${SWELL}`)
        .replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\ntransformed.y += swell(position.xz);"
        );
      if (!mirrored) {
        return;
      }
      shader.uniforms.uMirror = { value: mirror.texture };
      shader.uniforms.uMirrorMatrix = { value: mirror.matrix };
      shader.uniforms.uShine = shine;
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", `#include <common>\n${MIRRORED_AT}`)
        .replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\nvMirror = uMirrorMatrix * vec4(position, 1.0);"
        );
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>\n${MIRRORED}`)
        .replace(
          "#include <opaque_fragment>",
          `${MIRROR}\n#include <opaque_fragment>`
        );
    };
    // The two sheets are built from the same code, which is all that is
    // looked at to tell whether two materials can share a program.
    material.customProgramCacheKey = () => (mirrored ? "sea" : "pool");
    return material;
  };

  const open = sheet(true);
  const still = sheet(false);
  const sea = new Mesh(seaGeometry(ground), open);
  sea.receiveShadow = true;
  sea.renderOrder = 1;
  const pool = new Mesh(poolGeometry(), still);
  pool.receiveShadow = true;
  pool.renderOrder = 1;

  return {
    pool,
    sea,
    update: (seconds, dark, shown) => {
      time.value = seconds;
      shine.value = shown;
      for (const material of [open, still]) {
        material.color.setRGB(
          1 - dark * (1 - AFTER_DARK[0]),
          1 - dark * (1 - AFTER_DARK[1]),
          1 - dark * (1 - AFTER_DARK[2])
        );
      }
    },
  };
};
