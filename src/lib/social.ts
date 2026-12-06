import { supabase } from "@/integrations/supabase/client";
import { useEffect, useRef } from "react";
import { useGameStore } from "@/lib/store";
import { rollReferralReward } from "@/lib/referral-rewards";
import { showInviteReward } from "@/lib/invite-reward-event";
import { pushLocalSaveToServer } from "@/lib/store-sync";
import { hardReset } from "@/lib/hard-reset";

// Loosely-typed table client so this compiles even before Supabase types regenerate.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Supabase Database type doesn't yet include every table here; chained query builder needs a loose return.
const db = supabase as unknown as { from: (t: string) => any };

export interface TrainerProfile {
  id: string;
  friend_code: string;
  trainer_name: string;
  trainer_sprite: string;
  level: number;
  xp: number;
  pokedex_count: number;
  ace_pokemon_id: number | null;
  updated_at: string;
}

let bootstrapPromise: Promise<string | null> | null = null;
let sessionPromise: Promise<string | null> | null = null;

/**
 * Ensure a usable anonymous session exists; returns the user id (or null).
 *
 * "Usable" is the whole point, and is why this is not just `getSession()`.
 * That call only reads the token cached in local storage — it never asks the
 * server — so an account deleted server-side still looks signed in for as long
 * as its JWT has not expired. Every request then fails and NOTHING recovers,
 * because each retry re-reads the same dead token:
 *
 *   auth  403 "User from sub claim in JWT does not exist" (user_not_found)
 *   db    insert on "profiles" violates foreign key "profiles_id_fkey"
 *
 * That is not hypothetical. Deleting a profile now deletes its auth user
 * (migration 20260802060000), so a hand-deleted test account leaves every
 * device that was signed into it permanently wedged on "Couldn't load — check
 * your connection". `getUser()` costs a round trip and settles it against the
 * server, which is the only way to tell a dead account from a live one.
 *
 * A failed check is NOT treated as a dead account unless the server actually
 * said so. Only a 4xx means "this token is no good"; a request that never
 * arrived means we are offline, and signing the player out for having no
 * network would be a far worse bug than the one this fixes.
 *
 * Memoised per app load, so the extra round trip happens once rather than on
 * every one of the ~15 call sites. Only successes are cached — a failure must
 * be free to retry, or one bad moment at boot would disable syncing until the
 * app is restarted.
 */
export function ensureSession(): Promise<string | null> {
  if (!sessionPromise) {
    sessionPromise = resolveSession().then((uid) => {
      if (uid === null) sessionPromise = null;
      return uid;
    });
  }
  return sessionPromise;
}

async function resolveSession(): Promise<string | null> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (session?.user) {
    const { data, error } = await supabase.auth.getUser();
    if (!error && data.user) return data.user.id;
    const status = (error as { status?: number } | null)?.status;
    // No status at all means the request never reached the server. Keep the
    // cached session: offline play is supported, deletion is not the default
    // explanation for a failed fetch.
    if (typeof status !== "number" || status < 400 || status >= 500) {
      return session.user.id;
    }
    // The account itself was deleted (the empty-account clean-up). Start them as
    // a brand-new player: the local save would otherwise sync its partner and
    // progress straight into the new anonymous account. hardReset reloads.
    if ((error as { code?: string } | null)?.code === "user_not_found") {
      await hardReset();
      return new Promise<never>(() => {});
    }
    // Local scope only. The server-side session is already gone — that is what
    // the 4xx said — so asking it to revoke would just fail again and leave the
    // dead token sitting in storage.
    await supabase.auth.signOut({ scope: "local" }).catch(() => {});
  }
  const { data, error } = await supabase.auth.signInAnonymously();
  if (error) {
    console.warn("[social] anon sign-in failed:", error.message);
    return null;
  }
  return data.user?.id ?? null;
}

