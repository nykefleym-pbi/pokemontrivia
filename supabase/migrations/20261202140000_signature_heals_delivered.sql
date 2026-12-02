-- Signature heals (owner 2026-12-02: "fix all healing mechanics for signature moves").
-- Three heals were authored but never reached a live match:
--   717 Yveltal  lifesteal: no path applied it (its post_answer drain row is inert).
--   245 Suicune  heal back damage taken for 3 questions + cure: no path applied either.
--   488 Cresselia full_heal_cure: the engine fires the `bespoke` phase, but the row had
--                no bespoke effects, so nothing happened.
-- Magnitudes are tuned with scripts/balance-sim (all three land 53-55% vs a 50% field):
-- lifesteal 30% (75% simmed 69%), Cresselia 15% = 18 HP (a full heal simmed 73%).

-- 0. Allow the new phase and kinds.
alter table public.pvp_signature_effects
  drop constraint pvp_signature_effects_kind_check,
  add constraint pvp_signature_effects_kind_check check (kind = any (array[
    'stat_stage','status','cure','heal','drain','stat_scale','swap_stages','cleanse','suppress_ability',
    'dot_frac_hp','frac_hp_random','flat_next_question_damage','reflect_opponent_stat','predicted_status_apply',
    'instant_ko','frac_hp_current','receive_zero','shield','lifesteal','heal_from_damage'])),
  drop constraint pvp_signature_effects_phase_check,
  add constraint pvp_signature_effects_phase_check check (phase = any (array[
    'battle_start','post_answer','manual','bespoke','engine_status','m4_fx','index_shield','m4_window','answer_heal']));

-- 1. Cresselia: the bespoke phase now heals and cures.
insert into public.pvp_signature_effects (pokemon_id, effect_index, phase, target, kind, payload) values
  (488, 90, 'bespoke', 'self', 'heal', '{"amount":18}'::jsonb),
  (488, 91, 'bespoke', 'self', 'cure', '{"status":"any"}'::jsonb),
-- 2. The answer-time heals, read by _pvp_sig_answer_heal (no client phase names them).
  (717, 93, 'answer_heal', 'self', 'lifesteal', '{"pct":30}'::jsonb),
  (245, 93, 'answer_heal', 'self', 'heal_from_damage', '{"pct":50,"questions":3,"hpPct":50}'::jsonb)
on conflict do nothing;

-- 3. Applied right after an answer lands, on the damage actually dealt:
--    the attacker's lifesteal, then the defender's heal-back window (opens once per
--    battle when the defender has a status or is below hpPct, curing on open).
--    Skipped while that side's ability is suppressed or (lifesteal) engine-disabled.
create or replace function public._pvp_sig_answer_heal(_match_id uuid, _attacker_is_host boolean, _question_index integer, _dealt integer)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  m public.pvp_live_matches;
  v_qidx int := greatest(0, _question_index);
  v_q_no int := greatest(0, _question_index) + 1;
  a_dex int; d_dex int; a_hp int; d_hp int; a_supp int; d_supp int;
  a_rt jsonb; d_rt jsonb; d_statuses jsonb;
  v_pl jsonb; v_open int; v_changed boolean := false;
