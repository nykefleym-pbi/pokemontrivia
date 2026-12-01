import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Loader2 } from "lucide-react";
import { useGameStore } from "@/lib/store";

/**
 * "My Code" QR block — extracted verbatim from `NearbyBattleSheet.tsx` so the
 * Arena's Nearby Battle card can render it inline instead of behind a sheet.
 * Your friend code doubles as your Battle Code; a nearby trainer scans this
 * to start a live match instantly.
 */
export function BattleCodeQr() {
  const friendCode = useGameStore((s) => s.friendCode);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!friendCode) return;
    let cancelled = false;
    void QRCode.toDataURL(friendCode, { width: 280, margin: 1 }).then((url) => {
      if (!cancelled) setQrDataUrl(url);
    });
    return () => {
      cancelled = true;
    };
  }, [friendCode]);

  return (
    <div className="flex w-full flex-col items-center gap-3">
      {/* Square at any width (Paul 2026-11-29): the box sets the size, the code fills it. */}
      {qrDataUrl ? (
        <img src={qrDataUrl} alt="Your Battle Code QR" className="aspect-square w-full rounded-2xl bg-white object-contain p-2.5" />
      ) : (
        <div className="flex aspect-square w-full items-center justify-center rounded-2xl bg-white/[0.08]">
          <Loader2 className="h-8 w-8 animate-spin text-foreground/40" />
        </div>
      )}
      {/* select-text: selection is off app-wide (see styles.css), and this code
          is the one string with no Copy button beside it. */}
      <div className="na-number-l select-text tracking-[0.15em] text-foreground">
        {friendCode ?? <span className="na-body-strong tracking-normal text-text-secondary" role="status">Connecting…</span>}
      </div>
    </div>
  );
}
