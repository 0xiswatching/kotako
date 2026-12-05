import {
  Color,
  DirectionalLight,
  Fog,
  HemisphereLight,
  Mesh,
  MeshLambertMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  PointLight,
  Scene,
  WebGLRenderer,
} from "three";

import type { Weather } from "../../world/weather.ts";
import { createRig, sideAt } from "./camera.ts";
import type { Rig } from "./camera.ts";
import { createGround } from "./ground.ts";
import { toGround } from "./island.ts";
import { lightAt } from "./light.ts";
import { approach, clamp, turnBetween } from "./maths.ts";
import { LAMP_GLASS } from "./palette.ts";
import { createPikku } from "./pikku.ts";
import { buildScenery } from "./scenery.ts";
import { createSky } from "./sky.ts";
import type { Staged } from "./staging.ts";
import { buildTerrain } from "./terrain.ts";
import { createWater } from "./water.ts";

/**
 * The island as a scene: the ground, the sea and the sky, the one sun over
 * them, and Pikku. It is built once, and then each frame it is told what the
 * world is like and draws it.
 */

/** Everything a frame needs to know about the world. */
export interface View {
  /** The hour on Pikku's clock. */
  hour: number;
  weather: Weather;
  pikku: Staged;
}

export interface Stage {
  /** Matches the picture to its size on screen. Call when that changes. */
  resize: () => void;
  /**
   * Draws one frame. `seconds` drives everything that moves on its own, so
   * holding it still holds the sea, the walk and the rest still. `elapsed`
   * is how long it has been since the last frame.
   */
  render: (view: View, seconds: number, elapsed: number) => void;
  /** The camera, for a visitor to move. */
  rig: Rig;
  /** Lets go of everything the scene holds on the graphics card. */
  dispose: () => void;
}

/** Sharper than this costs a lot for little gain. */
const MAX_PIXEL_RATIO = 2;
/** How wide the camera sees, in degrees, on a wide screen and a tall one. */
const FIELD_WIDE = 32;
const FIELD_TALL = 44;
/** How far away the haze starts to hide things, and where it hides them. */
const HAZE_FROM = 260;
const HAZE_FULL = 2400;

/** A light is this many times its colour to light a thing its own colour. */
const FULL = Math.PI;

/** How brightly a lamp lights what is near it, and how far its light goes. */
const LAMP_POWER = 14;
const LAMP_REACH = 14;

const SHADOW_MAP = 2048;
/** How far the sun stands off from what it lights, in metres. */
const SUN_DISTANCE = 300;
/** How quickly Pikku turns to face a new way. */
const TURN_RATE = 5;
/** How far ahead and behind the ground is felt for its slope, in metres. */
const SLOPE_REACH = 0.4;

