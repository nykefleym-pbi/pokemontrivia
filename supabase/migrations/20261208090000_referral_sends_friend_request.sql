-- Entering a referral code makes the two players friends right away, on both sides (Paul 2026-12-08).
-- Same as before plus the friendship; a failure there never blocks the referral itself.
CREATE OR REPLACE FUNCTION public.claim_referral(_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid uuid := auth.uid();
  v_referrer uuid;
  v_today_count int;
  v_capped boolean;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'no_session');
  end if;

  select id into v_referrer from public.profiles where friend_code = upper(trim(_code));
  if v_referrer is null then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if v_referrer = v_uid then
    return jsonb_build_object('ok', false, 'error', 'self');
  end if;
  if exists (select 1 from public.referrals where referred_id = v_uid) then
    return jsonb_build_object('ok', false, 'error', 'already_referred');
  end if;

  select count(*) into v_today_count from public.referrals
    where referrer_id = v_referrer and created_at >= date_trunc('day', now());
  v_capped := v_today_count >= 5;

  insert into public.referrals (referrer_id, referred_id, referrer_reward_claimed)
  values (v_referrer, v_uid, v_capped);

  begin
    insert into public.friends (owner_id, friend_id) values (v_uid, v_referrer) on conflict do nothing;
    insert into public.friends (owner_id, friend_id) values (v_referrer, v_uid) on conflict do nothing;
    update public.friend_requests set status = 'accepted', responded_at = now()
      where status = 'pending'
        and ((from_id = v_uid and to_id = v_referrer) or (from_id = v_referrer and to_id = v_uid));
  exception when others then
    null;
  end;

  return jsonb_build_object('ok', true, 'referrerRewarded', not v_capped);
end;
$function$;
