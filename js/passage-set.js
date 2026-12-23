/**
 * Задания к одному тексту. На экзамене несколько номеров идут по общему тексту (ОГЭ 2–3 и 10–13,
 * ЕГЭ 1–3 и 23–27, ВПР 1–7 и 8–12, литература) — здесь всё, что держит их вместе:
 *  - pickBySets — автоподбор к занятию: отмеченные номера берутся из одного текста;
 *  - siblingsByPassage — что ещё есть в банке к тем же текстам (подсказки преподавателю);
 *  - mountPassageSet — подсказка ученику под заданием: «к этому тексту есть ещё…».
 * Связь хранится в базе: tasks.text_set. Обычно это passage_id; отличается, когда один и тот же текст
 * записан несколько раз (ОГЭ по литературе: стихотворение к № 3 и оно же вместе со вторым — к № 4).
 */
import { escapeHtml } from "./ui.js";
import { EXAMS } from "./exams.js?v=land211";
import { chooseSets } from "./task-pick.js?v=land211";
import { TRACK_HREF } from "./track.js?v=land211";
import { accessState, currentUser, humanError, supa } from "./supa.js";

const WRITTEN = new Set(["open", "essay"]);
const isWritten = (t) => WRITTEN.has(t.answer_mode);

/** Номера экзамена, которые идут по одному тексту с номером no (вместе с ним); [] — номер сам по себе. */
export function groupOf(source, no) {
  return EXAMS[source]?.groups.find((g) => g.includes(Number(no))) || [];
}

/** «2, 3» → подсказка у номеров автоподбора: что пойдёт одним текстом и чего к тексту не хватает. */
export function setHints(source, nos) {
  const ex = EXAMS[source];
  if (!ex) return [];
  return ex.groups
    .map((g) => {
      const on = g.filter((n) => nos.includes(n));
      const off = g.filter((n) => !nos.includes(n));
      const auto = off.filter((n) => !ex.written.includes(n));
      // письменные номера сами не предлагаем, если в группе есть задания с автопроверкой
      const allWritten = g.every((n) => ex.written.includes(n));
      return { on, missing: allWritten ? off : auto };
    })
    .filter((h) => h.on.length && (h.on.length > 1 || h.missing.length));
}

/**
 * Автоподбор: per заданий на каждый номер; номера с общим текстом — из одного текста, подряд.
 * banks — [{ bank, no }], exclude — Set id, usage — что ученики уже видели (taskUsage).
 */
export async function pickBySets({ source, banks, per = 1, exclude = new Set(), usage }) {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supa
      .from("tasks")
      .select("id, bank_file, text_set, answer_mode")
      .eq("source", source)
      .in("bank_file", banks.map((b) => b.bank))
      .eq("is_published", true)
      .order("id")
      .range(from, from + 999);
    if (error) throw humanError(error);
    rows.push(...data);
    if (data.length < 1000) break;
  }
  const noOf = new Map(banks.map((b) => [b.bank, Number(b.no)]));
  const pool = rows.filter((r) => !exclude.has(r.id)).map((r) => ({ ...r, no: noOf.get(r.bank_file) }));
  return chooseSets({ pool, nos: banks.map((b) => Number(b.no)), groups: EXAMS[source]?.groups || [], per, usage });
}

/** Задания банка к этим текстам: Map text_set → [task] по порядку номеров. */
export async function siblingsByPassage(textSets, fields = "id, source, bank_file, source_ref, task_no, answer_mode, text_set") {
  const ids = [...new Set(textSets.filter(Boolean))];
  const out = new Map();
  for (let i = 0; i < ids.length; i += 60) {
    const { data, error } = await supa
      .from("tasks")
      .select(fields)
      .in("text_set", ids.slice(i, i + 60))
      .eq("is_published", true)
      .not("task_no", "is", null)
      .order("task_no")
      .order("id")
      .limit(1000);
    if (error) throw humanError(error);
    data.forEach((t) => out.set(t.text_set, [...(out.get(t.text_set) || []), t]));
  }
  return out;
}

/** Чего к тексту задания ещё не взяли: по одному заданию на каждый другой номер; taken(id) — уже взято. */
export function missingFor(task, sets, taken = () => false) {
  const list = sets.get(task.text_set) || [];
  const have = new Set([task.task_no, ...list.filter((t) => taken(t.id)).map((t) => t.task_no)]);
  const out = [];
  list.forEach((t) => {
    if (have.has(t.task_no)) return;
    have.add(t.task_no);
    out.push(t);
  });
  return out;
}

