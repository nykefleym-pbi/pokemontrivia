-- Ultra Beast signature abilities (owner 2026-12-02): the two rows whose engine spec
-- inflicts a status need their server-rolled engine_status rows, the same shape
-- scripts/gen-engine-status-sql.ts emits (effect_index 80). Everything else these
-- seven rows do (stat stages, multipliers, ignore-Defense, Pheromosa's recoil) is
-- carried by the client tick specs and the pvp-live-resolve-turn engine bundle.
insert into public.pvp_signature_effects (pokemon_id, effect_index, phase, target, kind, payload) values
  (793, 80, 'engine_status', 'opponent', 'status', '{"chance":0.2,"status":"badly-poisoned","questions":3}'::jsonb),
  (796, 80, 'engine_status', 'opponent', 'status', '{"chance":0.3,"status":"paralysis","questions":3}'::jsonb)
on conflict do nothing;
