/**
 * Outbound links to the game's own channels.
 *
 * One constant because this URL is read from more than one place: Profile's
 * Community row and the battle-hub promo card. A link quietly pointing at a
 * stale page is not a failure anything would catch (the old Facebook page went
 * away, Paul 2026-12-06).
 */
export const TIKTOK_HANDLE = "@nykefleymnowplaying";
export const TIKTOK_URL = `https://www.tiktok.com/${TIKTOK_HANDLE}`;
