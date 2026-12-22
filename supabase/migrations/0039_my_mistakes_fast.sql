-- «Мои ошибки» быстро: раньше база перебирала все задания (11 тысяч) и для каждого проверяла доступ (≈4 с
-- на каждое открытие кабинета). Теперь сначала берём задания с ошибкой у этого ученика, потом только их ищем в банке.
-- Результат, столбцы и права прежние; доступ к заданиям по-прежнему проверяют правила RLS (security_invoker).
create or replace view public.my_mistakes with (security_invoker = true) as
with last as (
  select distinct on (a.task_id) a.task_id, a.answer, a.is_correct, a.created_at
  from public.attempts a where a.student_id = auth.uid()
  order by a.task_id, a.created_at desc
), viewed as (
  select sv.task_id from public.solution_views sv where sv.student_id = auth.uid()
), wrong as materialized (
  select coalesce(l.task_id, v.task_id) as task_id, l.answer, l.created_at,
         (v.task_id is not null) as viewed_solution
  from last l full join viewed v on v.task_id = l.task_id
  where (l.task_id is not null and not l.is_correct)
     or (v.task_id is not null and coalesce(l.is_correct, false) = false)
)
select t.id as task_id, t.source, t.bank_file, t.source_ref, t.task_no, t.topic,
       w.answer as last_answer, w.created_at as last_try, w.viewed_solution
from wrong w
join public.tasks t on t.id = w.task_id;
