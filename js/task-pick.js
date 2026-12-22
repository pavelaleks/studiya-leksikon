/**
 * Выбор заданий без лишних повторов.
 *  - taskUsage — что эти ученики уже решали или получали в других занятиях;
 *  - chooseSets — сам выбор: сначала новое, номера с общим текстом — вместе, повторы — по порядку пользы;
 *  - repeatNote — что сказать преподавателю, если новых заданий не хватило.
 */
import { humanError, supa } from "./supa.js";

const rnd = (list) => list[Math.floor(Math.random() * list.length)];
const chunks = (arr, n = 150) => Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n));

/** Все строки запроса: сервер отдаёт не больше тысячи за раз. */
async function allRows(build) {
  const out = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await build().order("id").range(from, from + 999);
    if (error) throw humanError(error);
    out.push(...data);
    if (data.length < 1000) return out;
  }
}

/**
 * Что ученики уже видели: Map task_id → { why, at, rank }. Чего в Map нет — новое.
 * why: "skipped" — задавали, но никто не решил; "mistake" — решали, верного ответа нет;
 *      "solved" — решено или сдано; "open" — задано в занятии, которое ещё идёт или готовится.
 * rank — порядок повторов: сначала то, где верно ответили меньше учеников, потом — кто видел меньше,
 * потом — давнее; не решённое из открытых занятий — в самом конце, чтобы не выдать одно и то же дважды.
 */
export async function taskUsage(roster = [], groupId = null, exceptLesson = null) {
  const map = new Map();
  const of = (id) => {
    if (!map.has(id)) map.set(id, { seen: new Set(), ok: new Set(), at: "", open: false });
    return map.get(id);
  };
  const later = (u, at) => (u.at = at > u.at ? at : u.at);
  const lessonCols = "id, status, created_at";
  const lessons = new Map();
  const addLessons = (rows) => rows.forEach((l) => l.id !== exceptLesson && lessons.set(l.id, l));
  const groups = new Set(groupId ? [groupId] : []);
  if (roster.length) {
    const [att, works, own, gm, la] = await Promise.all([
      allRows(() => supa.from("attempts").select("id, task_id, student_id, is_correct, created_at").in("student_id", roster)),
      allRows(() => supa.from("written_works").select("id, task_id, student_id, updated_at").in("student_id", roster).neq("status", "draft")),
      allRows(() => supa.from("lessons").select(lessonCols).in("student_id", roster)),
      supa.from("group_members").select("group_id").in("student_id", roster),
      supa.from("lesson_assignees").select("lesson_id").in("student_id", roster),
    ]);
    for (const r of [gm, la]) if (r.error) throw humanError(r.error);
    att.forEach((a) => {
      const u = of(a.task_id);
      u.seen.add(a.student_id);
      if (a.is_correct) u.ok.add(a.student_id);
      later(u, a.created_at);
    });
    works.forEach((w) => {
      if (!w.task_id) return;
      const u = of(w.task_id);
      u.seen.add(w.student_id);
      u.ok.add(w.student_id);
      later(u, w.updated_at);
    });
    addLessons(own);
    gm.data.forEach((g) => groups.add(g.group_id));
    const ids = [...new Set(la.data.map((l) => l.lesson_id))];
    for (const part of chunks(ids)) addLessons(await allRows(() => supa.from("lessons").select(lessonCols).in("id", part)));
  }
  if (groups.size) addLessons(await allRows(() => supa.from("lessons").select(lessonCols).in("group_id", [...groups])));
  for (const part of chunks([...lessons.keys()])) {
    const items = await allRows(() => supa.from("lesson_items").select("id, task_id, lesson_id").in("lesson_id", part));
    items.forEach((i) => {
      const l = lessons.get(i.lesson_id);
      const u = of(i.task_id);
      if (l.status !== "done" && !u.seen.size) u.open = true;
      if (!u.seen.size) later(u, l.created_at);
    });
  }
  const key = (u) => [u.open ? 1 : 0, u.ok.size, u.seen.size, u.at];
  [...map.values()]
    .map((u) => ({ u, k: key(u) }))
    .sort((a, b) => a.k[0] - b.k[0] || a.k[1] - b.k[1] || a.k[2] - b.k[2] || (a.k[3] < b.k[3] ? -1 : a.k[3] > b.k[3] ? 1 : 0))
    .forEach(({ u }, i) => {
      u.rank = i;
      u.why = u.open ? "open" : !u.seen.size ? "skipped" : !u.ok.size ? "mistake" : "solved";
    });
  return map;
}

/** Одно задание из списка: новое, а если новых нет — первый по очереди повтор. */
export function bestOf(list, usage) {
  const fresh = list.filter((t) => !usage.has(t.id));
  if (fresh.length) return rnd(fresh);
  return list.reduce((a, b) => (!a || usage.get(b.id).rank < usage.get(a.id).rank ? b : a), null);
}

