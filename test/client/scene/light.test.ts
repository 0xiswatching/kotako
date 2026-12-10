import { describe, expect, it } from "bun:test";

import {
  heatAt,
  lampGlowAt,
  lightAt,
  mistAt,
  shaftsAt,
  underWater,
} from "../../../src/client/scene/light.ts";
import type { Rgb } from "../../../src/client/scene/palette.ts";
import { SUNRISE, SUNSET } from "../../../src/world/daylight.ts";

const brightness = (colour: Rgb): number => colour[0] + colour[1] + colour[2];

const FULL = { lit: 1, waxing: true };
const HALF = { lit: 0.5, waxing: true };
const NEW = { lit: 0, waxing: true };

/** How brightly the stars show at an hour of a dry night with no moon. */
const stars = (hour: number): number => lightAt(hour, "calm", NEW).stars;

describe("the light over the island", () => {
  it("has the sun rise in the east, cross the south and set in the west", () => {
    const morning = lightAt(SUNRISE + 1, "calm").towardsSun;
    const noon = lightAt((SUNRISE + SUNSET) / 2, "calm").towardsSun;
    const evening = lightAt(SUNSET - 1, "calm").towardsSun;

    expect(morning[0]).toBeGreaterThan(0.8);
    expect(evening[0]).toBeLessThan(-0.8);
    expect(noon[2]).toBeGreaterThan(0.4);
    expect(noon[1]).toBeGreaterThan(morning[1]);
  });

  it("always comes from above, by day and by night", () => {
    const heights = Array.from(
      { length: 48 },
      (_, half) => lightAt(half / 2, "calm").towardsSun[1]
    );

    expect(Math.min(...heights)).toBeGreaterThan(0.1);
  });

  it("is brightest in the middle of the day and dim at night", () => {
    const noon = lightAt(12, "calm");
    const midnight = lightAt(0, "calm");

    expect(brightness(noon.sun)).toBeGreaterThan(brightness(midnight.sun) * 2);
    expect(brightness(noon.sky)).toBeGreaterThan(brightness(midnight.sky) * 3);
  });

  it("goes out altogether for a moment as the sun and the moon change over", () => {
    expect(brightness(lightAt(SUNRISE, "calm").sun)).toBeCloseTo(0);
    expect(brightness(lightAt(SUNSET, "calm").sun)).toBeCloseTo(0);
  });

  it("dims the sun in the rain and hides the stars", () => {
    const clear = lightAt(13, "calm");
    const rain = lightAt(13, "surge");

    expect(brightness(rain.sun)).toBeLessThan(brightness(clear.sun) / 2);
    expect(lightAt(23, "calm", NEW).stars).toBe(1);
    expect(lightAt(23, "surge", NEW).stars).toBe(0);
  });

  it("hazes the horizon and yellows the sun on a hot day, and leaves the sky be", () => {
    const clear = lightAt(13, "calm");
    const hot = lightAt(13, "warm");

    // Sandier down at the horizon: more red in it, and less blue.
    expect(hot.horizon[0]).toBeGreaterThan(clear.horizon[0]);
    expect(hot.horizon[2]).toBeLessThan(clear.horizon[2]);
    expect(hot.sun[2] / hot.sun[0]).toBeLessThan(clear.sun[2] / clear.sun[0]);
    expect(hot.zenith).toStrictEqual(clear.zenith);
    expect(hot.sky).toStrictEqual(clear.sky);
  });

  it("keeps nearly all of the sun on a hot day, where rain takes most of it", () => {
    const clear = lightAt(13, "calm");
    const hot = lightAt(13, "warm");
    const rain = lightAt(13, "surge");

    expect(brightness(hot.sun)).toBeGreaterThan(brightness(clear.sun) * 0.9);
    expect(brightness(hot.sun)).toBeGreaterThan(brightness(rain.sun) * 2);
    expect(hot.bounce).toStrictEqual(clear.bounce);
  });

  it("takes an hour past the end of the clock for the middle of the night", () => {
    const midnight = lightAt(0, "calm");
    const past = lightAt(25, "calm");

    expect(past.sun).toStrictEqual(midnight.sun);
    expect(past.sky).toStrictEqual(midnight.sky);
    expect(past.zenith).toStrictEqual(midnight.zenith);
    expect(past.horizon).toStrictEqual(midnight.horizon);
    expect(past.day).toBe(0);
  });

  it("is darker at night the less of the moon is lit", () => {
    const full = lightAt(0, "calm", FULL);
    const half = lightAt(0, "calm", HALF);
    const dark = lightAt(0, "calm", NEW);

    expect(brightness(half.sun)).toBeLessThan(brightness(full.sun));
    expect(brightness(dark.sun)).toBeLessThan(brightness(half.sun) * 0.6);
    expect(brightness(dark.sky)).toBeLessThan(brightness(full.sky));
    // The darkest night is still one the island can be seen by.
    expect(brightness(dark.sky)).toBeGreaterThan(brightness(full.sky) * 0.7);
  });

  it("is the same by day whatever the moon is doing", () => {
    expect(lightAt(13, "calm", NEW).sun).toStrictEqual(
      lightAt(13, "calm", FULL).sun
    );
    expect(lightAt(13, "calm", NEW).sky).toStrictEqual(
      lightAt(13, "calm", FULL).sky
    );
  });

  it("lets the stars go little by little over the hour before sunrise", () => {
    // Every hundredth of an hour from four in the morning to six.
    const hours = Array.from({ length: 201 }, (_, step) => 4 + step / 100);

    const steps = hours
      .slice(1)
      .map((hour, index) => Math.abs(stars(hour) - stars(hours[index] ?? 4)));

    expect(stars(SUNRISE - 1)).toBe(1);
    expect(stars(SUNRISE)).toBeCloseTo(0);
    expect(Math.max(...steps)).toBeLessThan(0.02);
  });

  it("leaves fewer stars to be seen the brighter the moon is", () => {
    expect(lightAt(23, "calm", FULL).stars).toBeLessThan(
      lightAt(23, "calm", HALF).stars
    );
    expect(lightAt(23, "calm", FULL).stars).toBeGreaterThan(0.5);
  });

  it("shows the moon after dark, and not by day or through the rain", () => {
    expect(lightAt(0, "calm", HALF).moonShown).toBe(1);
    expect(lightAt(13, "calm", HALF).moonShown).toBe(0);
    expect(lightAt(0, "surge", HALF).moonShown).toBe(0);
    expect(lightAt(SUNSET + 0.5, "calm", HALF).moonShown).toBeGreaterThan(0);
    expect(lightAt(SUNSET + 0.5, "calm", HALF).moonShown).toBeLessThan(1);
  });

  it("draws the moon low, the way its light comes from", () => {
    const night = lightAt(0, "calm", HALF);
    const [x, y, z] = night.towardsMoon;
    const [lightX, , lightZ] = night.towardsSun;

    expect(Math.hypot(x, y, z)).toBeCloseTo(1);
    // Low enough to be in the picture from the ground.
    expect(y).toBeLessThan(0.2);
    expect(y).toBeGreaterThan(0.1);
    expect(Math.atan2(z, x)).toBeCloseTo(Math.atan2(lightZ, lightX));
  });

  it("lights the lamps from dusk until dawn", () => {
    expect(lampGlowAt(12)).toBe(0);
    expect(lampGlowAt(21)).toBe(1);
    expect(lampGlowAt(2)).toBe(1);
    expect(lightAt(12, "calm").stars).toBe(0);
  });

  it("shimmers with heat in the afternoon, and not in the cool of the day", () => {
    expect(heatAt(6)).toBe(0);
    expect(heatAt(14)).toBeGreaterThan(0.9);
    expect(heatAt(21)).toBe(0);
  });

  it("is misty at dawn, clear by mid-morning, and misty again in rain", () => {
    expect(mistAt(6.1, "calm")).toBeCloseTo(1);
    expect(mistAt(10, "calm")).toBe(0);
    expect(mistAt(3, "calm")).toBe(0);
    expect(mistAt(14, "surge")).toBeGreaterThan(0.4);
    expect(mistAt(6.1, "warm")).toBeLessThan(mistAt(6.1, "calm"));
  });

  it("knows the day from the night", () => {
    expect(lightAt(12, "calm").day).toBe(1);
    expect(lightAt(23, "calm").day).toBe(0);
    expect(lightAt(SUNRISE - 0.5, "calm").day).toBe(0);
  });

  it("pours in shafts when the sun is low, faintly at noon, never in rain", () => {
    const early = shaftsAt(SUNRISE + 1.5, "calm");
    const noon = shaftsAt((SUNRISE + SUNSET) / 2, "calm");

    expect(early).toBeGreaterThan(noon * 1.5);
    expect(noon).toBeGreaterThan(0);
    expect(shaftsAt(SUNRISE + 1.5, "surge")).toBe(0);
    expect(shaftsAt(1, "calm")).toBeLessThan(noon);
  });
});