/** Push the local trainer up to the profiles table; cache the friend code. */
export async function syncProfile(): Promise<TrainerProfile | null> {
  const uid = await ensureSession();
  if (!uid) return null;
  const s = useGameStore.getState();
  // NOTE: trainer_name is intentionally omitted — it is owned by the claim flow
  // (claimTrainerName RPC) so that name-uniqueness collisions cannot block
  // routine level/xp/pokedex syncs.
  const payload = {
    id: uid,
    trainer_sprite: s.trainerSprite || "red",
    level: s.level ?? 1,
    xp: s.xp ?? 0,
    pokedex_count: Object.keys(s.pokedex ?? {}).length,
    ace_pokemon_id: s.pokemon?.id ?? null,
  };
  const { data, error } = await db
    .from("profiles")
    .upsert(payload, { onConflict: "id" })
    .select()
    .single();
  if (error) {
    console.warn("[social] syncProfile failed:", error.message);
    return null;
  }
  if (data?.friend_code) useGameStore.getState().setFriendCode(data.friend_code);
  return data as TrainerProfile;
}

export type ActivityField =
  | "last_daily_claim"
  | "last_weekly_attempt"
  | "last_whos_that_played"
  | "last_mega_played"
  | "last_gift_claim";

/**
 * Fire-and-forget: stamp a "last played this mode" timestamp on the caller's
 * profile row, so the server-side reminder cron can tell who's overdue for a
 * push without needing to know each device's local state. Silently no-ops if
 * there's no session yet (guest not yet onboarded) — never blocks gameplay.
 */
export async function syncActivity(field: ActivityField): Promise<void> {
  const uid = await ensureSession();
  if (!uid) return;
  const { error } = await db
    .from("profiles")
    .update({ [field]: new Date().toISOString() })
    .eq("id", uid);
  if (error) console.warn(`[social] syncActivity(${field}) failed:`, error.message);
}

/**
 * Fire-and-forget push trigger. The Edge Function independently re-verifies
 * that the underlying friend_request/friendship actually exists before
 * sending, so a caller can't use this to push arbitrary notifications.
 */
async function notifyPush(
  kind: "friend_request" | "friend_accepted" | "referral",
  toUserId: string,
  title: string,
  body: string,
): Promise<void> {
  try {
    const { error } = await supabase.functions.invoke("send-push", {
      body: { kind, toUserId, title, body },
    });
    if (error) console.warn(`[social] notifyPush(${kind}) failed:`, error.message);
  } catch (e) {
    console.warn(`[social] notifyPush(${kind}) threw:`, e);
  }
}

/** Push the original requester once their friend request has been accepted. */
export async function notifyFriendAccepted(requesterId: string): Promise<void> {
  const myName = useGameStore.getState().trainerName || "A trainer";
  await notifyPush(
    "friend_accepted",
    requesterId,
    "Friend request accepted",
    `${myName} accepted your friend request!`,
  );
}

/**
 * Grant any referrer-side rewards that have accrued since the caller was
 * last active (people who signed up using their code while they were away).
 * Rolled and granted locally, same as every other reward in this game.
 */
async function collectPendingReferralRewards(): Promise<void> {
  const { count, friends } = await claimPendingReferralRewards();
  if (count <= 0) return;
  const rewards = [];
  for (let i = 0; i < count; i++) {
    const reward = rollReferralReward();
    rewards.push(reward);
    useGameStore.getState().addCoins(reward.coins);
    useGameStore.getState().grantPokeEgg(reward.eggs, "invite");
    for (const it of reward.items) useGameStore.getState().grantItem(it.id, it.qty);
  }
  // Figma 16.8: the gift screen, not a toast.
  showInviteReward({ joined: count, friends, rewards });
}

/** Idempotent app-load bootstrap (runs once). */
export function bootstrapSocial(): Promise<string | null> {
  if (!bootstrapPromise) {
    bootstrapPromise = (async () => {
      const uid = await ensureSession();
      if (uid) {
        await syncProfile();
        await reconcileTrainerName();
        void collectPendingReferralRewards();
        // Funnel events from before sign-in were queued; send them now.
        void import("@/lib/analytics").then((a) => a.flushAnalytics()).catch(() => {});
        void pushLocalSaveToServer();
      }
      return uid;
    })();
  }
  return bootstrapPromise;
}

