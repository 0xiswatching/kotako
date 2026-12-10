import { describe, expect, it } from "bun:test";

import {
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
  Vector3,
} from "three";

import { heightAt } from "../../../src/client/scene/ground.ts";
import {
  colourFor,
  createVisitors,
  lookFor,
  placeVisitor,
} from "../../../src/client/scene/visitors.ts";
import type { VisitorView } from "../../../src/client/scene/visitors.ts";
import { GESTURE_SHOWN_MS, besideKotako } from "../../../src/world/fish.ts";
import type { Gesture, VisitorFish } from "../../../src/world/fish.ts";

const KOTAKO = { x: 400, y: 300 };
const NOW = 10_000_000;

const FISH: VisitorFish = {
  follows: false,
  from: { x: 380, y: 300 },
  gesture: null,
  hue: 0.3,
  id: "one",
  pattern: 0,
  setOff: NOW - 60_000,
  to: { x: 380, y: 300 },
};

const view = (
  fish: readonly VisitorFish[],
  yours: string | null = null
): VisitorView => ({
  fish,
  kotako: KOTAKO,
  now: NOW,
  yours,
});

/** A fish some way into doing something. */
const doing = (
  kind: Gesture,
  into = 0.5,
  fish: Partial<VisitorFish> = {}
): VisitorFish => ({
  ...FISH,
  gesture: { at: NOW - GESTURE_SHOWN_MS * into, kind },
  ...fish,
});

/** How many of a mesh's copies are drawn at a size. */
const showing = (mesh: InstancedMesh): number => {
  const matrix = new Matrix4();
  const size = new Vector3();
  let shown = 0;

  for (let index = 0; index < mesh.count; index += 1) {
    mesh.getMatrixAt(index, matrix);
    size.setFromMatrixScale(matrix);
    shown += size.x > 0 ? 1 : 0;
  }

  return shown;
};

describe("a visitor's fish's colour", () => {
  it("is the colour round the wheel it was given, as light as asked", () => {
    const [red, green, blue] = colourFor(0, 0.5);
    const pale = colourFor(0, 0.8);

    expect(red).toBeGreaterThan(green);
    expect(green).toBeCloseTo(blue);
    expect(pale[1]).toBeGreaterThan(green);
  });

  it("goes all the way round the wheel", () => {
    const sides = [0, 1 / 6, 2 / 6, 3 / 6, 4 / 6, 5 / 6, -1 / 6].map((hue) =>
      colourFor(hue + 0.05, 0.5).join(",")
    );

    expect(new Set(sides).size).toBe(6);
  });

  it("is in one of four builds, each with an eye", () => {
    const looks = [0, 1, 2, 3].map((pattern) => lookFor(0.4, pattern));

    expect(looks.every((look) => look.eyed)).toBeTruthy();
    expect(new Set(looks.map((look) => look.long)).size).toBe(4);
    expect(looks[1]?.band).toBeDefined();
    expect(looks[2]?.rings).toBeDefined();
  });
});

describe("where a visitor's fish is drawn", () => {
  it("is over the sand where it is, faced the way it was", () => {
    const placed = placeVisitor(FISH, view([FISH]), 0, 1.2);

    expect(placed.at).toStrictEqual(FISH.to);
    expect(placed.heading).toBe(1.2);
    expect(placed.moving).toBeFalsy();
    expect(placed.lift).toBeGreaterThan(heightAt(FISH.to));
  });

  it("faces the way it swims, and Kotako when it keeps by Kotako", () => {
    const going = { ...FISH, setOff: NOW - 100, to: { x: 380, y: 400 } };
    const by = { ...FISH, follows: true, from: besideKotako("one", KOTAKO) };

    expect(placeVisitor(going, view([going]), 0, 0).heading).toBeCloseTo(
      Math.PI / 2
    );
    expect(placeVisitor(going, view([going]), 0, 0).moving).toBeTruthy();
    expect(placeVisitor(by, view([by]), 0, 0).moving).toBeFalsy();
  });

  it("goes round in a loop, and up over the top of it", () => {
    const looping = doing("loop");
    const placed = placeVisitor(looping, view([looping]), 0, 0);
    const still = placeVisitor(FISH, view([FISH]), 0, 0);

    expect(placed.pitch).toBeCloseTo(Math.PI);
    expect(placed.lift).toBeGreaterThan(still.lift);
  });

  it("goes over to Kotako to nudge it, and back", () => {
    const nudging = doing("nudge", 0.4);
    const over = placeVisitor(nudging, view([nudging]), 0, 0);
    const done = doing("nudge", 0.95);

    expect(Math.abs(over.at.x - KOTAKO.x)).toBeLessThan(10);
    expect(placeVisitor(done, view([done]), 0, 0).at).toStrictEqual(FISH.to);
  });

  it("has nothing on once what it did is over", () => {
    const over = doing("loop", 1.5);

    expect(placeVisitor(over, view([over]), 0, 0).pitch).toBe(0);
  });
});