describe("the light under the sea", () => {
  const noon = (SUNRISE + SUNSET) / 2;

  it("has the red taken out of whatever comes down through the water", () => {
    const above = lightAt(noon, "calm");
    const below = underWater(above);

    expect(below.sun[0] / above.sun[0]).toBeLessThan(0.7);
    expect(below.sun[2]).toBeCloseTo(above.sun[2], 5);
    expect(below.sky[0] / above.sky[0]).toBeLessThan(0.7);
    expect(below.bounce[1]).toBeLessThan(above.bounce[1]);
    expect(below.towardsSun).toStrictEqual(above.towardsSun);
  });

  it("is the colour of the water all round: bright by day, dark by night", () => {
    const day = underWater(lightAt(noon, "calm"));
    const night = underWater(lightAt(1, "calm"));

    expect(brightness(day.horizon)).toBeGreaterThan(
      brightness(night.horizon) * 2
    );
    // Blue and green, and never the pale of a sky.
    expect(day.horizon[2]).toBeGreaterThan(day.horizon[0] * 2);
    expect(night.horizon[2]).toBeGreaterThan(night.horizon[0] * 2);
    // Overhead is the underside of the surface, which is the brighter.
    expect(brightness(day.zenith)).toBeGreaterThan(brightness(day.horizon));
    expect(brightness(night.zenith)).toBeGreaterThan(brightness(night.horizon));
  });

  it("is darker water under a surge than on a calm day", () => {
    expect(brightness(underWater(lightAt(noon, "surge")).horizon)).toBeLessThan(
      brightness(underWater(lightAt(noon, "calm")).horizon)
    );
  });

  it("shows neither the moon nor a star, and has more glow by night for it", () => {
    const above = lightAt(1, "calm", NEW);
    const below = underWater(above);

    expect(above.stars).toBeGreaterThan(0);
    expect(below.stars).toBe(0);
    expect(below.moonShown).toBe(0);
    expect(below.sky[2]).toBeGreaterThan(above.sky[2]);
    // By day the glow is the sky's own, and no more.
    expect(underWater(lightAt(noon, "calm")).sky[2]).toBeCloseTo(
      lightAt(noon, "calm").sky[2],
      5
    );
  });
});
