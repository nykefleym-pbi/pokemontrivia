import {
  Outlet,
  Link,
  createRootRoute,
  HeadContent,
  Scripts,
  useRouterState,
} from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { battleFieldCssUrl } from "@/lib/battle-field";
import { MotionConfig } from "framer-motion";
import { unlockAudio, playSfx, playBgm } from "@/lib/audio";
import { installNativeGestureGuards } from "@/lib/native-gestures";
import { trackReturnVisit } from "@/lib/analytics";
import { captureInstallPrompt, isIos, isStandalone } from "@/lib/install-prompt";
import { useIsMobile } from "@/hooks/use-mobile";
import { FramePortalProvider } from "@/components/frame-portal";
import { DesktopBackdrop } from "@/components/desktop-backdrop";
import { PushOptIn } from "@/components/push-opt-in";
import { BottomNav } from "@/components/bottom-nav";
import { BootSplash } from "@/components/boot-splash";
import { PwaRegister } from "@/components/pwa-register";
import { useGameStore } from "@/lib/store";
import { useEnsureSocial } from "@/lib/social";
import { healPushSubscription } from "@/lib/push";
import { FriendRequestInbox } from "@/components/FriendRequestInbox";
import { PvpInviteInbox } from "@/components/PvpInviteInbox";
import { InviteRewardScreen } from "@/components/invite-reward-screen";
import { LivePvpWatcher } from "@/components/LivePvpWatcher";
import { NameReclaimPrompt } from "@/components/NameReclaimPrompt";
import { Toaster } from "@/components/ui/sonner";
import { Analytics } from "@vercel/analytics/react";

import appCss from "../styles.css?url";
import { OG_IMAGE, OG_IMAGE_HEIGHT, OG_IMAGE_WIDTH, PAGES, SITE_URL } from "@/lib/seo";

/** The site-wide fallback copy. Every page route overrides both via `pageHead`;
 *  this is what a route without an entry would show, and it is the home page's
 *  text so the fallback is never worse than the front door. */
const HOME = PAGES[0];

// Apple PWA launch ("splash") images. w/h are each device's PORTRAIT CSS-point
// dimensions; the orientation media feature selects the portrait vs landscape
// artwork. Files live in public/icons/splash_screens/<base>_<orientation>.png.
const APPLE_SPLASH: ReadonlyArray<{ base: string; w: number; h: number; r: number }> = [
  // iPhones
  { base: "4__iPhone_SE__iPod_touch_5th_generation_and_later", w: 320, h: 568, r: 2 },
  { base: "iPhone_8__iPhone_7__iPhone_6s__iPhone_6__4.7__iPhone_SE", w: 375, h: 667, r: 2 },
  { base: "iPhone_8_Plus__iPhone_7_Plus__iPhone_6s_Plus__iPhone_6_Plus", w: 414, h: 736, r: 3 },
  { base: "iPhone_11__iPhone_XR", w: 414, h: 896, r: 2 },
  { base: "iPhone_11_Pro_Max__iPhone_XS_Max", w: 414, h: 896, r: 3 },
  {
    base: "iPhone_13_mini__iPhone_12_mini__iPhone_11_Pro__iPhone_XS__iPhone_X",
    w: 375,
    h: 812,
    r: 3,
  },
  {
    base: "iPhone_17e__iPhone_16e__iPhone_14__iPhone_13_Pro__iPhone_13__iPhone_12_Pro__iPhone_12",
    w: 390,
    h: 844,
    r: 3,
  },
  { base: "iPhone_14_Plus__iPhone_13_Pro_Max__iPhone_12_Pro_Max", w: 428, h: 926, r: 3 },
  { base: "iPhone_16__iPhone_15_Pro__iPhone_15__iPhone_14_Pro", w: 393, h: 852, r: 3 },
  {
    base: "iPhone_16_Plus__iPhone_15_Pro_Max__iPhone_15_Plus__iPhone_14_Pro_Max",
    w: 430,
    h: 932,
    r: 3,
  },
  { base: "iPhone_17_Pro__iPhone_17__iPhone_16_Pro", w: 402, h: 874, r: 3 },
  { base: "iPhone_17_Pro_Max__iPhone_16_Pro_Max", w: 440, h: 956, r: 3 },
  { base: "iPhone_Air", w: 420, h: 912, r: 3 },
  // iPads
  { base: "9.7__iPad_Pro__7.9__iPad_mini__9.7__iPad_Air__9.7__iPad", w: 768, h: 1024, r: 2 },
  { base: "10.2__iPad", w: 810, h: 1080, r: 2 },
  { base: "10.5__iPad_Air", w: 834, h: 1112, r: 2 },
  { base: "8.3__iPad_Mini", w: 744, h: 1133, r: 2 },
  { base: "10.9__iPad_Air", w: 820, h: 1180, r: 2 },
  { base: "11__iPad_Pro__10.5__iPad_Pro", w: 834, h: 1194, r: 2 },
  { base: "11__iPad_Pro_M4", w: 834, h: 1210, r: 2 },
  { base: "12.9__iPad_Pro", w: 1024, h: 1366, r: 2 },
  { base: "13__iPad_Pro_M4", w: 1032, h: 1376, r: 2 },
];

