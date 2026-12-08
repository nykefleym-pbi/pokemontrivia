import { useEffect, useMemo, useState } from "react";
import { TRAINER_SPRITES, trainerSpriteUrl } from "@/lib/game-data";
import { NaSearchField } from "@/components/na/screen-dialog";
import { NaCarousel } from "@/components/na/carousel";
import { NoResults } from "@/components/na/no-results";
import { FittedTrainer } from "@/components/na/battle";

/**
 * 17.5 Choose your avatar: search + swipe; the centred card is the pick.
 * Shared by Profile > Edit profile and onboarding's Save your progress (Paul 2026-12-05).
 */
export function AvatarPicker({ pick, onPick }: { pick: string | null; onPick: (id: string | null) => void }) {
  const [query, setQuery] = useState("");
  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? TRAINER_SPRITES.filter((t) => t.name.toLowerCase().startsWith(q)) : TRAINER_SPRITES;
  }, [query]);
  const idx = Math.max(0, results.findIndex((t) => t.id === pick));
  const shown = results[idx]?.id ?? null;
  // a search that hides the pick makes the card now in the middle the pick
  useEffect(() => {
    if (shown !== pick) onPick(shown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown]);

  return (
    <>
      <NaSearchField value={query} onChange={setQuery} placeholder="Search looks…" />
      {results.length > 0 ? (
        <NaCarousel
          items={results}
          index={idx}
          onIndex={(i) => onPick(results[i]?.id ?? null)}
          keyOf={(t) => t.id}
          label="Avatars"
          card={140}
          render={(t) => (
            <>
              <span className="relative block h-[70px] w-[70px] overflow-hidden">
                <FittedTrainer art={trainerSpriteUrl(t.id)} height={66} cx={35} feetY={69} alt={t.name} />
              </span>
              <span className="na-headline w-full truncate text-center capitalize text-foreground">{t.name}</span>
            </>
          )}
        />
      ) : (
        <NoResults
          text={`No looks match "${query.trim()}".`}
          suggestions={(() => {
            const first = query.trim().charAt(0).toLowerCase();
            const near = TRAINER_SPRITES.filter((t) => t.name.toLowerCase().startsWith(first));
            return (near.length ? near : TRAINER_SPRITES).slice(0, 3).map((t) => t.name);
          })()}
          onSuggest={setQuery}
          onClear={() => setQuery("")}
        />
      )}
    </>
  );
}
