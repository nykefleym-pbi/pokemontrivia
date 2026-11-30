import { NaGlossIcon } from "@/components/na/gloss-icon";

/**
 * A search that found nothing (Paul 2026-11-30): says so, offers a few things that do exist,
 * and a way back to everything. Used by every search field in the app.
 */
export function NoResults({
  text,
  suggestions = [],
  onSuggest,
  onClear,
}: {
  text: string;
  suggestions?: string[];
  onSuggest?: (s: string) => void;
  onClear?: () => void;
}) {
  return (
    <div className="flex w-full flex-col items-center gap-2.5 py-6 text-center">
      <NaGlossIcon kind="question" size={40} />
      <p className="na-body-strong text-foreground">{text}</p>
      {suggestions.length > 0 && onSuggest && (
        <>
          <span className="na-caption text-text-secondary">Try one of these:</span>
          <span className="flex flex-wrap justify-center gap-2">
            {suggestions.map((s) => (
              <button key={s} type="button" onClick={() => onSuggest(s)} className="press na-body-strong rounded-full border border-white/[0.16] bg-white/10 px-3 py-1.5 capitalize text-foreground">
                {s}
              </button>
            ))}
          </span>
        </>
      )}
      {onClear && (
        <button type="button" onClick={onClear} className="na-body-strong text-[#5b8cff]">
          Clear search
        </button>
      )}
    </div>
  );
}
