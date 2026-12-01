import { Link, useLocation } from "@tanstack/react-router";
import { NaIcon } from "@/components/na/icon";
import { useGameStore } from "@/lib/store";

// Back from any tab goes to Home, never through every tab visited (Paul 2026-12-01): Home -> tab
// pushes, tab -> tab replaces, and the Home tab steps back to the Home entry that is under us.
let homeUnder = false;

const TABS = [
  { to: "/battle", label: "Home", icon: "home" },
  { to: "/shop", label: "Shop", icon: "shop" },
  { to: "/arena", label: "Arena", icon: "arena" },
  { to: "/pokedex", label: "Dex", icon: "dex" },
  { to: "/profile", label: "Profile", icon: "profile" },
] as const;

/**
 * Figma "Tab bar": labelled tabs across the bottom, the active one in a red
 * tint. The Shop gets a dot while today's gift is still unopened.
 */
export function BottomNav() {
  const loc = useLocation();
  const path = loc.pathname;
  const battleScreenActive = useGameStore((s) => s.battleScreenActive);
  const giftReady = useGameStore((s) => s.dailyGiftLastClaim !== new Date().toISOString().slice(0, 10));

  if (path.startsWith("/battle")) homeUnder = false;
  else if (!TABS.some((tb) => path.startsWith(tb.to))) homeUnder = false;
  if (path === "/" || path === "") return null;
  if (path.startsWith("/whos-that-pokemon")) return null;
  // Every /pvp route is a full-screen flow of its own (the live battle, the
  // result screen, match chat). `battleScreenActive` only covers the battle
  // itself, which left the nav floating over the chat composer.
  if (path.startsWith("/pvp")) return null;
  if (battleScreenActive) return null;

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 border-t border-white/[0.12] bg-night-deep/[0.92] backdrop-blur-xl"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <div className="mx-auto grid h-16 max-w-[440px] grid-cols-5 px-2.5 py-1.5">
        {TABS.map(({ to, label, icon }) => {
          const on = path.startsWith(to);
          return (
            <Link
              key={to}
              to={to}
              replace={path !== "/battle"}
              onClick={(e) => {
                if (on) return;
                if (to === "/battle" && homeUnder) {
                  e.preventDefault();
                  homeUnder = false;
                  window.history.back();
                } else if (path === "/battle") homeUnder = true;
              }}
              aria-label={label}
              aria-current={on ? "page" : undefined}
              className="flex flex-col items-center justify-center gap-[3px] press"
            >
              <span
                className={`relative flex h-[30px] w-[52px] items-center justify-center rounded-xl ${on ? "bg-primary/20" : ""}`}
              >
                {/* The tab bar keeps the line icons (Figma Tab bar). */}<NaIcon name={icon} line size={22} className={on ? "text-[#FF7A85]" : "text-text-muted"} />
                {to === "/shop" && giftReady && (
                  <span className="absolute right-2 top-px h-2.5 w-2.5 rounded-full border-2 border-night-deep bg-primary" />
                )}
              </span>
              <span className={`na-label ${on ? "text-foreground" : "text-text-muted"}`}>{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
