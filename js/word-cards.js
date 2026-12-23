// «По словам»: разбор ряда из карточек словаря. Одна карточка слова работает во всех заданиях, где оно есть.
// Таблицы word_cards и rule_cards открыты только преподавателю (RLS).
import { supa } from "./supa.js";
import { escapeHtml } from "./ui.js";
import { theoryArticleHtml } from "./theory.js?v=land211";

const GAP = /\.{2,}|…|_+/;
const TOKEN = /[а-яё-]*(?:\.{2,}|…|_+)[а-яё-]*/i;
const LETTER = "[а-яё]";
// в исходных текстах попадаются латинские буквы, неотличимые от русских
const LOOKALIKE = { a: "а", c: "с", e: "е", o: "о", p: "р", x: "х", y: "у" };
const rulesCache = new Map();

const textOf = (html) => {
  const doc = new DOMParser().parseFromString(String(html || "").replace(/<\/p>|<\/div>|<br\s*\/?>/gi, "$&\n"), "text/html");
  return doc.body.textContent.replace(/\u00a0/g, " ").replace(/\u00ad/g, "").normalize("NFD").replace(/\u0301/g, "").normalize("NFC").replace(/[aceopxy](?=[а-яё.])|(?<=[а-яё.])[aceopxy]/gi, (c) => LOOKALIKE[c.toLowerCase()]);
};

function linesOf(text) {
  const out = new Map();
  for (const l of text.split("\n")) {
    const m = l.match(/^\s*(\d)\s*[).]\s*(.+)/);
    if (m && !out.has(m[1])) out.set(m[1], m[2].trim());
  }
  return out;
}

