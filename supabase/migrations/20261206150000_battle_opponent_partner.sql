-- Friend battles now stand the friend's partner Pokémon on their side of the field,
-- like a regular battle (Paul 2026-12-06), so get_battle_opponent also returns the
-- partner's dex id. Still only to a player who shares a match with them; the rest
-- of the profile (friend code, XP, rating, claim dates) stays private.
-- The return columns change, so the function is dropped and made again.
drop function if exists public.get_battle_opponent(uuid);

create function public.get_battle_opponent(_user_id uuid)
returns table (id uuid, trainer_name text, trainer_sprite text, level integer, ace_pokemon_id integer)
language sql
stable
security definer
set search_path = public
as $$
  select p.id, p.trainer_name, p.trainer_sprite, p.level, p.ace_pokemon_id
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