const appleSplashLinks = APPLE_SPLASH.flatMap(({ base, w, h, r }) =>
  (["portrait", "landscape"] as const).map((orientation) => ({
    rel: "apple-touch-startup-image",
    media: `screen and (device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${r}) and (orientation: ${orientation})`,
    href: `/icons/splash_screens/${base}_${orientation}.png`,
  })),
);

/**
 * Figma 14.4 "Page not found": 404, a Poké Ball dashing off like Eevee on 12.3
 * (after-images, speed streaks, dust), the joke in plain words, and Home.
 */
function NotFoundComponent() {
  const B = { x: 69, y: 104, s: 70 }; // the ball inside its 80 x 110 art, drawn at 2.5x
  // A full screen like the result screens: the tab bar steps aside (one claim, one release).
  const setBattleScreenActive = useGameStore((s) => s.setBattleScreenActive);
  useEffect(() => {
    setBattleScreenActive(true);
    return () => setBattleScreenActive(false);
  }, [setBattleScreenActive]);
  return (
    <div className="na-bg-night flex min-h-screen flex-col items-center gap-3.5 px-6 pb-[calc(env(safe-area-inset-bottom)+32px)] pt-[calc(env(safe-area-inset-top)+80px)]">
      <div className="relative h-[200px] w-[300px] shrink-0">
        <span className="absolute inset-x-0 top-0 grid justify-center" style={{ fontFamily: "var(--font-lilita)", fontSize: 48, lineHeight: "52px" }}>
          <span aria-hidden className="[grid-area:1/1]" style={{ color: "#070a1a", WebkitTextStroke: "10px #070a1a" }}>
            404
          </span>
          <span className="na-fill-brand [grid-area:1/1]" style={{ WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" }}>
            404
          </span>
        </span>
        {[[84, 0.12], [44, 0.28], [0, 1]].map(([dx, op]) => (
          <img key={dx} src="/ui/pixel/ball.png" alt="" className="absolute h-[110px] w-[80px] [image-rendering:pixelated]" style={{ left: 64 + dx, top: 84, opacity: op }} />
        ))}
        {[[B.y + 14, 9], [B.y + 32, 12], [B.y + 50, 8]].map(([y, n]) =>
          Array.from({ length: n }, (_, i) => (
            <span
              key={`${y}-${i}`}
              className="absolute h-1.5 bg-white"
              style={{ left: B.x + B.s * 0.6 + i * 12, top: y, width: i < 3 ? 10 : 6, opacity: Math.max(0.08, 0.7 - i * 0.07) }}
            />
          )),
        )}
        {[[0, 0, 22, 0.35], [18, -10, 16, 0.25], [30, 6, 12, 0.18], [44, -4, 8, 0.12]].map(([dx, dy, d, op]) => (
          <span key={dx} className="absolute rounded-full bg-text-secondary" style={{ left: B.x + B.s - 16 + dx, top: B.y + B.s - 14 + dy, width: d, height: d, opacity: op }} />
        ))}
      </div>
      <h1 className="na-display-m text-center text-foreground">A wild page appeared... then fled!</h1>
      <p className="na-body text-center text-text-secondary">This page isn&apos;t in our Pokédex!</p>
      <div className="min-h-4 flex-1" />
      <Link to="/battle" search={{ autostart: 0 } as never} className="na-btn na-btn-l na-btn-primary w-full max-w-[342px]">
        Home
      </Link>
    </div>
  );
}
export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      {
        name: "viewport",
        content:
          "width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover",
      },
      { title: HOME.title },
      { name: "description", content: HOME.description },
      // theme-color is deliberately NOT declared here. The boot screen needs a
      // different status-bar tint than the app, and this list is fixed at build
      // time — so the pre-paint script in RootShell creates the tag instead, and
      // BootSplash releases it. Declaring it here as well would have the router
      // re-assert the app's red over that on every navigation.
      { property: "og:title", content: HOME.title },
      { property: "og:description", content: HOME.description },
      { property: "og:type", content: "website" },
      { property: "og:site_name", content: "Pokémon Trivia Battle" },
      { property: "og:locale", content: "en_US" },
      // summary_large_image, not summary: with a 1200x630 image, `summary`
      // crops it to a small square thumbnail and wastes the artwork.
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: HOME.title },
      { name: "twitter:description", content: HOME.description },
      { property: "og:image", content: OG_IMAGE },
      { property: "og:image:width", content: String(OG_IMAGE_WIDTH) },
      { property: "og:image:height", content: String(OG_IMAGE_HEIGHT) },
      {
        property: "og:image:alt",
        content: "Pokémon Trivia Battle — answer questions to attack.",
      },
      { name: "twitter:image", content: OG_IMAGE },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "default" },
      { name: "apple-mobile-web-app-title", content: "Trivia Battle" },
      { name: "mobile-web-app-capable", content: "yes" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "icon", type: "image/png", sizes: "32x32", href: "/icons/favicon-32.png" },
      { rel: "icon", type: "image/png", sizes: "16x16", href: "/icons/favicon-16.png" },
      { rel: "apple-touch-icon", href: "/icons/icon-192.png" },
      { rel: "apple-touch-icon", sizes: "512x512", href: "/icons/icon-512.png" },
      ...appleSplashLinks,
      { rel: "preconnect", href: "https://cdn.jsdelivr.net", crossOrigin: "anonymous" },
      { rel: "preconnect", href: "https://raw.githubusercontent.com", crossOrigin: "anonymous" },
      { rel: "preconnect", href: "https://pokeapi.co", crossOrigin: "anonymous" },
      { rel: "dns-prefetch", href: "https://cdn.jsdelivr.net" },
      { rel: "dns-prefetch", href: "https://raw.githubusercontent.com" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Lilita+One&family=Outfit:wght@400;500;600;700;800&family=Press+Start+2P&display=swap",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
});