/** Кнопки «+ № 3» для преподавателя: data-ps-add — id через запятую. */
export function addChipsHtml(missing) {
  if (!missing.length) return "";
  const chip = (ids, text) => `<button type="button" class="ps-chip" data-ps-add="${ids.join(",")}">+ ${text}</button>`;
  return `<span class="ps-add"><span class="muted">К этому же тексту:</span> ${missing
    .map((t) => chip([t.id], `№ ${t.task_no}${isWritten(t) ? " (письм.)" : ""}`))
    .join("")}${missing.length > 1 ? chip(missing.map((t) => t.id), "все") : ""}</span>`;
}

/* ------------------------------------------------------------------ */
/* Ученику: «к этому тексту есть ещё задания»                           */
/* ------------------------------------------------------------------ */

const hrefOf = (t) => `${TRACK_HREF[t.source]}/${t.task_no}/${encodeURIComponent(t.source_ref)}`;

export async function mountPassageSet(root, taskId) {
  const article = root.querySelector(".lit-problem");
  const state = accessState();
  if (!article || !taskId || (state !== "student" && state !== "teacher")) return;
  try {
    const { data: me } = await supa.from("tasks").select("id, source, task_no, text_set").eq("id", taskId).maybeSingle();
    if (!me?.text_set || me.task_no == null || !TRACK_HREF[me.source]) return;
    const list = ((await siblingsByPassage([me.text_set])).get(me.text_set) || []).filter((t) => t.source === me.source);
    const ids = list.map((t) => t.id);
    const nos = [...new Set(list.map((t) => t.task_no))];
    if (nos.length < 2) return;
    const uid = currentUser()?.id;
    const [{ data: att }, { data: works }] = await Promise.all([
      supa.from("attempts").select("task_id").eq("student_id", uid).eq("is_correct", true).in("task_id", ids),
      supa.from("written_works").select("task_id").eq("student_id", uid).neq("status", "draft").in("task_id", ids),
    ]);
    const done = new Set([...(att || []), ...(works || [])].map((r) => r.task_id));
    if (!article.isConnected || article.querySelector(".ps-box")) return;

    // на номер — одно задание: само открытое, решённое или первое
    const items = nos.map((n) => {
      const same = list.filter((t) => t.task_no === n);
      return same.find((t) => t.id === me.id) || same.find((t) => done.has(t.id)) || same[0];
    });
    const box = document.createElement("section");
    box.className = "ps-box";
    box.setAttribute("aria-live", "polite");
    const draw = (answered) => {
      // дальше — по кругу от текущего номера; сначала задания с автопроверкой
      const at = items.findIndex((t) => t.id === me.id);
      const left = [...items.slice(at + 1), ...items.slice(0, at)].filter((t) => !done.has(t.id));
      const next = left.find((t) => !isWritten(t)) || left[0];
      const all = !left.length && done.has(me.id);
      box.classList.toggle("is-hot", Boolean(answered && next));
      box.innerHTML = `
        <p class="ps-title"><strong>${
          all ? "Все задания к этому тексту сделаны" : answered && next ? "Текст уже прочитан — можно решить и остальные задания к нему" : "К этому тексту есть и другие задания"
        }</strong>${all || answered ? "" : ` <span class="muted">На экзамене они идут подряд: текст читают один раз.</span>`}</p>
        <div class="ps-row">${items
          .map((t) =>
            t.id === me.id
              ? `<span class="ps-no is-here${done.has(t.id) ? " is-done" : ""}" aria-current="true">${t.task_no}${done.has(t.id) ? " ✓" : ""}</span>`
              : `<a class="ps-no${done.has(t.id) ? " is-done" : ""}" href="${hrefOf(t)}" aria-label="Задание ${t.task_no}${done.has(t.id) ? ", сделано" : ""}">${t.task_no}${done.has(t.id) ? " ✓" : ""}${isWritten(t) ? "<small>письменно</small>" : ""}</a>`
          )
          .join("")}
          ${next ? `<a class="btn${answered ? "" : " secondary"} ps-next" href="${hrefOf(next)}">Задание ${next.task_no} →</a>` : ""}
          ${state === "teacher" ? `<a class="btn secondary" href="#/cabinet/assign?add=${items.map((t) => t.id).join(",")}">Назначить весь текст</a>` : ""}</div>`;
    };
    draw(done.has(me.id));
    article.insertBefore(box, article.querySelector(".lit-pager"));
    const onAnswer = (e) => {
      if (!box.isConnected) return window.removeEventListener("lx:answer", onAnswer);
      const d = e.detail || {};
      if (d.taskId !== me.id || !(d.correct || d.written)) return;
      done.add(me.id);
      draw(true);
    };
    window.addEventListener("lx:answer", onAnswer);
  } catch {
    /* подсказка не обязательна */
  }
}
