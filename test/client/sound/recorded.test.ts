import { describe, expect, it } from "bun:test";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

import { BEDS, SILENCE } from "../../../src/client/sound/mix.ts";
import { POPS, RECORDED } from "../../../src/client/sound/recorded.ts";

const FOLDER = path.resolve(
  import.meta.dirname,
  "../../../src/client/sound/recorded"
);

/** The most the whole set may weigh: it is fetched over a phone's line. */
const MOST_BYTES = 2_500_000;

/** How an mp3 begins: with a frame's sync bits, or with a tag. */
const isMp3 = (file: string): boolean => {
  const [first = 0, second = 0, third = 0] = readFileSync(file);
  const frame = first === 0xff && second >= 0xe0;
  const tag = first === 0x49 && second === 0x44 && third === 0x33;

  return frame || tag;
};

const kept = readdirSync(FOLDER).map((name) => path.join(FOLDER, name));

describe("the reef's recordings", () => {
  it("have one for every sound there is a level for, and one for each pop", () => {
    expect(Object.keys(RECORDED).toSorted()).toStrictEqual(
      [...BEDS].toSorted()
    );
    expect(Object.keys(SILENCE).toSorted()).toStrictEqual([...BEDS].toSorted());
    expect(Object.keys(POPS).toSorted()).toStrictEqual(["open", "shut"]);
  });

  it("are each at an address of their own", () => {
    const addresses = [...Object.values(RECORDED), ...Object.values(POPS)];

    expect(new Set(addresses).size).toBe(BEDS.length + 2);
    expect(
      addresses.filter((address) => !address.includes(".mp3"))
    ).toStrictEqual([]);
  });

  it("are all in the folder, with nothing there that is not used", () => {
    const wanted = [...BEDS, "pop-open", "pop-shut"]
      .map((name) => path.join(FOLDER, `${name}.mp3`))
      .toSorted();

    expect(kept.toSorted()).toStrictEqual(wanted);
    expect(wanted.filter((file) => !existsSync(file))).toStrictEqual([]);
  });

  it("are mp3s, and small enough together to send to a phone", () => {
    const bytes = kept.map((file) => statSync(file).size);
    let total = 0;

    for (const size of bytes) {
      total += size;
    }

    expect(kept.filter((file) => !isMp3(file))).toStrictEqual([]);
    expect(Math.min(...bytes)).toBeGreaterThan(500);
    expect(total).toBeLessThan(MOST_BYTES);
  });
});
