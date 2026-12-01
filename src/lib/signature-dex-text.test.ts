import { describe, expect, it } from "vitest";
import { SIGNATURE_DEX_TEXT } from "./signature-dex-text";
import { SIG_ENGINE_DEX_IDS } from "./signature-abilities";

describe("Pokédex signature text", () => {
  it("covers exactly the legendaries and mythicals that have a signature ability", () => {
    expect(Object.keys(SIGNATURE_DEX_TEXT).map(Number).sort((a, b) => a - b)).toEqual([...SIG_ENGINE_DEX_IDS].sort((a, b) => a - b));
  });
});