/**
 * Сам выбор: pool — [{ id, no, passage_id }], per — сколько на каждый номер, usage — из taskUsage.
 * whole — полнота набора к тексту важнее новизны (вариант экзамена).
 */
export function chooseSets({ pool, nos, groups, per, usage = new Map(), whole = false }) {
  const taken = new Set();
  const best = (list) => {
    const t = bestOf(list.filter((x) => !taken.has(x.id)), usage);
    if (t) taken.add(t.id);
    return t;
  };
  const blocks = [];
  const inGroup = new Set();
  for (const g of groups) {
    const want = g.filter((n) => nos.includes(n));
    if (!want.length) continue;
    want.forEach((n) => inGroup.add(n));
    const need = new Map(want.map((n) => [n, per]));
    const texts = new Map();
    pool.forEach((t) => {
      if (!need.has(t.no) || !t.passage_id) return;
      if (!texts.has(t.passage_id)) texts.set(t.passage_id, []);
      texts.get(t.passage_id).push(t);
    });
    const used = new Set();
    for (;;) {
      const open = want.filter((n) => need.get(n) > 0);
      if (!open.length) break;
      // Лучший текст: больше новых заданий к нужным номерам, потом — просто больше номеров;
      // при равенстве — тот, повторить который полезнее.
      let top = [];
      let topScore = null;
      for (const [pid, list] of texts) {
        const picks = open.map((n) => bestOf(list.filter((t) => t.no === n && !taken.has(t.id)), usage)).filter(Boolean);
        if (!picks.length) continue;
        const old = picks.filter((t) => usage.has(t.id)).map((t) => usage.get(t.id).rank);
        const fresh = picks.length - old.length;
        const cost = old.length ? old.reduce((a, b) => a + b, 0) / old.length : 0;
        const score = [...(whole ? [picks.length, fresh] : [fresh, picks.length]), used.has(pid) ? 0 : 1, -cost];
        const at = topScore ? score.findIndex((x, i) => x !== topScore[i]) : 0;
        if (at === -1) top.push(pid);
        else if (!topScore || score[at] > topScore[at]) (topScore = score), (top = [pid]);
      }
      if (!top.length) break;
      const pid = rnd(top);
      used.add(pid);
      const block = [];
      open.forEach((n) => {
        const t = best(texts.get(pid).filter((x) => x.no === n));
        if (!t) return;
        block.push(t);
        need.set(n, need.get(n) - 1);
      });
      blocks.push({ at: want[0], tasks: block });
    }
    // заданий с текстом не хватило — добираем без текста
    want.forEach((n) => {
      for (let k = need.get(n); k > 0; k -= 1) {
        const t = best(pool.filter((x) => x.no === n));
        if (t) blocks.push({ at: n, tasks: [t] });
      }
    });
  }
  nos.filter((n) => !inGroup.has(n)).forEach((n) => {
    const list = pool.filter((x) => x.no === n);
    const tasks = Array.from({ length: per }, () => best(list)).filter(Boolean);
    if (tasks.length) blocks.push({ at: n, tasks });
  });
  return blocks
    .map((b, i) => ({ ...b, i }))
    .sort((a, b) => a.at - b.at || a.i - b.i)
    .flatMap((b) => b.tasks)
    .map((t) => (usage.has(t.id) ? { ...t, repeat: usage.get(t.id) } : t));
}

const plural = (n, one, few, many) => (n % 10 === 1 && n % 100 !== 11 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? few : many);
const ruDate = (at) => new Date(at).toLocaleDateString("ru-RU", { day: "numeric", month: "long" });
const WHY = {
  skipped: () => "задавали раньше, но никто не решил",
  mistake: () => "решали с ошибкой",
  open: () => "уже задано в другом открытом занятии",
  solved: (at) => `решали, последний раз ${ruDate(at)}`,
};

/** Предупреждение преподавателю: какие задания — повторы и чего не хватило в банке ("" — всё новое). */
export function repeatNote(tasks, nos = [], per = 1) {
  const lines = [];
  const byNo = new Map();
  tasks.filter((t) => t.repeat).forEach((t) => byNo.set(t.no, [...(byNo.get(t.no) || []), t.repeat]));
  const n = [...byNo.values()].flat().length;
  if (n) {
    const what = [...byNo].map(([no, list]) => {
      const last = list.reduce((m, u) => (u.at > m ? u.at : m), "");
      const why = [...new Set(list.map((u) => u.why))].map((w) => WHY[w](last)).join("; ");
      return `№ ${no}${list.length > 1 ? ` × ${list.length}` : ""} — ${why}`;
    });
    lines.push(`Новых заданий не хватило, взято ${n} ${plural(n, "повтор", "повтора", "повторов")}: ${what.join(" · ")}.`);
  }
  const short = nos.map((no) => [no, tasks.filter((t) => t.no === no).length]).filter(([, k]) => k < per);
  if (short.length) lines.push(`В банке меньше заданий, чем нужно: ${short.map(([no, k]) => `№ ${no} — ${k} из ${per}`).join(", ")}.`);
  return lines.join(" ");
}