export const createStage = (canvas: HTMLCanvasElement): Stage => {
  const renderer = new WebGLRenderer({ antialias: true, canvas });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;

  const scene = new Scene();
  const haze = new Fog(0xff_ff_ff, HAZE_FROM, HAZE_FULL);
  scene.fog = haze;

  const camera = new PerspectiveCamera(FIELD_WIDE, 1, 0.3, 6000);
  const rig = createRig();

  const ground = createGround();
  const matte = new MeshLambertMaterial({ vertexColors: true });
  const terrain = new Mesh(buildTerrain(ground), matte);
  terrain.receiveShadow = true;
  terrain.castShadow = true;
  scene.add(terrain);

  const scenery = buildScenery(ground);
  const things = new Mesh(scenery.solid, matte);
  things.receiveShadow = true;
  things.castShadow = true;
  const lit = new MeshLambertMaterial({
    emissive: new Color(...LAMP_GLASS),
    emissiveIntensity: 0,
    vertexColors: true,
  });
  const glass = new Mesh(scenery.glass, lit);
  const lamps = scenery.lamps.map(([x, y, z]) => {
    const lamp = new PointLight(new Color(...LAMP_GLASS), 0, LAMP_REACH, 2);
    lamp.position.set(x, y, z);
    return lamp;
  });
  scene.add(things, glass, ...lamps);

  const water = createWater(ground);
  scene.add(water.sea, water.pool);

  const sky = createSky();
  scene.add(sky.group);

  const glow = new HemisphereLight(0xff_ff_ff, 0xff_ff_ff, FULL);
  const sun = new DirectionalLight(0xff_ff_ff, FULL);
  sun.castShadow = true;
  sun.shadow.mapSize.set(SHADOW_MAP, SHADOW_MAP);
  sun.shadow.radius = 2.5;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  scene.add(glow, sun, sun.target);

  const pikku = createPikku();
  scene.add(pikku.group);
  let heading: number | null = null;

  const resize = (): void => {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (width === 0 || height === 0) {
      return;
    }
    renderer.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO)
    );
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.fov = camera.aspect < 1.2 ? FIELD_TALL : FIELD_WIDE;
    camera.updateProjectionMatrix();
  };

  const light = (view: View): void => {
    const now = lightAt(view.hour, view.weather);
    glow.color.setRGB(...now.sky);
    glow.groundColor.setRGB(...now.bounce);
    sun.color.setRGB(...now.sun);
    sky.update(now);
    haze.color.setRGB(...now.horizon);
    lit.emissiveIntensity = now.lamps * 1.6;
    for (const lamp of lamps) {
      lamp.intensity = now.lamps * LAMP_POWER;
      lamp.visible = now.lamps > 0;
    }
    (scene.background as Color | null)?.setRGB(...now.horizon);
    const [x, y, z] = now.towardsSun;
    sun.position.set(
      sun.target.position.x + x * SUN_DISTANCE,
      sun.target.position.y + y * SUN_DISTANCE,
      sun.target.position.z + z * SUN_DISTANCE
    );
  };

  const placePikku = (view: View, seconds: number, elapsed: number): void => {
    const spot = toGround(view.pikku.at);
    const y = ground.standingAt(spot.x, spot.z);
    // The scene turns the other way round the upright from the map.
    const wanted = -view.pikku.heading;
    heading =
      heading === null || elapsed <= 0
        ? wanted
        : heading + turnBetween(heading, wanted) * approach(TURN_RATE, elapsed);
    const ahead = ground.standingAt(
      spot.x + Math.cos(heading) * SLOPE_REACH,
      spot.z - Math.sin(heading) * SLOPE_REACH
    );
    const behind = ground.standingAt(
      spot.x - Math.cos(heading) * SLOPE_REACH,
      spot.z + Math.sin(heading) * SLOPE_REACH
    );
    pikku.group.position.set(spot.x, y, spot.z);
    pikku.group.rotation.y = heading;
    pikku.update(
      {
        kind: view.pikku.kind,
        slope: (ahead - behind) / (SLOPE_REACH * 2),
        stance: view.pikku.stance,
      },
      seconds,
      elapsed
    );
  };

  const frame = (view: View, elapsed: number): void => {
    const at = pikku.group.position;
    const framing = rig.frame(
      {
        heading: view.pikku.heading,
        side: sideAt(
          view.pikku.at,
          view.pikku.heading,
          view.pikku.stance === "walking"
        ),
        x: at.x,
        y: at.y,
        z: at.z,
      },
      elapsed,
      ground.heightAt
    );
    camera.position.set(...framing.position);
    camera.lookAt(...framing.target);
    sky.group.position.copy(camera.position);

    // The sun's shadows are kept sharp around whatever is being looked at.
    const reach = clamp(framing.distance * 1.5 + 14, 22, 200);
    sun.target.position.set(...framing.target);
    const shade = sun.shadow.camera;
    shade.left = -reach;
    shade.right = reach;
    shade.top = reach;
    shade.bottom = -reach;
    shade.near = 1;
    shade.far = SUN_DISTANCE * 2;
    shade.updateProjectionMatrix();
  };

  scene.background = new Color();

  return {
    dispose: () => {
      renderer.dispose();
      scene.traverse((thing) => {
        if (thing instanceof Mesh) {
          (thing.geometry as { dispose: () => void }).dispose();
        }
      });
    },
    render: (view, seconds, elapsed) => {
      placePikku(view, seconds, elapsed);
      frame(view, elapsed);
      light(view);
      water.update(seconds);
      renderer.render(scene, camera);
    },
    resize,
    rig,
  };
};