describe("the visitors' fish, drawn", () => {
  it("are none while there are none, and each once there are some", () => {
    const visitors = createVisitors(new MeshLambertMaterial());
    visitors.update(view([]), 0, 0);

    const meshes = (): number =>
      visitors.group.children.filter(
        (child) => child instanceof Mesh && !(child instanceof InstancedMesh)
      ).length;

    const before = meshes();
    visitors.update(view([FISH, { ...FISH, id: "two", pattern: 2 }]), 1, 0);
    const after = meshes();
    visitors.update(view([FISH]), 2, 0);
    visitors.dispose();

    // The mark over the viewer's own, and the ring round it, are meshes of
    // their own, and are always there.
    expect([before, after, meshes()]).toStrictEqual([2, 3, 3]);
  });

  it("marks the viewer's own fish, and no other", () => {
    const visitors = createVisitors(new MeshLambertMaterial());

    const mark = visitors.group.children.find(
      (child) => child instanceof Mesh && child.geometry.type === "ConeGeometry"
    );

    visitors.update(view([FISH], "someone-else"), 0, 0);
    const notMine = mark?.visible;
    visitors.update(view([FISH], FISH.id), 0, 0);

    expect(notMine).toBeFalsy();
    expect(mark?.visible).toBeTruthy();
  });

  it("give where the viewer's own fish is, for the camera to ride behind", () => {
    const visitors = createVisitors(new MeshLambertMaterial());
    const others = visitors.update(view([FISH], "someone-else"), 0, 0);
    const mine = visitors.update(view([FISH], FISH.id), 0, 0);

    expect(others).toBeNull();
    expect(mine?.y).toBeGreaterThan(0);
    expect(Number.isFinite(mine?.heading)).toBeTruthy();
  });

  it("grow the viewer's own mark as the camera pulls back, to be found", () => {
    const visitors = createVisitors(new MeshLambertMaterial());

    const mark = visitors.group.children.find(
      (child) => child instanceof Mesh && child.geometry.type === "ConeGeometry"
    );

    visitors.update(view([FISH], FISH.id), 0, 4);
    const near = mark?.scale.x;
    visitors.update(view([FISH], FISH.id), 0, 40);
    const far = mark?.scale.x;
    visitors.update(view([FISH], FISH.id), 0, 4000);

    expect([near, far, mark?.scale.x]).toStrictEqual([1, 5, 8]);
  });

  it("blow bubbles and leave sea glass that are seen while it lasts", () => {
    const visitors = createVisitors(new MeshLambertMaterial());

    const [bubbles, glass] = visitors.group.children.filter(
      (child): child is InstancedMesh => child instanceof InstancedMesh
    );

    if (!(bubbles && glass)) {
      throw new Error("There are no bubbles or no sea glass.");
    }

    visitors.update(
      view([
        doing("bubbles", 0.3),
        doing("glass", 0.3, { id: "two" }),
        doing("loop", 0.3, { id: "three" }),
      ]),
      0,
      0
    );
    const blown = [showing(bubbles), showing(glass)];
    visitors.update(view([doing("bubbles", 1.2)]), 1, 0);

    expect(blown[0]).toBeGreaterThan(0);
    expect(blown[1]).toBe(1);
    expect([showing(bubbles), showing(glass)]).toStrictEqual([0, 0]);
  });

  it("show no more of what they do than there is room for", () => {
    const visitors = createVisitors(new MeshLambertMaterial());

    const many = Array.from({ length: 12 }, (_, index) => [
      doing("bubbles", 0.3, { id: `b${index}` }),
      doing("glass", 0.3, { id: `g${index}` }),
    ]).flat();

    expect(() => {
      visitors.update(view(many), 0, 0);
    }).not.toThrow();
  });
});
