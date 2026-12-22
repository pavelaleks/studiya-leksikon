// Тренажёр «Почему здесь знак?»: пунктуация к заданиям 4 и 5 ОГЭ и 16–21 ЕГЭ.
// #/trainer/znaki — ступени, /1…/8 — ступень, /mix — смешанный раунд, /errors — работа над ошибками.
// Главное правило: знак засчитан, только если верно названа причина.
// Банк и разметка — znaki-data.js, ход раунда и память — trainer-core.js, вид — css/scene.css (классы zn-).
import { escapeHtml } from "./ui.js";
import { LEVELS, R } from "./znaki-data.js?v=land208";
import { createTrainer, rand } from "./trainer-core.js?v=land208";

const ROUND = { 1: 10, 2: 8, 3: 8, 4: 8, 5: 9, 6: 10, 7: 5, 8: 5 };
const SKILLS = {
  edge: "Границы частей",
  and: "Запятая перед «и»",
  turn: "Обороты и придаточные",
  dash: "Двоеточие и тире",
  quote: "Кавычки и прямая речь",
  trap: "Ловушки",
  match: "Правило и пример",
  exam: "Целый текст",
};
const skillOf = (it) => Object.keys(SKILLS)[it.level - 1];
const SIGN = { ",": "Запятая", ":": "Двоеточие", "—": "Тире", "«": "Кавычки", "»": "Кавычки", 0: "Нет знака" };
const ASK = { ",": "запятые", ":": "двоеточие", "—": "тире", "«": "кавычки" };
const LAMP = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.2h5c0-.9.4-1.6 1.1-2.2A6 6 0 0 0 12 3Z"/></svg>`;
const praise = () => rand(["Точно!", "Верно!", "Отлично!", "Чисто!"])[0];

/** Текст с местами знаков. gaps: { n — номер, sign, why: [причины], edge, auto — парная кавычка без вопроса }. */
export function parseSigns(src, kind) {
  const gaps = [];
  let role = "";
  let n = 0;
  const html = src
    .split(/\s+/)
    .map((word) => {
      const parts = word.split(/(\{[^}]*\}|[[\]<>])/).filter(Boolean);
      const inner = parts
        .map((p) => {
          if (p === "[") return (role = "s"), "";
          if (p === "<") return (role = "p"), "";
          if (p === "]" || p === ">") return (role = ""), "";
          if (p[0] !== "{") return `<span class="zn-w ${role ? `is-${role}` : ""}">${escapeHtml(p)}</span>`;
          const g = kind === "edge" ? { edge: p[1] === "|", sign: p.slice(2, -1) || "0", why: [] } : { sign: p[1], why: p.slice(2, -1).split("/").filter(Boolean) };
          g.auto = g.sign === "»" && !g.why.length;
          g.id = gaps.length;
          if (!g.auto) g.n = ++n;
          gaps.push(g);
          return g.auto ? `<span class="zn-gap is-auto" data-g="${g.id}"></span>` : `<button type="button" class="zn-gap" data-g="${g.id}" aria-label="Место ${g.n}">${g.n}</button>`;
        })
        .join("");
      return `<span class="zn-tok">${inner}</span>`;
    })
    .join(" ");
  return { html, gaps };
}

/* ---------- Каркас шага ---------- */

