-- Ступени тренажёра «Почему здесь знак?» (js/znaki.js): их можно назначить в занятие или домашнее задание.
-- Строки «Второго имени» (prilozheniya) остаются, но в списке для назначения их больше нет (js/lessons.js).
insert into public.tasks (source, bank_file, source_ref, position, task_no, topic, answer_mode, list_item, is_published)
select 'trainer', v.slug, v.slug || '-' || v.lvl, v.pos, v.lvl, v.title, 'trainer',
       jsonb_build_object('trainer', v.title, 'questionText', v.name || '. ' || v.sub), false
from (values
  ('znaki', 1, 33, 'Почему здесь знак?', 'Сначала основы', 'Где кончается одна часть и начинается другая'),
  ('znaki', 2, 34, 'Почему здесь знак?', 'Запятая перед «и»', 'Однородные члены или две основы'),
  ('znaki', 3, 35, 'Почему здесь знак?', 'Обороты и придаточные', 'Где начало, а где забытый конец'),
  ('znaki', 4, 36, 'Почему здесь знак?', 'Двоеточие или тире', 'Вставь «потому что» или «поэтому»'),
  ('znaki', 5, 37, 'Почему здесь знак?', 'Кавычки и прямая речь', 'Чужие слова, названия и настоящие имена'),
  ('znaki', 6, 38, 'Почему здесь знак?', 'Ловушки', 'Знак хочется поставить, но нужен ли он'),
  ('znaki', 7, 39, 'Почему здесь знак?', 'Правило и пример', 'Как в задании 4 ОГЭ'),
  ('znaki', 8, 40, 'Почему здесь знак?', 'Экзамен', 'Целый текст, как в задании 5 ОГЭ')
) as v(slug, lvl, pos, title, name, sub)
on conflict (source, source_ref) do update
  set position = excluded.position, topic = excluded.topic, list_item = excluded.list_item;