/** Structured data, so a result can render as a game rather than a blue link.
 *
 *  `VideoGame` is the accurate type — this is a playable game, not an article or
 *  a product — and `WebSite` carries the name a sitelinks box would use. Both go
 *  in one `@graph` because two separate ld+json blocks describing the same page
 *  invite Google to treat them as unrelated entities.
 *
 *  Emitted here rather than through the route's `head()` because a JSON-LD block
 *  is a script with a body, and this shell already owns the one other inline
 *  script on the page. Keeping both in the same place means there is exactly one
 *  spot to check when something in `<head>` looks wrong. */
const JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      url: `${SITE_URL}/`,
      name: "Pokémon Trivia Battle",
      description: PAGES[0].description,
      inLanguage: "en",
    },
    {
      "@type": "VideoGame",
      "@id": `${SITE_URL}/#game`,
      name: "Pokémon Trivia Battle",
      url: `${SITE_URL}/`,
      description: PAGES[0].description,
      image: OG_IMAGE,
      inLanguage: "en",
      // Browser-playable, free, no install. These three are what turn a result
      // into something a player can act on from the search page.
      gamePlatform: ["Web browser", "Android", "iOS"],
      applicationCategory: "GameApplication",
      operatingSystem: "Any",
      playMode: ["SinglePlayer", "MultiPlayer"],
      genre: ["Trivia", "Quiz", "Role-playing game"],
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "USD",
        availability: "https://schema.org/InStock",
      },
      isAccessibleForFree: true,
    },
  ],
};

