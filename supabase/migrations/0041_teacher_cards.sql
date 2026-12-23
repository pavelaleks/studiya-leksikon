-- Словарь преподавателя: карточка правила и карточка слова. Ученикам не видны.
create table public.rule_cards (
  id text primary key,
  source text not null,
  task_no smallint not null,
  position smallint not null default 0,
  title text not null,
  body text not null,
  note text,
  updated_at timestamptz not null default now()
);
create table public.word_cards (
  id bigint generated always as identity primary key,
  source text not null,
  task_no smallint not null,
  gap text not null,
  word text not null,
  letter text not null,
  sense text,
  rule_id text not null references public.rule_cards(id),
  why text not null,
  twin text,
  note text,
  updated_at timestamptz not null default now(),
  unique (source, task_no, gap, word)
);
create index word_cards_rule_idx on public.word_cards (rule_id);
alter table public.rule_cards enable row level security;
alter table public.word_cards enable row level security;
revoke all on public.rule_cards, public.word_cards from anon;
grant select, insert, update, delete on public.rule_cards, public.word_cards to authenticated;
create policy teacher_all on public.rule_cards for all to authenticated using (is_teacher()) with check (is_teacher());
create policy teacher_all on public.word_cards for all to authenticated using (is_teacher()) with check (is_teacher());
