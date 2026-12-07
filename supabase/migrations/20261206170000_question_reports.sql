-- Players report a wrong or confusing question from Review your answer (Paul 2026-12-06).
-- Saved only: nothing changes in the game automatically; reports are read in the
-- dashboard and the question is corrected by hand. Write-only for players, like feedback.
create table public.question_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  question text not null check (char_length(question) between 1 and 1000),
  correct_answer text check (correct_answer is null or char_length(correct_answer) <= 300),
  chosen_answer text check (chosen_answer is null or char_length(chosen_answer) <= 300),
  reason text not null check (reason in ('wrong_answer', 'confusing', 'typo', 'other')),
  note text check (note is null or char_length(note) <= 500),
  -- Filled on insert when the text matches a curated question, so a fix can find the row.
  question_id uuid references public.curated_questions(id) on delete set null,
  created_at timestamptz not null default now()
);

create index question_reports_question_id_idx on public.question_reports (question_id);

create or replace function public.question_reports_link()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.question_id is null then
    select id into new.question_id from public.curated_questions where question = new.question limit 1;
  end if;
  return new;
end $$;

create trigger question_reports_link before insert on public.question_reports
  for each row execute function public.question_reports_link();

alter table public.question_reports enable row level security;
grant insert on public.question_reports to authenticated;

create policy "question_reports_insert_own" on public.question_reports
  for insert to authenticated
  with check (user_id = auth.uid());
