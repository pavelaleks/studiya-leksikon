-- Раунды интерактивных тренажёров студии (первый — «Рентген предложения», trainer = 'osnova').
-- Ответы проверяет страница, база хранит только итог раунда: для преподавателя, очков и серии дней.

create table if not exists public.trainer_runs (
  id         uuid primary key default gen_random_uuid(),
  student_id uuid not null default auth.uid() references public.profiles on delete cascade,
  trainer    text not null check (trainer ~ '^[a-z0-9-]{2,40}$'),
  level      smallint not null check (level between 0 and 50),        -- 0 — смешанный раунд и работа над ошибками
  correct    smallint not null check (correct >= 0),
  total      smallint not null check (total between 1 and 40),
  skills     jsonb not null default '{}' check (length(skills::text) < 2000), -- {"sgs": [верно, всего]}
  seconds    integer check (seconds between 0 and 7200),
  created_at timestamptz not null default now(),
  check (correct <= total)
);
create index if not exists trainer_runs_student_idx on public.trainer_runs (student_id, created_at desc);

alter table public.trainer_runs enable row level security;
drop policy if exists teacher_all on public.trainer_runs;
create policy teacher_all on public.trainer_runs for all to authenticated
  using (public.is_teacher()) with check (public.is_teacher());
drop policy if exists own_select on public.trainer_runs;
create policy own_select on public.trainer_runs for select to authenticated using (student_id = auth.uid());
drop policy if exists own_insert on public.trainer_runs;
create policy own_insert on public.trainer_runs for insert to authenticated
  with check (student_id = auth.uid() and public.has_access());

revoke all on public.trainer_runs from anon, authenticated;
grant select, delete on public.trainer_runs to authenticated;
-- время и ученика ставит база, подделать их нельзя
grant insert (id, trainer, level, correct, total, skills, seconds) on public.trainer_runs to authenticated;

-- Ступень пройдена (70 % с первого раза) — 15 очков, один раз за каждую ступень.
create or replace function public.award_trainer_xp()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.level > 0 and new.total >= 5 and new.correct >= new.total * 0.7 then
    insert into public.xp_events (student_id, kind, points, ref)
    values (new.student_id, 'trainer', 15, new.trainer || ':' || new.level)
    on conflict do nothing;
  end if;
  return null;
end $$;

drop trigger if exists trainer_runs_award_xp on public.trainer_runs;
create trigger trainer_runs_award_xp after insert on public.trainer_runs
  for each row execute function public.award_trainer_xp();

-- День с тренажёром тоже идёт в серию дней (в цель дня — нет: она считает задания банка).
create or replace view public.my_days with (security_invoker = true) as
select d, count(*)::int as actions, sum(correct)::int as correct from (
  select (a.created_at at time zone 'Asia/Barnaul')::date as d, a.is_correct::int as correct
    from public.attempts a where a.student_id = auth.uid()
  union all
  select (w.submitted_at at time zone 'Asia/Barnaul')::date, 0
    from public.written_works w where w.student_id = auth.uid() and w.submitted_at is not null
  union all
  select (r.created_at at time zone 'Asia/Barnaul')::date, 0
    from public.trainer_runs r where r.student_id = auth.uid()
) x group by d;