/** Read the caller's current trainer name from the server. */
export async function getMyTrainerName(): Promise<string | null> {
  const uid = await ensureSession();
  if (!uid) return null;
  const { data, error } = await db.from("profiles").select("trainer_name").eq("id", uid).single();
  if (error) {
    console.warn("[social] getMyTrainerName failed:", error.message);
    return null;
  }
  const name = (data as { trainer_name: string | null } | null)?.trainer_name ?? null;
  return name && name.trim() ? name : null;
}

/**
 * Ensure the current Supabase backend's profile carries our local trainer name.
 * Runs once per app load for onboarded, non-guest installs. We intentionally do
 * NOT skip on the local `nameReconciled` flag: it may have been set against a
 * previous backend, so we always verify the *current* backend has our name and
 * re-claim it if missing (e.g. after a backend migration). The check is a single
 * indexed lookup, so this is cheap.
 */
async function reconcileTrainerName(): Promise<void> {
  const s = useGameStore.getState();
  if (!s.hasOnboarded || s.isGuest) return;
  const local = (s.trainerName ?? "").trim();
  if (!local) return;
  try {
    const serverName = await getMyTrainerName();
    if (serverName) {
      if (serverName.toLowerCase() === local.toLowerCase()) {
        useGameStore.getState().setNameReconciled(true);
      } else {
        useGameStore.getState().setName(serverName);
        useGameStore.getState().setNameReconciled(true);
      }
      return;
    }
    const res = await claimTrainerName(local);
    if (res.ok) {
      useGameStore.getState().setNameReconciled(true);
      useGameStore.getState().setNeedsNameReclaim(false);
    } else if (res.error === "taken") {
      useGameStore.getState().setNeedsNameReclaim(true);
    }
    // other errors: silently retry on next launch
  } catch (e) {
    console.warn("[social] reconcileTrainerName threw:", e);
  }
}

/** Look up a friend's profile by their user id (RLS allows friends to read each other). */
export async function getProfileById(userId: string): Promise<TrainerProfile | null> {
  const { data, error } = await db.from("profiles").select("*").eq("id", userId).single();
  if (error) {
    console.warn("[social] getProfileById failed:", error.message);
    return null;
  }
  return data as TrainerProfile | null;
}

/** What a battle opponent may see of you: id, name, avatar, level and partner, nothing else (Paul 2026-12-06).
 *  The partner is optional: an older database copy of the lookup doesn't return it. */
export type BattleOpponent = Pick<TrainerProfile, "id" | "trainer_name" | "trainer_sprite" | "level"> &
  Partial<Pick<TrainerProfile, "ace_pokemon_id">>;

/** The other player of a shared Nearby / Trainer match, friend or not (RPC get_battle_opponent). */
export async function getBattleOpponent(userId: string): Promise<BattleOpponent | null> {
  const rpc = supabase as unknown as {
    rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>;
  };
  const { data, error } = await rpc.rpc("get_battle_opponent", { _user_id: userId });
  if (error) {
    console.warn("[social] getBattleOpponent failed:", error.message);
    return null;
  }
  return (Array.isArray(data) ? data[0] : null) ?? null;
}

/** Look up a profile by friend code (preview before adding). */
export async function getProfileByCode(code: string): Promise<TrainerProfile | null> {
  const clean = code.trim().toUpperCase();
  if (!clean) return null;
  const rpc = supabase as unknown as {
    rpc: (
      fn: string,
      args: Record<string, unknown>,
    ) => Promise<{ data: unknown; error: { message: string } | null }>;
  };
  const { data, error } = await rpc.rpc("lookup_profile_by_code", { _code: clean });
  if (error) {
    console.warn("[social] getProfileByCode failed:", error.message);
    return null;
  }
  if (!data || (typeof data === "object" && !(data as { id?: string }).id)) return null;
  return data as TrainerProfile;
}

