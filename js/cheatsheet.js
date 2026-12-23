// «Шпаргалка преподавателя» рядом с заданием: нужное правило целиком, теория к номеру, поиск и заметка.
// Модуль загружается только преподавателю (см. practice.js); заметки читает и пишет только он (RLS task_keys).
import { BASE } from "./config.js";
import { accessState, supa } from "./supa.js";
import { escapeHtml } from "./ui.js";
import { mark } from "./markup.js?v=land210";
import { theoryArticleHtml, theoryBody } from "./theory.js?v=land210";
import { loadWordCards, renderWordCards } from "./word-cards.js?v=land210";
import { hitSections, matchRules, searchRules } from "./cheat-match.js?v=land210";

const HIDE_KEY = "leksikon-teacher-hidden";
const BOOKS = ["orthography", "punctuation", "stylistics"];
let rulesPromise = null;
let chaptersPromise = null;

/** Все правила справочника: Map id → правило с названием главы. */
function loadRules() {
  rulesPromise ||= Promise.all(
    BOOKS.map(async (name) => {
      const res = await fetch(new URL(`data/${name}.json`, new URL(BASE, location.href)));
      if (!res.ok) throw new Error("Не удалось загрузить правила");
      return res.json();
    })
  )
    .then((books) => new Map(books.flatMap((b) => b.chapters.flatMap((c) => c.rules.map((r) => [r.id, { ...r, chapterId: c.id, chapterTitle: c.title }])))))
    .catch((err) => {
      rulesPromise = null;
      throw err;
    });
  return rulesPromise;
}

/** Главы справочника, привязанные к номеру задания. */
async function chaptersOf(source, no) {
  chaptersPromise ||= supa
    .from("rule_chapters")
    .select("chapter_id, source, task_nos")
    .then(({ data, error }) => {
      if (error) chaptersPromise = null;
      return data || [];
    });
  return new Set((await chaptersPromise).filter((c) => c.source === source && (c.task_nos || []).includes(Number(no))).map((c) => c.chapter_id));
}

/* ---------- скрыть / показать всё разом ---------- */

export function isHidden() {
  try {
    return localStorage.getItem(HIDE_KEY) === "1";
  } catch {
    return false;
  }
}

function setHidden(on) {
  try {
    localStorage.setItem(HIDE_KEY, on ? "1" : "0");
  } catch {}
  applyHidden();
}

/** Класс на <html>: прячет ответ и шпаргалку на всех заданиях, пока преподаватель не вернёт их. */
export function applyHidden() {
  const on = isHidden();
  document.documentElement.classList.toggle("t-hide", on);
  document.querySelectorAll(".t-hidebar button").forEach((b) => {
    // на показанном ученикам экране не должно быть слов «ответ» и «шпаргалка»
    b.textContent = on ? "Развернуть" : "Скрыть ответ и шпаргалку";
    b.setAttribute("aria-pressed", String(on));
  });
}

/* ---------- правило ---------- */

const plainTitle = (s) => String(s || "").replace(/\{([^{}|]+)(?:\|[a-z])?\}/g, "$1");

function blockHtml(b, hit) {
  const t = b.table;
  const table = t?.headers && t?.rows
    ? `<div class="table-scroll"><table class="rule-table"><thead><tr>${t.headers.map((h) => `<th>${mark(h)}</th>`).join("")}</tr></thead><tbody>${t.rows
        .map((r) => `<tr>${r.map((c, i) => `<td data-label="${escapeHtml(plainTitle(t.headers[i]))}">${mark(c)}</td>`).join("")}</tr>`)
        .join("")}</tbody></table></div>`
    : "";
  return `<section class="theory-block${hit ? " is-hit" : ""}">
    ${b.heading ? `<h4>${mark(b.heading)}</h4>` : ""}
    ${b.body ? `<p>${mark(b.body)}</p>` : ""}
    ${table}
    ${b.examples?.length ? `<ul class="ex-list">${b.examples.map((x) => `<li class="ex-line">${mark(x)}</li>`).join("")}</ul>` : ""}
    ${b.note ? `<div class="note">${mark(b.note)}</div>` : ""}
  </section>`;
}

