// The battlefield catalogue is hand-maintained against the art on disk, and every
// way it can drift is silent at runtime: a missing file is a blank field, a
// duplicate id makes one battlefield unreachable, and a saved preference pointing
// at a removed entry would draw nothing at all.
import { describe, it, expect } from "vitest";
import { existsSync } from "node:fs";
import { VERSUS_BACKDROPS, DEFAULT_VERSUS_BACKDROP_ID, versusBackdrop, battleFieldSrc } from "@/lib/versus-backdrops";

describe("the battlefield catalogue", () => {
  it("has art on disk for every battlefield", () => {
    const missing = VERSUS_BACKDROPS.filter((b) => !existsSync(`public${battleFieldSrc(b.id)}`));
    expect(missing.map((b) => b.id)).toEqual([]);
  });

  it("has unique ids", () => {
    const ids = VERSUS_BACKDROPS.map((b) => b.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("includes the default", () => {
    expect(VERSUS_BACKDROPS.some((b) => b.id === DEFAULT_VERSUS_BACKDROP_ID)).toBe(true);
  });
});

describe("versusBackdrop", () => {
  it("falls back to Forest when the player has never picked", () => {
    expect(versusBackdrop(null).label).toBe("Forest");
    expect(versusBackdrop(undefined).label).toBe("Forest");
  });

  it("falls back to Forest for an id whose art has since been removed", () => {
    expect(versusBackdrop("a-backdrop-that-was-deleted").id).toBe(DEFAULT_VERSUS_BACKDROP_ID);
  });

  it("returns the chosen one otherwise", () => {
    expect(versusBackdrop("under-the-sea").label).toBe("Under the Sea");
  });
});