/** Send a friend request by code. Friendship becomes mutual only after the recipient accepts. */
export async function addFriendByCode(code: string): Promise<{
  profile?: TrainerProfile;
  status?: "pending" | "accepted" | "already_pending";
  error?: string;
}> {
  const uid = await ensureSession();
  if (!uid) return { error: "No session yet — try again in a moment." };
  const profile = await getProfileByCode(code);
  if (!profile) return { error: "No trainer found with that code." };
  if (profile.id === uid) return { error: "That's your own code!" };
  try {
    const rpc = supabase as unknown as {
      rpc: (
        fn: string,
        args: Record<string, unknown>,
      ) => Promise<{ data: unknown; error: { message: string } | null }>;
    };
    const { data, error } = await rpc.rpc("send_friend_request", {
      _code: code.trim().toUpperCase(),
    });
    if (error) {
      console.warn("[social] send_friend_request failed:", error.message);
      return { error: "Couldn't send request, try again." };
    }
    const r = data as { ok?: boolean; status?: string; error?: string } | null;
    if (r && r.ok === true) {
      const status = (r.status as "pending" | "accepted" | "already_pending") ?? "pending";
      if (status === "pending") {
        const myName = useGameStore.getState().trainerName || "A trainer";
        void notifyPush(
          "friend_request",
          profile.id,
          "New friend request",
          `${myName} wants to be your friend!`,
        );
      }
      return { profile, status };
    }
    const err = (r && r.error) || "";
    const msg =
      err === "not_found"
        ? "No trainer found with that code."
        : err === "self"
          ? "That's your own code!"
          : err === "already_friends"
            ? "You're already friends."
            : err === "no_session"
              ? "No session yet — try again in a moment."
              : "Couldn't send request, try again.";
    return { error: msg };
  } catch (e) {
    console.warn("[social] addFriendByCode threw:", e);
    return { error: "Couldn't send request, try again." };
  }
}

/** Send a friend request keyed by the target's user id (e.g. from a leaderboard row). */
export async function sendFriendRequestById(
  targetId: string,
): Promise<{ status?: "pending" | "accepted" | "already_pending"; error?: string }> {
  const uid = await ensureSession();
  if (!uid) return { error: "No session yet — try again in a moment." };
  if (targetId === uid) return { error: "That's you!" };
  try {
    const rpc = supabase as unknown as {
      rpc: (
        fn: string,
        args: Record<string, unknown>,
      ) => Promise<{ data: unknown; error: { message: string } | null }>;
    };
    const { data, error } = await rpc.rpc("send_friend_request_by_id", { _target: targetId });
    if (error) {
      console.warn("[social] send_friend_request_by_id failed:", error.message);
      return { error: "Couldn't send request, try again." };
    }
    const r = data as { ok?: boolean; status?: string; error?: string } | null;
    if (r && r.ok === true) {
      const status = (r.status as "pending" | "accepted" | "already_pending") ?? "pending";
      if (status === "pending") {
        const myName = useGameStore.getState().trainerName || "A trainer";
        void notifyPush(
          "friend_request",
          targetId,
          "New friend request",
          `${myName} wants to be your friend!`,
        );
      }
      return { status };
    }
    const err = (r && r.error) || "";
    return {
      error:
        err === "already_friends"
          ? "You're already friends."
          : err === "self"
            ? "That's you!"
            : "Couldn't send request, try again.",
    };
  } catch (e) {
    console.warn("[social] sendFriendRequestById threw:", e);
    return { error: "Couldn't send request, try again." };
  }
}

/** User ids the caller has outgoing pending friend requests to. */
export async function listPendingRequestTargets(): Promise<Set<string>> {
  const uid = await ensureSession();
  if (!uid) return new Set();
  try {
    const rpc = supabase as unknown as {
      rpc: (fn: string) => Promise<{ data: unknown; error: { message: string } | null }>;
    };
    const { data, error } = await rpc.rpc("my_pending_request_targets");
    if (error || !Array.isArray(data)) return new Set();
    return new Set(data as string[]);
  } catch {
    return new Set();
  }
}

