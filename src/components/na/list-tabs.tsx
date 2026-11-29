/** Figma 17.3 list tabs: separate glass pills, the open one white. The one style for
 *  switching lists (shop, shop bag, battle bag, live bag). Switching modes uses the
 *  17.8 raised segment instead. */
export function NaListTabs<T extends string>({
  tabs,
  value,
  onChange,
  testIdPrefix,
  segment,
}: {
  tabs: ReadonlyArray<{ id: T; label: string; disabled?: boolean }>;
  value: T;
  onChange: (id: T) => void;
  testIdPrefix?: string;
  /** The 17.8 raised segment (Idea | Problem) instead of the pills: the Shop's categories (Paul 2026-11-29). */
  segment?: boolean;
}) {
  return (
    <div role="tablist" className={segment ? "flex gap-1 rounded-[14px] bg-night-deep/60 p-1" : "flex gap-1"}>
      {tabs.map((t) => {
        const on = value === t.id;
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={on}
            data-testid={testIdPrefix ? `${testIdPrefix}${t.id}` : undefined}
            disabled={t.disabled}
            onClick={() => onChange(t.id)}
            className={segment ? `flex h-[38px] flex-1 items-center justify-center rounded-[10px] ${on ? "na-body-strong bg-night-card-2 text-foreground shadow-[0_4px_0_#141A3F]" : "na-body text-text-secondary"}` : `na-label flex min-h-[32px] flex-1 items-center justify-center rounded-full px-1.5 py-1.5 uppercase ${on ? "bg-foreground text-night-deep" : t.disabled ? "bg-white/10 text-text-muted opacity-50" : "bg-white/10 text-text-secondary"}`}
          >
            {t.label}
          </button>
        );
      })}
    </div>
  );
}
