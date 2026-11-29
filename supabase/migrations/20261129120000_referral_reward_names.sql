-- 16.8 (Paul 2026-11-29): the inviter's gift screen names who joined ("A gift from Kai!").
-- Same claim as before; the reply also lists the friends' trainer names and sprites.
-- `count` stays, so older app builds keep working.
create or replace function public.claim_pending_referral_rewards()
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
  v_count int;
  v_friends jsonb;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'no_session');
  end if;

  select count(*),
         coalesce(jsonb_agg(jsonb_build_object('name', coalesce(p.trainer_name, ''), 'sprite', coalesce(p.trainer_sprite, '')) order by r.created_at), '[]'::jsonb)
    into v_count, v_friends
    from public.referrals r
    left join public.profiles p on p.id = r.referred_id
   where r.referrer_id = v_uid and r.referrer_reward_claimed = false;

  update public.referrals
     set referrer_reward_claimed = true
   where referrer_id = v_uid and referrer_reward_claimed = false;

  return jsonb_build_object('ok', true, 'count', v_count, 'friends', v_friends);
end;
$function$;
