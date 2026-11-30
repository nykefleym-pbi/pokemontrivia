import { useEffect, useRef } from "react";
import { haptic } from "@/lib/haptics";

/**
 * A side-to-side picker (Paul 2026-11-30): the centred card is the choice, sharp and outlined;
 * its neighbours are blurred and smaller. Swipe, or tap a neighbour to bring it to the centre.
 * Used for regions, avatars and partners. Cards far from the centre render empty, so a long
 * list (every Pokémon you caught) only loads the sprites near you.
 */
export function NaCarousel<T>({
  items,
  index,
  onIndex,
  render,
  keyOf,
  label,
  card = 200,
  gap = 12,
}: {
  items: readonly T[];
  index: number;
  onIndex: (i: number) => void;
  render: (item: T, on: boolean) => React.ReactNode;
  keyOf: (item: T) => string | number;
  label: string;
  card?: number;
  gap?: number;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const step = card + gap;
  const goTo = (i: number, smooth = true) => ref.current?.scrollTo({ left: i * step, behavior: smooth ? "smooth" : "auto" });
  // Centre the chosen card once laid out, and again when the list itself changes (a search).
  useEffect(() => {
    const id = requestAnimationFrame(() => goTo(index, false));
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items]);
  return (
    <>
      <div
        ref={ref}
        role="listbox"
        aria-label={label}
        onScroll={(e) => {
          const i = Math.max(0, Math.min(items.length - 1, Math.round(e.currentTarget.scrollLeft / step)));
          if (i !== index) {
            onIndex(i);
            haptic(8);
          }
        }}
        className="-mx-5 flex snap-x snap-mandatory overflow-x-auto py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        style={{ gap, paddingInline: `calc(50% - ${card / 2}px)` }}
      >
        {items.map((it, i) => {
          const on = i === index;
          return (
            <button
              key={keyOf(it)}
              type="button"
              role="option"
              aria-selected={on}
              onClick={() => (on ? undefined : goTo(i))}
              className={`flex shrink-0 snap-center flex-col items-center gap-2 rounded-[22px] p-4 transition-[filter,opacity,transform] duration-200 ${
                on ? "border-2 border-primary bg-white/[0.1]" : "scale-[0.9] border border-white/[0.12] bg-white/[0.06] opacity-50 blur-[2px]"
              }`}
              style={{ width: card }}
            >
              {Math.abs(i - index) <= 3 ? render(it, on) : null}
            </button>
          );
        })}
      </div>
      {items.length <= 12 ? (
        <div className="flex justify-center gap-1.5" aria-hidden>
          {items.map((it, i) => (
            <span key={keyOf(it)} className={`h-1.5 rounded-full transition-all ${i === index ? "w-4 bg-primary" : "w-1.5 bg-white/30"}`} />
          ))}
        </div>
      ) : (
        <p className="na-caption text-center text-text-muted" aria-hidden>
          {index + 1} of {items.length}
        </p>
      )}
    </>
  );
}
