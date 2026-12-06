// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { pushBackLayer, resetBackStack } from "@/lib/back-stack";

const back = () =>
  new Promise<void>((r) => {
    window.addEventListener("popstate", () => setTimeout(r, 0), { once: true });
    window.history.back();
  });

afterEach(() => resetBackStack());

describe("back-stack: the phone's Back goes one level (Paul 2026-12-01)", () => {
  it("Back closes only the top layer", async () => {
    const a = vi.fn(), b = vi.fn();
    pushBackLayer(a);
    pushBackLayer(b);
    await back();
    expect(b).toHaveBeenCalledTimes(1);
    expect(a).not.toHaveBeenCalled();
    await back();
    expect(a).toHaveBeenCalledTimes(1);
  });
  it("closing a sheet by its own button is not a Back press for the layer under it", async () => {
    const guard = vi.fn(), sheet = vi.fn();
    pushBackLayer(guard);
    const release = pushBackLayer(sheet);
    await new Promise<void>((r) => {
      window.addEventListener("popstate", () => setTimeout(r, 0), { once: true });
      release();
    });
    expect(guard).not.toHaveBeenCalled();
    expect(sheet).not.toHaveBeenCalled();
    await back();
    expect(guard).toHaveBeenCalledTimes(1);
  });
  it("closing a sheet on the way to another screen does not undo that navigation", async () => {
    const sheet = vi.fn();
    const release = pushBackLayer(sheet);
    release();
    window.history.pushState({ route: "/pvp/x" }, "", "/pvp/x"); // the router's push, same tick
    const popped = vi.fn();
    window.addEventListener("popstate", popped);
    await new Promise((r) => setTimeout(r, 30));
    window.removeEventListener("popstate", popped);
    expect(popped).not.toHaveBeenCalled();
    expect(window.history.state).toEqual({ route: "/pvp/x" });
    expect(sheet).not.toHaveBeenCalled();
  });
});