/** List the caller's pending incoming friend requests with requester display info. */
export async function listIncomingFriendRequests(): Promise<
  Array<{
    requestId: string;
    fromId: string;
    trainerName: string;
    trainerSprite: string;
    level: number;
    friendCode: string;
    createdAt: string;
  }>
> {
  try {
    const rpc = supabase as unknown as {
      rpc: (
        fn: string,
        args?: Record<string, unknown>,
      ) => Promise<{ data: unknown; error: { message: string } | null }>;
    };
    const { data, error } = await rpc.rpc("list_incoming_friend_requests", {});
    if (error) {
      console.warn("[social] listIncomingFriendRequests failed:", error.message);
      return [];
    }
    const rows =
      (data as Array<{
        request_id: string;
        from_id: string;
        trainer_name: string | null;
        trainer_sprite: string | null;
        level: number | null;
        friend_code: string | null;
        created_at: string;
      }>) ?? [];
    return rows.map((r) => ({
      requestId: r.request_id,
      fromId: r.from_id,
      trainerName: r.trainer_name ?? "",
      trainerSprite: r.trainer_sprite ?? "red",
      level: r.level ?? 1,
      friendCode: r.friend_code ?? "",
      createdAt: r.created_at,
    }));
  } catch (e) {
    console.warn("[social] listIncomingFriendRequests threw:", e);
    return [];
  }
}

/** Accept or decline an incoming friend request. */
export async function respondFriendRequest(
  requestId: string,
  accept: boolean,
): Promise<{ ok: true; status: "accepted" | "declined" } | { ok: false; error: string }> {
  try {
    const rpc = supabase as unknown as {
      rpc: (
        fn: string,
        args: Record<string, unknown>,
      ) => Promise<{ data: unknown; error: { message: string } | null }>;
    };
    const { data, error } = await rpc.rpc("respond_friend_request", {
      _request_id: requestId,
      _accept: accept,
    });
    if (error) {
      console.warn("[social] respondFriendRequest failed:", error.message);
      return { ok: false, error: "network" };
    }
    const r = data as { ok?: boolean; status?: string; error?: string } | null;
    if (r && r.ok === true && (r.status === "accepted" || r.status === "declined")) {
      return { ok: true, status: r.status };
    }
    return { ok: false, error: (r && r.error) || "network" };
  } catch (e) {
    console.warn("[social] respondFriendRequest threw:", e);
    return { ok: false, error: "network" };
  }
}

/** List the current user's friends (their profiles). */
export async function listFriends(): Promise<TrainerProfile[]> {
  const uid = await ensureSession();
  if (!uid) return [];
  const { data, error } = await db
    .from("friends")
    .select("friend:profiles!friends_friend_id_fkey(*)")
    .eq("owner_id", uid);
  if (error) {
    console.warn("[social] listFriends failed:", error.message);
    return [];
  }
  return (data ?? [])
    .map((r: { friend: TrainerProfile | null }) => r.friend)
    .filter(Boolean) as TrainerProfile[];
}

/** Remove a friend. */
export async function removeFriend(friendId: string): Promise<boolean> {
  const uid = await ensureSession();
  if (!uid) return false;
  const { error } = await db.from("friends").delete().eq("owner_id", uid).eq("friend_id", friendId);
  return !error;
}

/** Check whether a trainer name is free (case-insensitive). */
export async function isTrainerNameAvailable(name: string): Promise<boolean> {
  const rpc = supabase as unknown as {
    rpc: (
      fn: string,
      args: Record<string, unknown>,
    ) => Promise<{ data: unknown; error: { message: string } | null }>;
  };
  const { data, error } = await rpc.rpc("is_trainer_name_available", { _name: name });
  if (error) {
    console.warn("[social] isTrainerNameAvailable failed:", error.message);
    return false;
  }
  return data === true;
}