function ruleHtml(rule, hits) {
  const blocks = rule.theory || [];
  const rest = blocks.map((_, i) => i).filter((i) => !hits.includes(i));
  const some = hits.length > 0 && rest.length > 0;
  return `
    <h3 class="cheat-title">${escapeHtml(rule.title)}</h3>
    ${rule.summary ? `<div class="summary-box">${mark(rule.summary)}</div>` : ""}
    ${some ? hits.map((i) => blockHtml(blocks[i], true)).join("") : blocks.map((b) => blockHtml(b)).join("")}
    ${some ? `<details class="cheat-rest"><summary>Остальные разделы правила (${rest.length})</summary>${rest.map((i) => blockHtml(blocks[i])).join("")}</details>` : ""}
    ${rule.exceptions?.length ? `<div class="exceptions"><strong>Исключения.</strong> ${rule.exceptions.map((x) => mark(x)).join("; ")}</div>` : ""}
    ${rule.typicalMistakes?.length ? `<div class="mistakes"><strong>Типичные ошибки.</strong> ${rule.typicalMistakes.map((x) => mark(x)).join("; ")}</div>` : ""}`;
}

/* ---------- панель ---------- */

/**
 * Поставить шпаргалку после блока с ответом.
 * holder — блок разбора; html — { question, solution } для подбора правила.
 */
