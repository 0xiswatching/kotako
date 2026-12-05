import {
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  Mesh,
  Points,
  PointsMaterial,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
} from "three";

import { createRandom } from "../../world/random.ts";
import type { Light } from "./light.ts";
import { TAU } from "./maths.ts";

/**
 * The sky: a dome that is one colour overhead and another at the horizon,
 * with stars that come out after dark. It is carried along with the camera,
 * so it is always just as far away.
 */

const DOME_RADIUS = 3000;

const VERTEX = `
  varying vec3 vDirection;
  void main() {
    vDirection = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/**
 * The sun is a plain bright disc with a glow about it that spreads as it
 * gets low. After dark the same spot of sky holds the moon, which is paler
 * and has no glow to speak of.
 */
const FRAGMENT = `
  uniform vec3 uZenith;
  uniform vec3 uHorizon;
  uniform vec3 uSun;
  uniform vec3 uSunColour;
  uniform float uDay;
  varying vec3 vDirection;
  void main() {
    vec3 way = normalize(vDirection);
    float height = clamp(way.y, 0.0, 1.0);
    vec3 colour = mix(uHorizon, uZenith, pow(height, 0.55));
    float near = max(dot(way, uSun), 0.0);
    float low = 1.0 - clamp(uSun.y * 1.6, 0.0, 1.0);
    float disc = smoothstep(0.99955, 0.9997, near);
    float glow =
      pow(near, 420.0) * 0.6 +
      pow(near, 48.0) * (0.1 + 0.2 * low) +
      pow(near, 6.0) * 0.1 * low;
    vec3 sun = uSunColour * (disc * 5.0 + glow * 1.6);
    float moonDisc = smoothstep(0.99962, 0.99972, near);
    vec3 moon = vec3(0.86, 0.9, 1.0) * (moonDisc * 1.5 + pow(near, 300.0) * 0.14);
    colour += mix(moon, sun, uDay);
    gl_FragColor = vec4(colour, 1.0);
    #include <colorspace_fragment>
  }
`;

const STAR_COUNT = 260;
const STAR_SEED = 41;

const starGeometry = (): BufferGeometry => {
  const random = createRandom(STAR_SEED);
  const positions = new Float32Array(STAR_COUNT * 3);

  for (let index = 0; index < STAR_COUNT; index += 1) {
    const round = random() * TAU;
    const height = 0.12 + random() * 0.88;
    const out = Math.sqrt(1 - height * height);
    positions.set(
      [
        Math.cos(round) * out * DOME_RADIUS * 0.9,
        height * DOME_RADIUS * 0.9,
        Math.sin(round) * out * DOME_RADIUS * 0.9,
      ],
      index * 3
    );
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(positions, 3));

  return geometry;
};

export interface Sky {
  group: Group;
  /** Colours the sky for the light there is. */
  update: (light: Light) => void;
}

export const createSky = (): Sky => {
  const uniforms = {
    uDay: { value: 1 },
    uHorizon: { value: new Color() },
    uSun: { value: new Vector3(0, 1, 0) },
    uSunColour: { value: new Color() },
    uZenith: { value: new Color() },
  };

  const dome = new Mesh(
    new SphereGeometry(DOME_RADIUS, 24, 12),
    new ShaderMaterial({
      depthWrite: false,
      fog: false,
      fragmentShader: FRAGMENT,
      side: BackSide,
      uniforms,
      vertexShader: VERTEX,
    })
  );

  dome.renderOrder = -2;

  const starLight = new PointsMaterial({
    color: 0xff_f6_e0,
    depthWrite: false,
    fog: false,
    size: 2.2,
    sizeAttenuation: false,
    transparent: true,
  });

  const stars = new Points(starGeometry(), starLight);
  stars.renderOrder = -1;

  const group = new Group();
  group.add(dome, stars);

  return {
    group,
    update: (light) => {
      uniforms.uZenith.value.setRGB(...light.zenith);
      uniforms.uHorizon.value.setRGB(...light.horizon);
      uniforms.uSun.value.set(...light.towardsSun);
      uniforms.uSunColour.value.setRGB(...light.sun);
      uniforms.uDay.value = light.day;
      starLight.opacity = light.stars;
      stars.visible = light.stars > 0.01;
    },
  };
};