/** Claim a trainer name for the current user. */
export async function claimTrainerName(
  name: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const rpc = supabase as unknown as {
      rpc: (
        fn: string,
        args: Record<string, unknown>,
      ) => Promise<{ data: unknown; error: { message: string } | null }>;
    };
    const { data, error } = await rpc.rpc("claim_trainer_name", { _name: name });
    if (error) {
      console.warn("[social] claimTrainerName failed:", error.message);
      return { ok: false, error: "network" };
    }
    const result = data as { ok?: boolean; error?: string } | null;
    if (result && result.ok === true) return { ok: true };
    return { ok: false, error: (result && result.error) || "network" };
  } catch (e) {
    console.warn("[social] claimTrainerName threw:", e);
    return { ok: false, error: "network" };
  }
}

/**
 * Claim a referral by the referrer's friend code — called once, right after
 * a new user finishes onboarding. Grants the new user's own reward locally
 * on success; the referrer's reward is collected separately, lazily, via
 * claimPendingReferralRewards() next time they open the app.
 */
export async function claimReferral(
  code: string,
): Promise<{ ok: true; referrerRewarded: boolean } | { ok: false; error: string }> {
  try {
    const rpc = supabase as unknown as {
      rpc: (
        fn: string,
        args: Record<string, unknown>,
      ) => Promise<{ data: unknown; error: { message: string } | null }>;
    };
    const { data, error } = await rpc.rpc("claim_referral", { _code: code.trim().toUpperCase() });
    if (error) {
      console.warn("[social] claimReferral failed:", error.message);
      return { ok: false, error: "network" };
    }
    const result = data as { ok?: boolean; referrerRewarded?: boolean; error?: string } | null;
    if (result && result.ok === true) {
      if (result.referrerRewarded) {
        // Best-effort: tell the referrer their invite converted. Failing
        // silently is fine — they'll still collect the reward itself via
        // claimPendingReferralRewards() next time they open the app.
        const myName = useGameStore.getState().trainerName || "A trainer";
        const rpc2 = supabase as unknown as {
          rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown }>;
        };
        void rpc2
          .rpc("lookup_profile_by_code", { _code: code.trim().toUpperCase() })
          .then(({ data: referrer }) => {
            const referrerId = (referrer as { id?: string } | null)?.id;
            if (referrerId) {
              void notifyPush(
                "referral",
                referrerId,
                "Referral bonus!",
                `${myName} joined using your invite — check your rewards!`,
              );
            }
          });
      }
      return { ok: true, referrerRewarded: result.referrerRewarded ?? false };
    }
    return { ok: false, error: (result && result.error) || "network" };
  } catch (e) {
    console.warn("[social] claimReferral threw:", e);
    return { ok: false, error: "network" };
  }
}

/**
 * Collect any of the caller's un-claimed referrer-side rewards (people who
 * signed up using their code while they weren't around). Returns how many
 * reward-bundles the client should roll and grant locally.
 */
export async function claimPendingReferralRewards(): Promise<{ count: number; friends: Array<{ name: string; sprite: string }> }> {
  const none = { count: 0, friends: [] };
  const uid = await ensureSession();
  if (!uid) return none;
  try {
    const rpc = supabase as unknown as {
      rpc: (fn: string) => Promise<{ data: unknown; error: { message: string } | null }>;
    };
    const { data, error } = await rpc.rpc("claim_pending_referral_rewards");
    if (error) {
      console.warn("[social] claimPendingReferralRewards failed:", error.message);
      return none;
    }
    // `friends` (who joined, 16.8) arrived 2026-11-29; older servers send only the count.
    const result = data as { ok?: boolean; count?: number; friends?: Array<{ name: string; sprite: string }> } | null;
    return result?.ok ? { count: result.count ?? 0, friends: (result.friends ?? []).filter((f) => f.name) } : none;
  } catch (e) {
    console.warn("[social] claimPendingReferralRewards threw:", e);
    return none;
  }
}

/** Hook: bootstrap social identity once, after onboarding. */
export function useEnsureSocial() {
  const ranRef = useRef(false);
  const hasOnboarded = useGameStore((s) => s.hasOnboarded);
  useEffect(() => {
    if (ranRef.current || !hasOnboarded) return;
    ranRef.current = true;
    void bootstrapSocial();
  }, [hasOnboarded]);
}