function RootShell({ children }: { children: React.ReactNode }) {
  return (
    // Night Arena is the one look (owner ruling 2026-11-26: dark only), so `dark`
    // is on the server-rendered <html> rather than decided from storage.
    <html lang="en" className="dark">
      <head>
        <HeadContent />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }}
        />
        {/* Runs synchronously before first paint, so everything here is decided
            without a flash of the wrong thing. It has to read localStorage
            directly: the store rehydrates after React mounts, by which point a
            new player would already have seen a loading screen meant for someone
            with a trainer.
              `has-trainer` — gates the boot loading screen, which only applies to
                              players who already have one. Onboarding sets
                              hasOnboarded, and so does "Play as Guest", so the
                              one flag covers both.
              theme-color   — the OS status-bar tint, created here rather than
                              rendered by React or declared in the route's head().
                              Both of those have to commit to a value on the
                              server, which cannot know whether this player has a
                              trainer; the boot tint would then be wrong for one
                              of the two cases until hydration corrected it.
                              BootSplash flips it back to the app colour when the
                              loading screen retires. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var s=JSON.parse(localStorage.getItem('poke-trivia-store')||'{}');var d=document.documentElement;var b=!!(s&&s.state&&s.state.hasOnboarded);if(b)d.classList.add('has-trainer');var m=document.createElement('meta');m.name='theme-color';m.content=b?'#000000':'#0B1026';document.head.appendChild(m);}catch(e){}`,
          }}
        />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  useEnsureSocial();

  // Desktop browsers render the whole app inside a phone-shaped mockup so
  // the mobile-proportioned UI doesn't stretch. `mounted` keeps the server and
  // first client paint unframed (full-bleed) so there's no hydration mismatch —
  // on a phone that's the final state; on desktop the frame swaps in after mount.
  // isStandalone()/isIos() are only read once mounted (client), so never on SSR.
  // iPads get the phone column, not the mockup (Paul 2026-12-05): in the frame,
  // every iPad browser (all WebKit) lost the battle's questions after Q1.
  const isMobile = useIsMobile();
  const [frameEl, setFrameEl] = useState<HTMLElement | null>(null);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const framed = mounted && !isMobile && !isStandalone() && !isIos();

  const reducedMotion = useGameStore((s) => s.reducedMotion);
  useEffect(() => {
    const root = document.documentElement;
    if (reducedMotion) root.classList.add("reduce-motion");
    else root.classList.remove("reduce-motion");
  }, [reducedMotion]);

  // Which arena artwork battles are fought on, from the local clock. Re-checked
  // hourly rather than once on mount, because this app is a PWA people leave
  // open — without the interval a session started at 5pm would still be showing
  // the morning field at midnight. Set as a custom property on the root so
  // `.battle-stage` picks it up wherever it is mounted, with no prop threading.
  useEffect(() => {
    const apply = () =>
      document.documentElement.style.setProperty("--battle-field-art", battleFieldCssUrl());
    apply();
    const id = setInterval(apply, 60 * 60 * 1000);
    return () => clearInterval(id);
  }, []);

  // Long-press must reach the app's own handlers (the Arena badges' hold-to-
  // colourise) rather than the browser's image / selection menu. The CSS half of
  // this lives in styles.css.
  useEffect(() => installNativeGestureGuards(document), []);

  // How long since this player was last here. Fires at most once a day, on the
  // first open of that day; the whole point of the engagement work is to move
  // this number, so it is measured before anything is built to move it.
  useEffect(() => trackReturnVisit(), []);
  // Streak Freeze (Paul 2026-11-28): on app open, cover missed days when held freezes can save the streak.
  const onboarded = useGameStore((s) => s.hasOnboarded);
  useEffect(() => {
    if (onboarded) useGameStore.getState().applyStreakFreezes();
  }, [onboarded]);
  // After the 2026-11-28 VAPID key rotation, move an already-allowed device onto the new key.
  useEffect(() => {
    void healPushSubscription();
  }, []);

  // Chrome fires beforeinstallprompt once, early, and only keeps the event if
  // it is preventDefault()ed — so it has to be captured here, long before the
  // opt-in card wants to offer an install.
  useEffect(() => captureInstallPrompt(), []);

  // Unlock audio on the first user gesture, and play a subtle tap on any
  // button / link press app-wide.
  useEffect(() => {
    const onTap = (e: MouseEvent) => {
      unlockAudio();
      const t = e.target as HTMLElement | null;
      if (t && t.closest('button, [role="button"], a, [role="tab"]')) playSfx("tap");
    };
    window.addEventListener("pointerdown", unlockAudio, { once: true });
    window.addEventListener("click", onTap);
    return () => window.removeEventListener("click", onTap);
  }, []);

  // Background music per top-level screen. /battle and /whos-that-pokemon manage
  // their own (mode-dependent) music.
  //
  // Not gated on the boot screen: silencing it is handled inside audio.ts (see
  // setBootSilence), which covers the routes that start their own music too —
  // gating only here would leave /battle audible under the boot screen, which is
  // precisely where a returning player is redirected.
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  useEffect(() => {
    if (pathname === "/") playBgm("splash");
    else if (pathname === "/shop") playBgm("shop");
    else if (pathname === "/pokedex") playBgm("dex");
    else if (pathname === "/profile") playBgm("profile");
    // Battle Arena has no dedicated track — borrow the Elite Four intro's
    // "face off" energy so the tab isn't musically silent. Uses the "arena"
    // context (non-battle) so the Settings Music toggle silences it.
    else if (pathname === "/arena") playBgm("arena");
  }, [pathname]);
  return (
    // When framed, the phone-frame element is the portal target for Radix/Vaul
    // overlays so they stay inside the phone; when not, `null` → default body
    // portal (today's behavior). See components/frame-portal.tsx.
    <FramePortalProvider value={framed ? frameEl : null}>
      <MotionConfig reducedMotion={reducedMotion ? "always" : "user"}>
        <div className={framed ? "app-root app-root--framed" : "app-root"}>
          {framed && <DesktopBackdrop />}
          {/* The phone. Framed: a fixed-containing block (`contain`) so every
              overlay below resolves to it, not the viewport. Unframed: the exact
              centered 480px column the app has always used. */}
          <div
            ref={setFrameEl}
            className={
              framed
                ? "phone-frame"
                : "na-bg-night mx-auto flex h-[100dvh] w-full max-w-[480px] flex-col overflow-hidden"
            }
          >
            {framed && <div className="phone-statusbar" aria-hidden />}
            {/* `display:contents` when unframed so Outlet/BottomNav stay direct
                children of the column (pixel-identical to before). */}
            <div className={framed ? "phone-screen" : "contents"}>
              <Outlet />
              <BottomNav />
            </div>
            {/* Single app-wide toaster: every route (incl. /pvp/live Training &
                Nearby Battle) renders toasts through this. Do NOT add per-route
                <Toaster>s — multiple mounts double every toast. Sonner renders
                fixed positioning inline here, so when framed it's caught by the
                phone-frame containing block; unframed it spans the viewport. */}
            <Toaster position="top-center" />
            <FriendRequestInbox />
            <PvpInviteInbox />
            <InviteRewardScreen />
            <LivePvpWatcher />
            <NameReclaimPrompt />
            <PushOptIn />

            <PwaRegister />
            <Analytics />

            {/* Last child, and fixed at z-[300]: the boot screen covers the whole
                app — including the overlays above — until it retires itself. */}
            <BootSplash />
          </div>
        </div>
      </MotionConfig>
    </FramePortalProvider>
  );
}