export async function mountCheatsheet(holder, taskId, html = {}) {
  if (accessState() !== "teacher" || !holder || !taskId) return;
  holder.parentNode?.querySelectorAll(":scope > .t-hidebar, :scope > .cheat").forEach((el) => el.remove());
  const bar = document.createElement("p");
  bar.className = "t-hidebar";
  bar.innerHTML = `<button type="button" class="linklike"></button>`;
  bar.firstChild.addEventListener("click", () => setHidden(!isHidden()));
  holder.before(bar);
  applyHidden();

  const { data: task, error } = await supa.from("tasks").select("source, task_no, task_keys(teacher_notes)").eq("id", taskId).maybeSingle();
  if (error || !task || !holder.isConnected) return;
  const key = Array.isArray(task.task_keys) ? task.task_keys[0] : task.task_keys;
  const ege = task.source === "ege-rus";
  const russian = /rus|vpr/.test(task.source);
  let note = key?.teacher_notes || "";
  // разбор по словам есть не для всех номеров; без него панель работает как раньше
  const words = ege ? await loadWordCards(task.source, task.task_no, html).catch(() => null) : null;
  if (!holder.isConnected) return;

  const tabs = [
    ...(words ? [["words", "По словам"]] : []),
    ...(ege ? [["rule", "Правило"], ["theory", "Теория"]] : []),
    ...(russian ? [["search", "Поиск"]] : []),
    ["note", "Заметка"],
  ];
  const panel = document.createElement("details");
  panel.className = "cheat";
  panel.open = ege || Boolean(note);
  panel.innerHTML = `
    <summary>Шпаргалка <small class="muted">· видно только вам</small></summary>
    <div class="cheat-tabs" role="tablist">${tabs.map(([id, title]) => `<button type="button" role="tab" data-tab="${id}">${escapeHtml(title)}</button>`).join("")}</div>
    ${tabs.map(([id]) => `<div class="cheat-pane" role="tabpanel" data-pane="${id}" hidden></div>`).join("")}`;
  holder.after(panel);

  const pane = (id) => panel.querySelector(`[data-pane="${id}"]`);
  const ready = new Set();
  const open = async (id) => {
    panel.querySelectorAll("[data-tab]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === id)));
    panel.querySelectorAll("[data-pane]").forEach((p) => (p.hidden = p.dataset.pane !== id));
    if (ready.has(id)) return;
    ready.add(id);
    const box = pane(id);
    if (!box.innerHTML) box.innerHTML = `<p class="muted">Загружаем…</p>`;
    try {
      await FILL[id](box);
    } catch {
      ready.delete(id);
      box.innerHTML = `<p class="muted">Не загрузилось. Откройте вкладку ещё раз.</p>`;
    }
  };
  const noteDot = () => panel.querySelector('[data-tab="note"]').classList.toggle("has-note", Boolean(note.trim()));

  const FILL = {
    words(box) {
      renderWordCards(box, words);
    },
    async rule(box) {
      const [rules, chapters] = await Promise.all([loadRules(), chaptersOf(task.source, task.task_no)]);
      const found = matchRules(task.task_no, html.question, html.solution).filter((f) => rules.has(f.id));
      const other = [...rules.values()].filter((r) => chapters.has(r.chapterId) && !found.some((f) => f.id === r.id));
      if (!found.length && !other.length) {
        box.innerHTML = `<p class="muted">Для этого номера в справочнике нет отдельного правила. Посмотрите теорию или поиск.</p>`;
        return;
      }
      const chip = (r) => `<button type="button" class="ps-chip" data-rule="${r.id}">${escapeHtml(r.title)}</button>`;
      box.innerHTML = `
        ${found.length ? `<div class="cheat-chips">${found.map((f) => chip(rules.get(f.id))).join("")}</div>` : `<p class="muted">Точное правило определить не удалось — выберите сами:</p><div class="cheat-chips">${other.map(chip).join("")}</div>`}
        <div class="cheat-rule"></div>
        ${found.length && other.length ? `<details class="cheat-rest"><summary>Ещё правила к заданию ${task.task_no} (${other.length})</summary><div class="cheat-chips">${other.map(chip).join("")}</div></details>` : ""}`;
      const show = (id) => {
        const rule = rules.get(id);
        box.querySelector(".cheat-rule").innerHTML = ruleHtml(rule, hitSections(rule, found.find((f) => f.id === id)?.sections));
        box.querySelectorAll("[data-rule]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.rule === id)));
      };
      box.addEventListener("click", (e) => {
        const b = e.target.closest("[data-rule]");
        if (!b) return;
        show(b.dataset.rule);
        box.scrollTop = 0;
      });
      show((found[0] || other[0]).id);
    },
    async theory(box) {
      const md = await theoryBody(task.source, task.task_no);
      box.innerHTML = md ? theoryArticleHtml(md) : `<p class="muted">Теории к этому номеру пока нет.</p>`;
    },
    async search(box) {
      const rules = await loadRules();
      const list = [...rules.values()];
      box.innerHTML = `
        <input type="search" class="search" placeholder="Например: не с причастиями" aria-label="Поиск по правилам" autocomplete="off" />
        <div class="cheat-found"></div>`;
      const input = box.querySelector("input");
      const out = box.querySelector(".cheat-found");
      let hits = [];
      const listHits = () => {
        const q = input.value.trim();
        hits = q ? searchRules(list, q) : [];
        out.innerHTML = !q
          ? `<p class="muted">Поиск по всем ${list.length} правилам: орфография, пунктуация, стилистика.</p>`
          : hits.length
            ? hits.map((h, i) => `<button type="button" class="cheat-hit" data-hit="${i}"><b>${escapeHtml(h.rule.title)}</b>${h.section >= 0 ? `<span>${escapeHtml(plainTitle(h.rule.theory[h.section].heading))}</span>` : ""}</button>`).join("")
            : `<p class="muted">Ничего не нашлось. Попробуйте одно слово.</p>`;
      };
      input.addEventListener("input", listHits);
      out.addEventListener("click", (e) => {
        if (e.target.closest("[data-back]")) return listHits();
        const b = e.target.closest("[data-hit]");
        if (!b) return;
        const h = hits[Number(b.dataset.hit)];
        out.innerHTML = `<p><button type="button" class="linklike" data-back>← К результатам</button></p>${ruleHtml(h.rule, h.section >= 0 ? [h.section] : [])}`;
        box.scrollTop = 0;
      });
      listHits();
      input.focus({ preventScroll: true });
    },
    async note(box) {
      box.innerHTML = `
        <textarea class="cheat-note" rows="5" aria-label="Заметка к заданию" placeholder="Что сказать ученикам, на чём они ошибаются, свой пример…"></textarea>
        <p class="muted cheat-state" aria-live="polite">Сохраняется сама. Ученики заметку не видят.</p>`;
      const area = box.querySelector("textarea");
      const state = box.querySelector(".cheat-state");
      area.value = note;
      let timer = 0;
      let queue = Promise.resolve();
      const save = () => {
        clearTimeout(timer);
        queue = queue.then(async () => {
          const value = area.value;
          if (value === note) return;
          state.textContent = "Сохраняем…";
          try {
            await saveNote(taskId, value);
            note = value;
            noteDot();
            state.textContent = "Сохранено.";
          } catch {
            state.textContent = "Не сохранилось: проверьте интернет и измените текст ещё раз.";
          }
        });
      };
      area.addEventListener("input", () => {
        clearTimeout(timer);
        timer = setTimeout(save, 700);
      });
      area.addEventListener("blur", save);
    },
  };

  panel.querySelector(".cheat-tabs").addEventListener("click", (e) => {
    const b = e.target.closest("[data-tab]");
    if (b) open(b.dataset.tab);
  });
  noteDot();
  open(tabs[0][0] === "search" ? "note" : tabs[0][0]);
}

async function saveNote(taskId, value) {
  const teacher_notes = value.trim() ? value : null;
  const { data, error } = await supa.from("task_keys").update({ teacher_notes }).eq("task_id", taskId).select("task_id");
  if (error) throw error;
  if (data.length) return;
  const { error: insertError } = await supa.from("task_keys").insert({ task_id: taskId, teacher_notes });
  if (insertError) throw insertError;
}