begin
  select * into m from public.pvp_live_matches where id = _match_id;
  if not found then return; end if;
  if _attacker_is_host then
    a_dex := case when m.host_partner_id = 151 then m.host_transform_id else m.host_partner_id end;
    d_dex := case when m.guest_partner_id = 151 then m.guest_transform_id else m.guest_partner_id end;
    a_hp := m.host_hp; d_hp := m.guest_hp;
    a_supp := coalesce(m.host_suppressed_until, 0); d_supp := coalesce(m.guest_suppressed_until, 0);
    a_rt := m.host_sig_runtime; d_rt := m.guest_sig_runtime; d_statuses := m.guest_statuses;
  else
    a_dex := case when m.guest_partner_id = 151 then m.guest_transform_id else m.guest_partner_id end;
    d_dex := case when m.host_partner_id = 151 then m.host_transform_id else m.host_partner_id end;
    a_hp := m.guest_hp; d_hp := m.host_hp;
    a_supp := coalesce(m.guest_suppressed_until, 0); d_supp := coalesce(m.host_suppressed_until, 0);
    a_rt := m.guest_sig_runtime; d_rt := m.host_sig_runtime; d_statuses := m.host_statuses;
  end if;

  -- Lifesteal (Yveltal).
  select payload into v_pl from public.pvp_signature_effects
    where pokemon_id = a_dex and phase = 'answer_heal' and kind = 'lifesteal' limit 1;
  if v_pl is not null and coalesce(_dealt, 0) > 0 and a_hp > 0 and v_qidx >= a_supp
     and not coalesce(((a_rt -> a_dex::text) ->> 'disabled')::boolean, false) then
    a_hp := least(120, a_hp + round(_dealt * coalesce((v_pl->>'pct')::numeric, 0) / 100.0)::int);
    v_changed := true;
  end if;

  -- Heal back damage taken (Suicune). The window lives under its own runtime key:
  -- the engine tick rewrites the per-dex entry, so a field there would be lost.
  v_pl := null;
  select payload into v_pl from public.pvp_signature_effects
    where pokemon_id = d_dex and phase = 'answer_heal' and kind = 'heal_from_damage' limit 1;
  if v_pl is not null and d_hp > 0 and v_qidx >= d_supp then
    v_open := coalesce((coalesce(d_rt, '{}'::jsonb) #>> '{_healWin,openQ}')::int, 0);
    if v_open = 0 and (d_hp < round(120 * coalesce((v_pl->>'hpPct')::numeric, 50) / 100.0)
                       or jsonb_array_length(coalesce(d_statuses, '[]'::jsonb)) > 0) then
      v_open := v_q_no;
      d_statuses := public._pvp_cure_status(d_statuses, 'any');
      d_rt := coalesce(d_rt, '{}'::jsonb) || jsonb_build_object('_healWin', jsonb_build_object('openQ', v_q_no));
      v_changed := true;
    end if;
    if v_open > 0 and v_q_no < v_open + coalesce((v_pl->>'questions')::int, 3) and coalesce(_dealt, 0) > 0 then
      d_hp := least(120, d_hp + round(_dealt * coalesce((v_pl->>'pct')::numeric, 0) / 100.0)::int);
      v_changed := true;
    end if;
  end if;

  if not v_changed then return; end if;
  if _attacker_is_host then
    update public.pvp_live_matches set host_hp = a_hp, guest_hp = d_hp, guest_statuses = d_statuses, guest_sig_runtime = d_rt
      where id = _match_id;
  else
    update public.pvp_live_matches set guest_hp = a_hp, host_hp = d_hp, host_statuses = d_statuses, host_sig_runtime = d_rt
      where id = _match_id;
  end if;
end;
$$;

revoke all on function public._pvp_sig_answer_heal(uuid, boolean, integer, integer) from public, anon, authenticated;

-- 4. Hook it into both answer paths, just before each decides whether the match is over.
--    Patched in place so the long function bodies are not retyped; each anchor must
--    match exactly once.
do $$
declare
  v_def text;
  v_anchor text;
  v_call text;
begin
  -- Players (via the pvp-live-resolve-turn Edge Function).
  select pg_get_functiondef('public.apply_pvp_live_answer_v2(uuid,integer,integer,integer,integer,integer,boolean,jsonb,uuid)'::regprocedure) into v_def;
  v_anchor := E'  select * into v_match from public.pvp_live_matches where id = _match_id;\n\n  if v_match.host_hp <= 0 or v_match.guest_hp <= 0 then';
  v_call := E'  perform public._pvp_sig_answer_heal(_match_id, v_i_am_host, _question_index, greatest(0, least(v_dmg, v_opp_hp_before)));\n\n';
  if v_def like '%_pvp_sig_answer_heal%' then
    raise notice 'apply_pvp_live_answer_v2 already patched';
  elsif (length(v_def) - length(replace(v_def, v_anchor, ''))) / length(v_anchor) <> 1 then
    raise exception 'apply_pvp_live_answer_v2: anchor not found exactly once';
  else
    execute replace(v_def, v_anchor, v_call || v_anchor);
  end if;

  -- The Training Bot's moves (the bot is always the guest).
  select pg_get_functiondef('public.apply_bot_pvp_move_v2(uuid,integer,boolean,integer,integer,integer,jsonb,uuid)'::regprocedure) into v_def;
  v_anchor := E'  select * into v_match from public.pvp_live_matches where id = _match_id;\n\n  v_my_dex := case';
  v_call := E'  perform public._pvp_sig_answer_heal(_match_id, false, _question_index, greatest(0, least(v_dmg, v_match.host_hp)));\n\n';
  if v_def like '%_pvp_sig_answer_heal%' then
    raise notice 'apply_bot_pvp_move_v2 already patched';
  elsif (length(v_def) - length(replace(v_def, v_anchor, ''))) / length(v_anchor) <> 1 then
    raise exception 'apply_bot_pvp_move_v2: anchor not found exactly once';
  else
    execute replace(v_def, v_anchor, v_call || v_anchor);
  end if;
end;
$$;