/** Запятые внутри скобок ряд не делят. */
function splitRow(s) {
  const out = [];
  let depth = 0;
  let cur = "";
  for (const ch of s) {
    if (ch === "(") depth += 1;
    if (ch === ")") depth -= 1;
    if ((ch === "," || ch === ";") && depth <= 0) {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out.map((x) => x.trim()).filter(Boolean);
}

/** Ряды задания: [{ no, items: [{ raw, gap, letter }] }]; буква берётся из разбора этого же задания. */
export function parseRows(questionHtml, solutionHtml) {
  const sol = textOf(solutionHtml);
  const solLines = linesOf(sol);
  return [...linesOf(textOf(questionHtml))]
    .map(([no, line]) => {
      const seen = new Map();
      return {
      no,
      items: splitRow(line.replace(/(\.\.) (?=[а-яё])/gi, "$1"))
        .map((raw) => {
          const token = raw.match(TOKEN)?.[0];
          if (!token) return null;
          const [a, b] = token.split(GAP);
          const re = new RegExp(`(?<!${LETTER})${a}(${LETTER})${b}(?!${LETTER})`, "gi");
          // «вытИсненный» и «вытЕсненный» бывают в одном ряду: берём совпадения по порядку
          const nth = seen.get(token) || 0;
          seen.set(token, nth + 1);
          const inLine = [...(solLines.get(no) || "").matchAll(re)];
          const letter = (inLine[nth] || inLine[0] || [...sol.matchAll(re)][0])?.[1]?.toLowerCase() || null;
          return { raw, token, gap: `${a}..${b}`.toLowerCase(), letter };
        })
        .filter(Boolean),
      };
    })
    .filter((r) => r.items.length);
}

async function rulesOf(source, no) {
  const key = `${source}:${no}`;
  if (!rulesCache.has(key)) {
    const { data, error } = await supa.from("rule_cards").select("id, title, body, note").eq("source", source).eq("task_no", no).order("position");
    if (error) throw error;
    rulesCache.set(key, new Map(data.map((r) => [r.id, r])));
  }
  return rulesCache.get(key);
}

/** Карточки слов этого задания; null — если для номера словаря нет. */
export async function loadWordCards(source, no, html) {
  const rules = await rulesOf(source, no);
  if (!rules.size) return null;
  const rows = parseRows(html.question, html.solution);
  const gaps = [...new Set(rows.flatMap((r) => r.items.map((i) => i.gap)))];
  if (!gaps.length) return null;
  const { data, error } = await supa.from("word_cards").select("id, gap, word, letter, rule_id, why, twin, note").eq("source", source).eq("task_no", no).in("gap", gaps);
  if (error) throw error;
  if (!data.length) return null;
  for (const row of rows)
    for (const item of row.items) {
      const same = data.filter((c) => c.gap === item.gap);
      item.card = item.letter ? same.find((c) => c.letter === item.letter) || null : same.length === 1 ? same[0] : null;
      item.letter ||= item.card?.letter || null;
    }
  return { rules, rows };
}

const filled = (item) => {
  if (!item.letter) return escapeHtml(item.raw);
  const [a, b] = item.token.split(GAP);
  const i = item.raw.indexOf(item.token);
  const rest = [item.raw.slice(0, i), item.raw.slice(i + item.token.length)].map((s) => (s ? `<small class="muted">${escapeHtml(s)}</small>` : ""));
  return `${rest[0]}${escapeHtml(a)}<b class="wc-l">${escapeHtml(item.letter)}</b>${escapeHtml(b)}${rest[1]}`;
};

/** Заметка, которая сохраняется сама: к слову или к правилу. */
function noteField(table, row, label, onChange) {
  const box = document.createElement("div");
  box.innerHTML = `<label class="wc-note"><span>${escapeHtml(label)}</span><textarea class="cheat-note" rows="2"></textarea></label><p class="muted cheat-state" aria-live="polite"></p>`;
  const area = box.querySelector("textarea");
  const state = box.querySelector(".cheat-state");
  area.value = row.note || "";
  let timer = 0;
  let queue = Promise.resolve();
  const save = () => {
    clearTimeout(timer);
    queue = queue.then(async () => {
      const note = area.value.trim() ? area.value : null;
      if (note === (row.note || null)) return;
      state.textContent = "Сохраняем…";
      const { data, error } = await supa.from(table).update({ note, updated_at: new Date().toISOString() }).eq("id", row.id).select("id");
      if (error || !data?.length) {
        state.textContent = "Не сохранилось: проверьте интернет и измените текст ещё раз.";
        return;
      }
      row.note = note;
      state.textContent = "Сохранено.";
      onChange?.();
    });
  };
  area.addEventListener("input", () => {
    clearTimeout(timer);
    timer = setTimeout(save, 700);
  });
  area.addEventListener("blur", save);
  return box;
}

export function renderWordCards(box, { rules, rows }) {
  const items = rows.flatMap((r) => r.items);
  box.innerHTML = `
    <div class="wc-rows">${rows
      .map((r) => {
        const letters = new Set(r.items.map((i) => i.letter));
        const known = !letters.has(null);
        const fits = known && letters.size === 1;
        return `<section class="wc-row${fits ? " is-fit" : ""}">
          <h4>${r.no}) ${known ? (fits ? `подходит: везде ${escapeHtml([...letters][0].toUpperCase())}` : "не подходит: буквы разные") : ""}</h4>
          <ul>${r.items
            .map((i) => {
              const n = items.indexOf(i);
              return i.card
                ? `<li><button type="button" class="wc-word" data-word="${n}" aria-expanded="false"><span class="wc-w">${filled(i)}</span><span class="wc-why">${escapeHtml(i.card.why)}</span></button><div class="wc-more" hidden></div></li>`
                : `<li class="wc-none"><span class="wc-w">${filled(i)}</span><span class="wc-why muted">карточки пока нет</span></li>`;
            })
            .join("")}</ul>
        </section>`;
      })
      .join("")}</div>
    <div class="wc-rule" hidden></div>`;

  const ruleBox = box.querySelector(".wc-rule");
  const dots = () => {
    box.querySelectorAll("[data-rnote]").forEach((p) => {
      const note = rules.get(p.dataset.rnote)?.note;
      p.hidden = !note;
      p.innerHTML = note ? `<b>Ваша заметка к правилу:</b> ${escapeHtml(note)}` : "";
    });
    box.querySelectorAll("[data-word]").forEach((b) => {
      const c = items[b.dataset.word].card;
      b.classList.toggle("has-note", Boolean(c.note || rules.get(c.rule_id)?.note));
    });
  };

  const showRule = (id) => {
    const rule = rules.get(id);
    box.querySelector(".wc-rows").hidden = true;
    ruleBox.hidden = false;
    ruleBox.innerHTML = `<p><button type="button" class="linklike" data-back>← К словам</button></p><h3 class="cheat-title">${escapeHtml(rule.title)}</h3>${rule.note ? `<div data-note></div>` : ""}${theoryArticleHtml(rule.body)}${rule.note ? "" : `<div data-note></div>`}<div class="wc-same"></div>`;
    ruleBox.querySelector("[data-note]").append(noteField("rule_cards", rule, "Ваша заметка к правилу (видна во всех заданиях на него)", dots));
    box.scrollTop = 0;
    const same = ruleBox.querySelector(".wc-same");
    supa
      .from("word_cards")
      .select("gap, letter")
      .eq("rule_id", id)
      .order("word")
      .then(({ data }) => {
        if (!data?.length || !same.isConnected) return;
        const w = data.map((c) => c.gap.split("..")).map(([a, b], i) => `${escapeHtml(a)}<b class="wc-l">${escapeHtml(data[i].letter)}</b>${escapeHtml(b)}`);
        same.innerHTML = `<details class="cheat-rest"><summary>Все слова банка на это правило (${w.length})</summary><p>${w.join(", ")}</p></details>`;
      });
  };

  box.addEventListener("click", (e) => {
    if (e.target.closest("[data-back]")) {
      ruleBox.hidden = true;
      box.querySelector(".wc-rows").hidden = false;
      return;
    }
    const r = e.target.closest("[data-rule]");
    if (r) return showRule(r.dataset.rule);
    const b = e.target.closest("[data-word]");
    if (!b) return;
    const more = b.nextElementSibling;
    const on = more.hidden;
    more.hidden = !on;
    b.setAttribute("aria-expanded", String(on));
    if (!on || more.childElementCount) return;
    const card = items[b.dataset.word].card;
    const rule = rules.get(card.rule_id);
    more.innerHTML = `
      ${card.twin ? `<p><b>Не путать:</b> ${escapeHtml(card.twin)}</p>` : ""}
      <p>Правило: <button type="button" class="linklike" data-rule="${escapeHtml(card.rule_id)}">${escapeHtml(rule.title)}</button></p>
      <p class="wc-rnote" data-rnote="${escapeHtml(card.rule_id)}" hidden></p>`;
    more.append(noteField("word_cards", card, "Ваша заметка к слову (видна во всех заданиях с ним)", dots));
    dots();
  });
  dots();
}
