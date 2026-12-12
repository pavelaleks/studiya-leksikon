-- Ступень тренажёра можно назначить в занятие или домашнее задание.
-- Каждая ступень — строка в tasks (source 'trainer', source_ref '<тренажёр>-<ступень>'), вне общего банка:
-- is_published = false, ученик видит её только внутри своего занятия.
-- Ступень пройдена (70 % с первого раза) → в attempts появляется верный ответ «8 из 10» с item_id,
-- поэтому отметки о выполнении, напоминания о сроке и автозакрытие работают как для обычных заданий.

alter table public.tasks drop constraint if exists tasks_source_check;
alter table public.tasks add constraint tasks_source_check
  check (source in ('ege-rus', 'oge-rus', 'vpr-rus', 'ege-lit', 'oge-lit', 'itog', 'trainer'));
alter table public.tasks drop constraint if exists tasks_answer_mode_check;
alter table public.tasks add constraint tasks_answer_mode_check
  check (answer_mode in ('digits-any', 'digits-fixed', 'word', 'numbers', 'lit-short', 'lit-match', 'open', 'essay', 'trainer'));

insert into public.tasks (source, bank_file, source_ref, position, task_no, topic, answer_mode, list_item, is_published)
select 'trainer', v.slug, v.slug || '-' || v.lvl, v.pos, v.lvl, v.title, 'trainer',
       jsonb_build_object('trainer', v.title, 'questionText', v.name || case when v.name like '%?' then ' ' else '. ' end || v.sub), false
from (values
  ('osnova', 1, 1, 'Рентген предложения', 'Один глагол', 'Простое глагольное сказуемое'),
  ('osnova', 2, 2, 'Рентген предложения', 'Глагол с помощником', 'Составное глагольное сказуемое'),
  ('osnova', 3, 3, 'Рентген предложения', 'Сказуемое без действия', 'Составное именное сказуемое'),
  ('osnova', 4, 4, 'Рентген предложения', 'Три корзины', 'Быстро различаем виды сказуемых'),
  ('osnova', 5, 5, 'Рентген предложения', 'Подлежащее в маске', 'Не только существительное'),
  ('osnova', 6, 6, 'Рентген предложения', 'Подлежащего нет?', 'Основа из одного сказуемого'),
  ('osnova', 7, 7, 'Рентген предложения', 'Сколько здесь основ?', 'Простое или сложное предложение'),
  ('osnova', 8, 8, 'Рентген предложения', 'Детектор ошибок', 'Приёмы составителей ОГЭ'),
  ('odnosostavnye', 1, 9, 'Кто это сделал?', 'Есть ли хозяин?', 'Односоставное или двусоставное'),
  ('odnosostavnye', 2, 10, 'Кто это сделал?', 'Я, ты, мы, вы', 'Определённо-личные'),
  ('odnosostavnye', 3, 11, 'Кто это сделал?', 'Кто-то там', 'Неопределённо-личные'),
  ('odnosostavnye', 4, 12, 'Кто это сделал?', 'Само собой', 'Безличные'),
  ('odnosostavnye', 5, 13, 'Кто это сделал?', 'Просто есть', 'Назывные и их двойники'),
  ('odnosostavnye', 6, 14, 'Кто это сделал?', 'Четыре корзины', 'Быстро различаем все типы'),
  ('odnosostavnye', 7, 15, 'Кто это сделал?', 'Часть сложного', 'Как в задании 3 ОГЭ'),
  ('odnosostavnye', 8, 16, 'Кто это сделал?', 'Про всех сразу', 'Обобщённо-личные'),
  ('prilozheniya', 1, 17, 'Второе имя', 'Найди второе имя', 'Что такое приложение'),
  ('prilozheniya', 2, 18, 'Второе имя', 'Поверни падеж', 'Согласованное и несогласованное'),
  ('prilozheniya', 3, 19, 'Второе имя', 'Пробел, дефис, кавычки', 'Как записать два слова рядом'),
  ('prilozheniya', 4, 20, 'Второе имя', 'Рядом с именем', 'Запятые у имени и местоимения'),
  ('prilozheniya', 5, 21, 'Второе имя', 'Рядом с обычным словом', 'Сосед, дед, хозяйка и их вторые имена'),
  ('prilozheniya', 6, 22, 'Второе имя', 'Приложение с «как»', 'Потому что или в качестве?'),
  ('prilozheniya', 7, 23, 'Второе имя', 'Когда нужно тире', 'Запятая, тире или ничего'),
  ('prilozheniya', 8, 24, 'Второе имя', 'Зачем здесь знак?', 'Как в задании 4 ОГЭ'),
  ('skhemy', 1, 25, 'Чертёж предложения', 'Где граница?', 'Простое или сложное предложение'),
  ('skhemy', 2, 26, 'Чертёж предложения', 'Одно «и», три схемы', 'Нужна ли запятая перед «и»'),
  ('skhemy', 3, 27, 'Чертёж предложения', 'Квадратные и круглые', 'Главная и придаточная часть'),
  ('skhemy', 4, 28, 'Чертёж предложения', 'Без союза', 'Запятая, двоеточие или тире'),
  ('skhemy', 5, 29, 'Чертёж предложения', 'Обороты в схеме', 'Причастный и деепричастный'),
  ('skhemy', 6, 30, 'Чертёж предложения', 'Всё вместе', 'Обороты внутри сложного предложения'),
  ('skhemy', 7, 31, 'Чертёж предложения', 'Выбери схему', 'Три части и больше'),
  ('skhemy', 8, 32, 'Чертёж предложения', 'Оживи схему', 'По схеме найти предложение')
) as v(slug, lvl, pos, title, name, sub)
on conflict (source, source_ref) do update
  set position = excluded.position, topic = excluded.topic, list_item = excluded.list_item;

