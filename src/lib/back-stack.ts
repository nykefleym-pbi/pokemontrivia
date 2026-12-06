import { useEffect, useRef } from "react";

/**
 * The phone's back button goes back ONE level (Paul 2026-12-01): an open sheet,
 * full-screen panel or battle guard each holds a history entry, and Back closes
 * the top one only. One popstate listener for all of them, so closing a sheet
 * from its own button (which removes its entry with history.back()) can't be
 * mistaken for a Back press by the layer under it, e.g. a battle's forfeit guard.
 */
type Layer = { id: number; onBack: () => void };

const stack: Layer[] = [];
// time-based so entries left from before a reload always sort below new layers
let nextId = Date.now();
// Entries we removed ourselves with history.back(): their popstate is not a Back press.
let pending: number[] = [];
let listening = false;

function onPop(e: PopStateEvent) {
  // Ours: history landed below an entry we released (ids only grow). A newer layer on top, or a
  // synthetic popstate that doesn't move history, is not.
  const at = typeof window.history.state?.backLayer === "number" ? window.history.state.backLayer : 0;
  const mine = pending.findIndex((id) => at < id);
  if (mine >= 0) {
    pending.splice(mine, 1);
    return;
  }
  // Layers are pushed in id order, so Back closes every layer above the entry it landed on.
  // A leftover entry (a layer closed under another) closes nothing: that Back press is spent on it.
  const landed = typeof e.state?.backLayer === "number" ? e.state.backLayer : 0;
  const closing = stack.filter((l) => l.id > landed).reverse();
  for (let i = stack.length - 1; i >= 0; i--) if (stack[i].id > landed) stack.splice(i, 1);
  for (const l of closing) l.onBack();
}

/** Put a layer on top. Returns release(), for when the layer closes by itself. */
export function pushBackLayer(onBack: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  if (!listening) {
    window.addEventListener("popstate", onPop);
    listening = true;
  }
  const layer: Layer = { id: nextId++, onBack };
  stack.push(layer);
  window.history.pushState({ backLayer: layer.id }, "");
  return () => {
    const i = stack.indexOf(layer);
    if (i < 0) return; // Back already took it
    stack.splice(i, 1);
    // shortcut: only the top entry is removed; a layer closed under another (rare) leaves an inert entry that eats one Back press.
    // Checked a tick later: a layer closed on the way to another screen (Send challenge, Play) must not
    // step Back after the router's push, or it undoes that navigation (friend battles bounced to Profile, 2026-12-06).
    setTimeout(() => {
      if (window.history.state?.backLayer !== layer.id) return;
      pending.push(layer.id);
      window.history.back();
    }, 0);
  };
}

/** While `active`, Back calls `onBack` instead of leaving the screen. */
export function useBackLayer(active: boolean, onBack: () => void) {
  const cb = useRef(onBack);
  cb.current = onBack;
  useEffect(() => {
    if (!active) return;
    return pushBackLayer(() => cb.current());
  }, [active]);
}

/** Test hook: drop every layer. */
export function resetBackStack() {
  stack.length = 0;
  pending = [];
}