function scene(run, it, { long = false } = {}) {
  const { html, gaps } = parseSigns(it.s, it.kind);
  run.stage.innerHTML = `${run.tag()}<p class="rx-ask" aria-live="polite"></p>
    <div class="rx-film zn-film ${long ? "is-long" : ""}"><div class="rx-line">${html}</div></div>
    <div class="rx-say" aria-live="polite"></div><div class="rx-dock"></div>`;
  const $ = (s) => run.stage.querySelector(s);
  const film = $(".zn-film");
  const note = $(".rx-say");
  const el = (g) => film.querySelector(`[data-g="${g.id}"]`);
  return {
    gaps,
    film,
    el,
    dock: $(".rx-dock"),
    ask: (t) => ($(".rx-ask").innerHTML = `<span>${t}</span>`),
    note(t, kind = "") {
      note.className = `rx-say ${kind}`;
      note.innerHTML = t ? `<p>${t}</p>` : "";
    },
    /** Поставить верный знак на место. */
    fill(g, cls = "is-ok") {
      const b = el(g);
      b.disabled = true;
      b.className = `zn-gap is-set ${g.sign === "0" ? "is-none" : ""} ${g.sign === "—" ? "is-dash" : ""} ${cls}`;
      b.textContent = g.sign === "0" ? "" : g.sign;
      b.setAttribute("aria-label", g.sign === "0" ? "знака нет" : SIGN[g.sign].toLowerCase());
      const pair = gaps[g.id + 1];
      if (g.sign === "«" && pair?.auto) Object.assign(el(pair), { className: "zn-gap is-set is-ok", textContent: "»" });
    },
    bases: () => film.classList.add("is-bases"),
    hasBases: /[[<]/.test(it.s),
  };
}
const whyHtml = (list, extra = "") => `<ul class="zn-why">${list.map((x) => `<li>${x}</li>`).join("")}</ul>${extra ? `<p>${extra}</p>` : ""}`;
const optsHtml = (list) => list.map(([v, name], i) => `<button type="button" class="zn-opt" data-v="${escapeHtml(v)}"><kbd>${i + 1}</kbd><span>${name}</span></button>`).join("");
const lampHtml = `<button type="button" class="rx-lamp" aria-label="Подсказка">${LAMP}</button>`;

/* --- знак и причина: место за местом --- */
function showPut(run, it) {
  const sc = scene(run, it);
  const asked = sc.gaps.filter((g) => !g.auto);
  const signs = LEVELS[it.level - 1].signs;
  let slips = 0;
  let k = 0;
  if (asked.length === 1) sc.el(asked[0]).textContent = "?";

  const choose = (list, right, cls, onRight, hint) => {
    sc.dock.innerHTML = `<div class="zn-pick ${cls}">${cls === "is-signs" ? lampHtml : ""}${optsHtml(list)}</div>`;
    const pick = (b) => {
      if (!b || b.disabled) return;
      if (right.includes(b.dataset.v)) return onRight(b.dataset.v);
      slips += 1;
      b.disabled = true;
      b.classList.add("is-no");
      sc.note(hint, "is-no");
    };
    const list2 = [...sc.dock.querySelectorAll(".zn-opt")];
    list2.forEach((b) => (b.onclick = () => pick(b)));
    run.keys((e) => pick(list2[Number(e.key) - 1]));
  };

  const place = () => {
    const g = asked[k];
    const main = R[g.why[0]];
    const where = asked.length > 1 ? `Место ${g.n}. ` : "";
    asked.forEach((x) => sc.el(x).classList.toggle("is-now", x === g));
    sc.ask(`${where}<b>Какой здесь знак?</b>`);
    choose(signs.map((s) => [s, `<b class="zn-s">${s === "0" ? "∅" : s === "«" ? "« »" : s}</b><small>${SIGN[s]}</small>`]), [g.sign], "is-signs", () => {
      sc.fill(g, "is-now");
      sc.ask(`${where}${SIGN[g.sign]}. <b>Почему?</b>`);
      sc.note("");
      const list = rand([[g.why[0], main.name], ...main.no.filter((r) => !g.why.includes(r)).map((r) => [r, R[r].name])]);
      choose(list, g.why, "is-reasons", () => {
        sc.fill(g);
        k += 1;
        if (k < asked.length) {
          sc.note(`${SIGN[g.sign]}: ${main.why}.`, "is-yes");
          return place();
        }
        done();
      }, `Не эта причина. ${main.ask}`);
    }, main.ask);
    sc.dock.querySelector(".rx-lamp").onclick = () => {
      if (sc.hasBases) sc.bases();
      sc.note(`${sc.hasBases ? "Основы подчёркнуты. " : ""}${main.ask}`, "is-hint");
    };
  };

  const done = () => {
    run.keys(null);
    sc.note("");
    sc.dock.innerHTML = "";
    if (sc.hasBases) sc.bases();
    run.finishItem(!slips);
    // Два края одного оборота объясняются один раз.
    const seen = new Map();
    asked.forEach((g) => {
      const key = g.sign + g.why[0];
      seen.set(key, [...(seen.get(key) || []), g]);
    });
    const list = [...seen.values()].map((gs) => `<b>${asked.length > 1 ? `${gs.map((g) => g.n).join(", ")} — ${SIGN[gs[0].sign].toLowerCase()}` : SIGN[gs[0].sign]}:</b> ${R[gs[0].why[0]].why}.`);
    run.outcome(whyHtml(list, it.w), { ok: !slips, title: slips ? "Запомни причину" : praise() });
  };
  place();
}

/* --- отметить места и проверить: границы частей и целый текст --- */
function marks(run, it, { sc, right, none, check, done }) {
  const on = new Set();
  let tries = 0;
  sc.dock.innerHTML = `<div class="rx-acts">${it.kind === "edge" ? lampHtml : ""}<button type="button" class="rx-main"></button></div>`;
  const main = sc.dock.querySelector(".rx-main");
  const label = () => (main.textContent = on.size ? `Проверить: ${[...on].map((g) => g.n).sort((a, b) => a - b).join(", ")}` : none);
  sc.gaps.forEach((g) => {
    const b = sc.el(g);
    b.setAttribute("aria-pressed", "false");
    b.onclick = () => {
      on.has(g) ? on.delete(g) : on.add(g);
      b.classList.toggle("is-on", on.has(g));
      b.setAttribute("aria-pressed", String(on.has(g)));
      label();
    };
  });
  label();
  main.disabled = it.kind === "exam";
  if (it.kind === "exam") sc.gaps.forEach((g) => sc.el(g).addEventListener("click", () => (main.disabled = !on.size)));
  main.onclick = () => {
    const extra = [...on].filter((g) => !right.includes(g));
    const lack = right.filter((g) => !on.has(g));
    if (extra.length + lack.length && ++tries < 2) return sc.note(check(extra, lack), "is-no");
    run.keys(null);
    sc.note("");
    sc.dock.innerHTML = "";
    done(!tries, new Set([...extra, ...lack]));
  };
  const lamp = sc.dock.querySelector(".rx-lamp");
  if (lamp)
    lamp.onclick = () => {
      sc.bases();
      sc.note("Основы подчёркнуты. Граница проходит между двумя основами.", "is-hint");
    };
  run.keys((e) => {
    if (e.key === "Enter" && !e.target.closest?.("button, a")) return main.click();
    const g = sc.gaps.find((x) => String(x.n) === e.key);
    if (g) sc.el(g).click();
  });
}

function showEdge(run, it) {
  const sc = scene(run, it);
  const right = sc.gaps.filter((g) => g.edge);
  sc.ask("Отметь, где кончается одна часть и начинается другая. <b>Или границ нет?</b>");
  marks(run, it, {
    sc,
    right,
    none: "Границ нет",
    check: (extra, lack) => (extra.length ? `Место ${extra[0].n} — не граница: рядом с ним нет двух разных основ.` : `${lack.length < right.length ? "Это не все границы." : "Граница здесь есть."} Найди каждое сказуемое и проверь, своё ли у него подлежащее.`),
    done(clean, bad) {
      sc.bases();
      sc.gaps.forEach((g) => sc.fill(g, `${g.edge ? "is-edge" : "is-off"} ${bad.has(g) ? "is-miss" : ""}`));
      run.finishItem(clean);
      const text = right.length ? `Частей ${right.length + 1}, у каждой своя основа.` : "";
      run.outcome(`<p>${[text, it.w].filter(Boolean).join(" ")}</p>`, { ok: clean, title: clean ? praise() : right.length ? `Граница: место ${right.map((g) => g.n).join(" и ")}` : "Границ нет" });
    },
  });
}

function showExam(run, it) {
  const sc = scene(run, it, { long: true });
  const same = (g) => g.sign === it.k || (it.k === "«" && g.sign === "»");
  const right = sc.gaps.filter(same);
  sc.ask(`Отметь все места, где нужны <b>${ASK[it.k]}</b>`.replace("нужны <b>двоеточие", "нужно <b>двоеточие").replace("нужны <b>тире", "нужно <b>тире"));
  marks(run, it, {
    sc,
    right,
    none: "Отметь места в тексте",
    check: (extra, lack) => `${[extra.length && `Лишних мест: ${extra.length}`, lack.length && `не хватает: ${lack.length}`].filter(Boolean).join(", ").replace(/^н/, "Н")}. Назови причину для каждой цифры и проверь ещё раз.`,
    done(clean, bad) {
      sc.gaps.forEach((g) => sc.fill(g, `${same(g) ? "is-ok" : "is-off"} ${bad.has(g) ? "is-miss" : ""}`));
      run.finishItem(clean);
      sc.film.insertAdjacentHTML("afterend", `<ol class="zn-list">${sc.gaps.map((g) => `<li class="${same(g) ? "is-key" : ""} ${bad.has(g) ? "is-miss" : ""}"><b>${SIGN[g.sign]}:</b> ${R[g.why[0]].why}</li>`).join("")}</ol>`);
      run.stage.classList.add("has-list");
      run.outcome(`<p>Разбор каждой цифры — под текстом.</p>`, { ok: clean, title: `${clean ? `${praise()} ` : ""}Ответ: ${right.map((g) => g.n).join("")}` });
    },
  });
}

/* --- правило → предложение --- */
function showMatch(run, it) {
  const all = rand([...it.a.map(([r, s]) => ({ r, s })), ...it.x.map((s) => ({ s }))]);
  const order = rand(it.a.map(([r]) => r));
  let slips = 0;
  let k = 0;
  run.stage.innerHTML = `${run.tag()}<p class="rx-ask zn-rule" aria-live="polite"></p><div class="zn-set">${optsHtml(all.map((x, i) => [String(i), escapeHtml(x.s)]))}</div><div class="rx-say" aria-live="polite"></div>`;
  const list = [...run.stage.querySelectorAll(".zn-opt")];
  const say = run.stage.querySelector(".rx-say");
  const step = () => (run.stage.querySelector(".zn-rule").innerHTML = `<span><b>${"АБВ"[k]})</b> ${R[order[k]].rule}</span>`);
  const pick = (b) => {
    if (!b || b.disabled) return;
    if (all[b.dataset.v].r !== order[k]) {
      slips += 1;
      b.classList.remove("is-no");
      void b.offsetWidth;
      b.classList.add("is-no");
      say.className = "rx-say is-no";
      say.innerHTML = "<p>Здесь работает другое правило. Найди в формулировке главное слово и поищи его в предложениях.</p>";
      return;
    }
    list.forEach((x) => x.classList.remove("is-no"));
    b.disabled = true;
    b.classList.add("is-yes");
    b.querySelector("kbd").textContent = "АБВ"[k];
    say.innerHTML = "";
    k += 1;
    if (k < 3) return step();
    run.keys(null);
    list.forEach((x) => (x.disabled = true));
    run.finishItem(!slips);
    run.outcome(`<p>${slips ? "Сначала найди в правиле, что именно выделяют, и только потом смотри на знаки." : "Все три пары найдены с первого раза."}</p>`, { ok: !slips, title: slips ? "Пары собраны" : praise() });
  };
  list.forEach((b) => (b.onclick = () => pick(b)));
  run.keys((e) => pick(list[Number(e.key) - 1]));
  step();
}

/* ---------- Состав раунда ---------- */

/** Предложения, где знака нет, обязательно попадают в раунд: иначе ответ «знак нужен» угадывается. */
function choose(l, list) {
  const n = ROUND[l.n];
  const calm = l.kind === "edge" ? (x) => !x.s.includes("{|") : l.kind === "put" && l.signs.includes("0") ? (x) => x.s.includes("{0") : null;
  if (!calm) return list.slice(0, n);
  const none = list.filter(calm).slice(0, Math.round(n * 0.45));
  return [...none, ...list.filter((x) => !none.includes(x) && !calm(x))].slice(0, n);
}

const hero = () => {
  const { html } = parseSigns("<Светает>{:poy} [птицы] <проснулись>{,ssp} и [лес] <зазвенел>.", "put");
  const signs = [":", ","];
  return `<div class="rx-film zn-film is-bases zn-hero" aria-hidden="true"><div class="rx-line">${html.replace(/<button[^>]*>(\d)<\/button>/g, (_, i) => `<span class="zn-gap is-set is-ok">${signs[i - 1]}</span>`)}</div></div>`;
};

export const mountZnaki = createTrainer({
  slug: "znaki",
  title: "Почему здесь знак?",
  eyebrow: "Тренажёр · задания 4 и 5 ОГЭ, 16–21 ЕГЭ",
  lede: "Поставь знак и назови причину. Угадать не получится: знак без причины не засчитывается.",
  heroHtml: hero,
  best: "Ни одного знака наугад!",
  levels: LEVELS,
  skills: SKILLS,
  skillOf,
  choose,
  scene: true,
  steps: { edge: showEdge, put: showPut, match: showMatch, exam: showExam },
  exam: {
    href: "#/oge/5",
    title: "Задание 5 как на экзамене",
    sub: "Тексты с пропущенными знаками из банка ОГЭ",
    done: "К заданию 5 как на экзамене",
  },
});
