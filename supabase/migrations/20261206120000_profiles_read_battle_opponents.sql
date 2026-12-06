-- A player could read only their own and their friends' profiles, so a Nearby
-- (QR / queue) or Trainer battle against a non-friend showed "Opponent" with no
-- avatar on the versus, result and chat screens and logged the battle as "PvP"
-- (Paul 2026-12-06). This returns ONLY the opponent's id, name, avatar and level,
-- and only to a player who shares a match with them. The rest of the profile
-- (friend code, XP, rating, claim dates) stays private.
-- shortcut: no (host_id, guest_id) index; fine at today's few dozen matches, add one past ~10k rows.
create or replace function public.get_battle_opponent(_user_id uuid)
returns table (id uuid, trainer_name text, trainer_sprite text, level integer)
language sql
stable
security definer
set search_path = public
as $$
  select p.id, p.trainer_name, p.trainer_sprite, p.level
  from public.profiles p
  where p.id = _user_id
    and (
      exists (
        select 1 from public.pvp_live_matches m
        where (m.host_id = auth.uid() and m.guest_id = _user_id)
           or (m.guest_id = auth.uid() and m.host_id = _user_id)
      )
      or exists (
        select 1 from public.pvp_matches m
        where (m.challenger_id = auth.uid() and m.opponent_id = _user_id)
           or (m.opponent_id = auth.uid() and m.challenger_id = _user_id)
      )
    );
$$;

revoke all on function public.get_battle_opponent(uuid) from public, anon;
grant execute on function public.get_battle_opponent(uuid) to authenticated;