create or replace function public.trainer_run_to_lesson()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.level = 0 or new.total < 5 or new.correct < new.total * 0.7 then return null; end if;
  insert into public.attempts (student_id, task_id, item_id, answer, is_correct, seconds)
  select new.student_id, i.task_id, i.id, new.correct || ' из ' || new.total, true, new.seconds
    from public.tasks t
    join public.lesson_items i on i.task_id = t.id and not i.hidden
    join public.lessons l on l.id = i.lesson_id and l.status = 'live'
   where t.source = 'trainer' and t.source_ref = new.trainer || '-' || new.level
     and public.can_access_lesson(l.id)
     and public.item_open_for_answers(i.id, new.student_id)
     and not exists (select 1 from public.attempts a
                      where a.item_id = i.id and a.student_id = new.student_id and a.is_correct);
  return null;
end $$;
revoke execute on function public.trainer_run_to_lesson() from public, anon, authenticated;

drop trigger if exists trainer_runs_to_lesson on public.trainer_runs;
create trigger trainer_runs_to_lesson after insert on public.trainer_runs
  for each row execute function public.trainer_run_to_lesson();

-- Тренажёры не смешиваются со статистикой по номерам экзамена.
create or replace view public.task_stats with (security_invoker = true) as
select a.student_id, t.source, t.task_no,
       count(*)                            as tries,
       count(distinct a.task_id)           as tasks_seen,
       count(distinct a.task_id) filter (where a.is_correct) as tasks_solved,
       round(avg(a.is_correct::int) * 100) as pct_correct,
       max(a.created_at)                   as last_activity
from public.attempts a join public.tasks t on t.id = a.task_id
where t.source <> 'trainer'
group by a.student_id, t.source, t.task_no;

-- Таблица «Ход работы» обновляется и после неудачного раунда.
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'trainer_runs') then
    alter publication supabase_realtime add table public.trainer_runs;
  end if;
end $$;

notify pgrst, 'reload schema';
