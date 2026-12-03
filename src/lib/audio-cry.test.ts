import { describe, expect, it } from "vitest";
import { showdownCryId } from "./audio";

describe("showdownCryId (the iPhone MP3 cry fallback)", () => {
  it("matches Showdown's cry file names", () => {
    expect(showdownCryId(25, "Pikachu")).toBe("pikachu");
    expect(showdownCryId(122, "Mr. Mime")).toBe("mrmime");
    expect(showdownCryId(29, "Nidoran♀")).toBe("nidoranf");
    expect(showdownCryId(669, "Flabébé")).toBe("flabebe");
    expect(showdownCryId(785, "Tapu Koko")).toBe("tapukoko");
    // A default form in the roster name is dropped.
    expect(showdownCryId(386, "Deoxys Normal")).toBe("deoxys");
    expect(showdownCryId(925, "Maushold Family Of Four")).toBe("maushold");
  });
});
