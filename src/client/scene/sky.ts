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

const FRAGMENT = `
  uniform vec3 uZenith;
  uniform vec3 uHorizon;
  varying vec3 vDirection;
  void main() {
    float height = clamp(vDirection.y, 0.0, 1.0);
    gl_FragColor = vec4(mix(uHorizon, uZenith, pow(height, 0.55)), 1.0);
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
    uHorizon: { value: new Color() },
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
      starLight.opacity = light.stars;
      stars.visible = light.stars > 0.01;
    },
  };
};
