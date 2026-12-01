import { useEffect, useRef } from "react";
import { pushBackLayer } from "@/lib/back-stack";

/**
 * Traps the browser/Android back button while a battle is active so a stray
 * back press can't silently abandon the run (feedback 2286b6fc).
 *
 * While `active`, the guard is a back-stack layer (lib/back-stack.ts): Back takes it,
 * it puts itself straight back and calls `onBackAttempt` (usually the Leave battle
 * sheet). Sheets opened over the battle sit above it, so Back closes them first.
 */
export function useForfeitGuard(active: boolean, onBackAttempt: () => void) {
  const cb = useRef(onBackAttempt);
  cb.current = onBackAttempt;

  useEffect(() => {
    if (!active) return;
    let release = () => {};
    const arm = () => {
      release = pushBackLayer(() => {
        arm();
        cb.current();
      });
    };
    arm();
    return () => release();
  }, [active]);
}
