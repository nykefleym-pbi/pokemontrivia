/**
 * The loading state (Paul 2026-11-30: no Poké Ball loading screen). Only where there is no
 * screen to open yet; everywhere else the real screen opens at once and loads behind itself.
 */
export function NaLoading({ label, sub = "Getting ready…" }: { label?: string; sub?: string }) {
  return (
    <div className="na-bg-night flex h-full w-full flex-col items-center justify-center gap-3 safe-x" role="status" aria-live="polite">
      {label && <p className="na-display-s text-foreground">{label}</p>}
      <span className="block h-1.5 w-40 overflow-hidden rounded-full bg-white/10" aria-hidden>
        <span className="na-fill-gold block h-full w-1/3 rounded-full motion-safe:animate-[na-loadbar_1.1s_ease-in-out_infinite]" />
      </span>
      <p className="na-caption text-text-secondary">{sub}</p>
    </div>
  );
}
