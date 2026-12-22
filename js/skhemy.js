// Тренажёр «Чертёж предложения»: схемы простых и сложных предложений, 9 класс.
// #/trainer/skhemy — ступени, /1…/8 — ступень, /mix — смешанный раунд, /errors — работа над ошибками.
// Главный приём: ученик находит границы частей, «надевает» на них скобки и видит, как схема складывается сама.
// Общий ход раунда, память и страница ступеней — в trainer-core.js; схемы строятся из разметки банка.
import { escapeHtml } from "./ui.js";
import { AND, BSP, LEVELS } from "./skhemy-data.js?v=land207";
import { createTrainer, rand } from "./trainer-core.js?v=land207";

const SKILLS = {
  cut: "Границы частей",
  and: "Запятая перед «и»",
  bsp: "Бессоюзное предложение",
  spp: "Главная и придаточная",
  obor: "Обороты в схеме",
  all: "Обороты в сложном предложении",
  scheme: "Схема из трёх частей",
  back: "Предложение по схеме",
};
const SKILL_OF = { 1: "cut", 2: "and", 3: "spp", 4: "bsp", 5: "obor", 6: "all", 7: "scheme", 8: "back" };
const praise = () => rand(["Точно!", "Верно!", "Есть!", "Отлично!"])[0];
const verdict = (ok) => `<b>${ok ? praise() : "Не совсем."}</b> `;

/* ---------- Разбор разметки ---------- */

const OPEN = { "[": "main", "(": "sub", "<": "part", "{": "dee" };
const TYPES = {
  main: { name: "Главная или равная", cls: "t-main" },
  sub: { name: "Придаточная", cls: "t-sub" },
  part: { name: "Причастный оборот", cls: "t-part" },
  dee: { name: "Деепричастный оборот", cls: "t-dee" },
};
const isTurn = (type) => type === "part" || type === "dee";

/** Разметка → { ops, nodes }. ops: open | close | w (слово) | p (знак) | hid (скрытый знак). */
function read(src) {
  const ops = [];
  const nodes = [];
  const stack = [];
  const top = () => (stack.length ? stack.at(-1) : -1);
  for (const raw of src.trim().split(/\s+/)) {
    let t = raw;
    if (/^_[,:—]?$/.test(t)) {
      ops.push({ k: "hid", v: t.slice(1) });
      continue;
    }
    while (OPEN[t[0]]) {
      nodes.push({ type: OPEN[t[0]], up: top(), kids: 0 });
      if (top() >= 0) nodes[top()].kids += 1;
      stack.push(nodes.length - 1);
      ops.push({ k: "open", id: top() });
      t = t.slice(1);
    }
    const flags = t.match(/^[*+=]*/)[0];
    t = t.slice(flags.length);
    const word = t.match(/^[^\])}>,.:;!?—]*/)[0];
    if (word) ops.push({ k: "w", w: word.replace(/_/g, " "), id: top(), conj: flags.includes("*"), role: flags.includes("+") ? "s" : flags.includes("=") ? "p" : "" });
    for (const c of t.slice(word.length)) {
      if ("])}>".includes(c)) ops.push({ k: "close", id: stack.pop() });
      else ops.push({ k: "p", v: c });
    }
  }
  return { ops, nodes };
}
const cache = new Map();
const tree = (src) => cache.get(src) || (cache.set(src, read(src)), cache.get(src));
const plain = (src) => tree(src).ops.reduce((s, o) => (o.k === "w" ? `${s}${s ? " " : ""}${o.w}` : o.k === "p" ? `${s}${o.v === "—" ? " —" : o.v}` : s), "");

/* ---------- Рисунок схемы ---------- */

const WAVE = `<svg viewBox="0 0 44 10" aria-hidden="true"><path d="M1 5q5.25-9 10.5 0t10.5 0 10.5 0 10.5 0"/></svg>`;
const DASHDOT = `<svg viewBox="0 0 44 10" aria-hidden="true"><path d="M1 5h42" stroke-dasharray="9 4 1.5 4"/></svg>`;
const glyph = (type, inner = "") => {
  const cls = `sk-n ${TYPES[type]?.cls || "t-none"}`;
  if (type === "main") return `<span class="${cls}"><b>[</b>${inner || "<i></i>"}<b>]</b></span>`;
  if (type === "sub") return `<span class="${cls}"><b>(</b>${inner || "<i></i>"}<b>)</b></span>`;
  if (isTurn(type)) return `<span class="${cls}"><b>|</b>${type === "part" ? WAVE : DASHDOT}<b>|</b></span>`;
  return `<span class="${cls}">${inner || "?"}</span>`;
};

/** Части схемы: список кусков уровня. conj — писать ли союзы придаточных; types — что выбрал ученик. */
function schemeParts(src, { conj = false, types = null } = {}) {
  const { ops, nodes } = tree(src);
  const kind = (id) => (types ? types[id] : nodes[id].type);
  const root = { out: [] };
  const stack = [root];
  ops.forEach((o, i) => {
    const cur = stack.at(-1);
    const next = ops[i + 1];
    if (o.k === "open") stack.push({ id: o.id, out: [], run: false });
    else if (o.k === "close") {
      stack.pop();
      const bare = !nodes[o.id].kids && !cur.out.some((x) => x.t === "conj");
      const up = stack.at(-1);
      up.out.push({ t: "node", type: kind(o.id), real: nodes[o.id].type, kids: bare ? [] : cur.out });
      up.run = false;
    } else if (o.k === "w") {
      const between = o.conj && next?.k === "open" && (o.id < 0 || ops[i - 1]?.k !== "open"); // союз между частями
      if (between) cur.out.push({ t: "link", v: o.w.toLowerCase() });
      else if (o.conj && nodes[o.id]?.type === "sub" && ops[i - 1]?.k === "open") {
        if (conj) cur.out.push({ t: "conj", v: o.w.toLowerCase() });
        else if (nodes[o.id].kids) {
          cur.out.push({ t: "run" });
          cur.run = true;
        }
      } else if (o.w === "○") cur.out.push({ t: "conj", v: "○" });
      else if (o.conj && o.id >= 0 && nodes[o.id].type === "main") cur.out.push({ t: "conj", v: o.w });
      else if (!cur.run) {
        cur.out.push({ t: "run" });
        cur.run = true;
      }
    } else if (o.k === "p") {
      const edge = ops[i - 1]?.k === "close" || next?.k === "open" || ops[i + 1]?.k === undefined;
      const afterConj = ops[i - 1]?.conj && next?.k === "open";
      if (edge || afterConj) {
        cur.out.push({ t: "sign", v: ".!?".includes(o.v) ? "." : o.v });
        cur.run = false;
      }
    }
  });
  return root.out;
}
const draw = (parts) =>
  parts
    .map((x, i) => {
      const gap = i && x.t !== "sign" ? " " : x.t === "sign" && x.v === "—" ? " " : "";
      if (x.t === "node") return gap + glyph(x.type, x.kids.length && !isTurn(x.type) ? draw(x.kids) : "");
      if (x.t === "run") return `${gap}…`;
      if (x.t === "sign") return `${gap}<span class="sk-sign">${x.v}</span>`;
      return `${gap}<span class="sk-w">${escapeHtml(x.v)}</span>`;
    })
    .join("");
const schemeHtml = (src, o) => `<span class="sk-scheme">${draw(schemeParts(src, o))}</span>`;
/** Схема строкой: по ней сравниваем предложения и подбираем похожие варианты. */
const codeOf = (parts) => parts.map((x) => (x.t === "node" ? { main: "[", sub: "(", part: "<", dee: "{" }[x.type] + codeOf(x.kids) + { main: "]", sub: ")", part: ">", dee: "}" }[x.type] : x.t === "run" ? "…" : x.v)).join("");
const code = (src) => codeOf(schemeParts(src));
function distance(a, b) {
  let row = [...b].map((_, i) => i + 1);
  row.unshift(0);
  [...a].forEach((ca, i) => {
    const cur = [i + 1];
    [...b].forEach((cb, j) => cur.push(Math.min(cur[j] + 1, row[j + 1] + 1, row[j] + (ca === cb ? 0 : 1))));
    row = cur;
  });
  return row.at(-1);
}
/** n предложений из банка с другой, но похожей схемой; все схемы разные. */
function similar(it, n) {
  const own = code(it.s);
  const seen = new Set([own]);
  return rand(LEVELS.slice(5).flatMap((l) => l.items))
    .map((x) => [distance(own, code(x.s)), x])
    .sort((a, b) => a[0] - b[0])
    .filter(([, x]) => !seen.has(code(x.s)) && seen.add(code(x.s)))
    .slice(0, n)
    .map(([, x]) => x);
}

/* ---------- Предложение ---------- */

/** truth — показать основы и скобки; hid — чем заменить скрытый знак: "?" или сам знак. */
function sentence(src, { truth = false, hid = "" } = {}) {
  const { ops, nodes } = tree(src);
  let html = "";
  let glue = true;
  const br = { main: "[]", sub: "()", part: "||", dee: "||" };
  ops.forEach((o) => {
    if (o.k === "open") {
      if (!truth) return;
      html += `${glue ? "" : " "}<b class="sk-b ${TYPES[nodes[o.id].type].cls}">${br[nodes[o.id].type][0]}</b>`;
      glue = true;
    } else if (o.k === "close") {
      if (truth) html += `<b class="sk-b ${TYPES[nodes[o.id].type].cls}">${br[nodes[o.id].type][1]}</b>`;
    } else if (o.k === "w") {
      html += `${glue ? "" : " "}<span class="os-w ${truth && o.role ? `is-${o.role}` : ""} ${truth && o.conj ? "is-conj" : ""}">${escapeHtml(o.w)}</span>`;
      glue = false;
    } else if (o.k === "hid") html += hid === "?" ? ` <span class="sk-q">?</span>` : o.v === "—" ? " —" : o.v;
    else html += o.v === "—" ? " —" : o.v;
  });
  return html;
}
const truthHtml = (it) => `<div class="os-sent sk-truth">${sentence(it.s, { truth: true })}</div><p class="sk-card">${schemeHtml(it.s, { conj: true })}</p>`;

function sayIn(stage) {
  const msg = stage.querySelector(".os-msg");
  return (text, kind = "") => {
    msg.className = `os-msg ${kind}`;
    msg.innerHTML = text ? `<p>${text}</p>` : "";
  };
}
/** Общий конец шага, где две попытки: разбор, схема, объяснение. */
function reveal(run, it, { clean, ok, sent, say }) {
  run.keys(null);
  run.stage.querySelector(".os-dock")?.remove();
  run.stage.querySelector(".sk-live")?.remove();
  sent.outerHTML = truthHtml(it);
  say(`<b>${ok ? (clean ? praise() : "Теперь верно.") : "Верный разбор — выше."}</b> ${it.w}`, ok ? "is-ok" : "is-no");
  run.finishItem(clean);
  run.outcome("");
}

/* ---------- Состав раунда ---------- */

const complex = (it) => tree(it.s).nodes.filter((n) => !isTurn(n.type)).length > 1;
function choose(l, list) {
  const pick = (ok, n) => list.filter(ok).slice(0, n);
  if (l.kind === "cut") return [...pick(complex, 5), ...pick((x) => !complex(x), 4)];
  if (l.opts) return (l.opts === "AND" ? AND : BSP).flatMap(([k]) => pick((x) => x.t === k, 3));
  if (l.n === 3) return [...pick((x) => x.s.includes("("), 6), ...pick((x) => !x.s.includes("("), 3)];
  return list.slice(0, l.n < 7 ? 8 : 9);
}

/* ---------- Шаги ---------- */

/* --- ступень 1: провести границы --- */
function showCut(run, it) {
  const { stage } = run;
  const { ops, nodes } = tree(it.s);
  const ws = ops.filter((o) => o.k === "w");
  const partOf = (w) => {
    let id = w.id;
    while (id >= 0 && isTurn(nodes[id].type)) id = nodes[id].up;
    return id;
  };
  // Место — после слова со знаком или перед «и» без запятой. Союз между частями относим к следующей.
  let html = "";
  const want = [];
  ws.forEach((w, i) => {
    const at = ops.indexOf(w);
    const end = ops.indexOf(ws[i + 1]);
    const sign = ws[i + 1] ? ops.slice(at + 1, end).filter((o) => o.k === "p").map((o) => o.v).join("") : "";
    html += `${i ? " " : ""}<span class="os-tok"><span class="os-w">${escapeHtml(w.w)}</span>${ws[i + 1] ? sign : "."}`;
    if (ws[i + 1] && (sign || ws[i + 1].w === "и")) {
      const next = ws[i + 1].id < 0 ? ws[i + 2] : ws[i + 1];
      html += `<button type="button" class="os-gap sk-cut" data-g="${want.length}" aria-label="Место ${want.length + 1}" aria-pressed="false"></button>`;
      want.push(partOf(w) !== partOf(next));
    }
    html += "</span>";
  });
  const got = want.map(() => false);
  let tries = 0;
  let done = false;
  stage.innerHTML = `
    ${run.tag()}
    <p class="os-task">Проведи границы между частями. Если предложение простое, границ нет</p>
    <div class="os-sent is-put">${html}</div>
    <div class="os-msg" aria-live="polite"></div>
    <div class="os-dock"><div class="os-go"><button type="button" class="btn btn-lg os-wide" data-check>Это простое предложение</button></div></div>`;
  const sent = stage.querySelector(".os-sent");
  const btn = stage.querySelector("[data-check]");
  const say = sayIn(stage);
  const turn = (i) => {
    if (done || got[i] === undefined) return;
    got[i] = !got[i];
    const b = sent.querySelector(`[data-g="${i}"]`);
    b.setAttribute("aria-pressed", String(got[i]));
    b.classList.toggle("is-on", got[i]);
    btn.textContent = got.some(Boolean) ? "Проверить" : "Это простое предложение";
    say("");
  };
  const verify = () => {
    if (done) return;
    const ok = want.every((x, i) => x === got[i]);
    if (!ok) tries += 1;
    if (ok || tries >= 2) {
      done = true;
      return reveal(run, it, { clean: ok && tries === 0, ok, sent, say });
    }
    const extra = want.some((x, i) => !x && got[i]);
    const why = !want.some(Boolean)
      ? "Проверь основы: есть ли по обе стороны границы своё сказуемое, у которого свой деятель?"
      : extra
        ? "Одна граница лишняя: рядом с ней нет новой основы."
        : got.some(Boolean)
          ? "Границы не все. Может быть, одна часть стоит внутри другой?"
          : "Основ здесь больше одной. Найди второе сказуемое.";
    say(`<b>Пока не так.</b> ${why}`, "is-no");
    sent.classList.add("is-shake");
    setTimeout(() => sent.classList.remove("is-shake"), 500);
  };
  sent.addEventListener("click", (e) => {
    const b = e.target.closest(".os-gap");
    if (b) turn(Number(b.dataset.g));
  });
  btn.onclick = verify;
  run.keys((e) => {
    if (e.key === "Enter" && !e.target.closest?.("a, button")) verify();
    else if (/^[1-9]$/.test(e.key)) turn(Number(e.key) - 1);
    else return;
    e.preventDefault();
  });
}

/* --- ступени 2 и 4: знак скрыт, выбрать схему --- */
function showPick(run, it) {
  const { stage } = run;
  const opts = LEVELS[it.level - 1].opts === "AND" ? AND : BSP;
  stage.innerHTML = `
    ${run.tag()}
    <p class="os-task">${opts === AND ? "Знак перед «и» спрятан. Какая схема подходит?" : "Знак спрятан. Какая схема подходит?"}</p>
    <div class="os-sent">${sentence(it.s, { hid: "?" })}</div>`;
  const box = run.question("", opts.map(([k, s, sub]) => [k, schemeHtml(s), sub]), (v, b, el) => {
    const ok = v === it.t;
    run.markOpts(el, it.t, v);
    stage.querySelector(".os-sent").outerHTML = `<div class="os-sent sk-truth">${sentence(it.s, { truth: true })}</div>`;
    run.finishItem(ok);
    run.outcome(`<p>${verdict(ok)}${it.w}</p>`);
  });
  box.classList.add("is-schemes");
  box.querySelector(".os-task").remove();
}

/* --- ступени 3, 5, 6: надеть скобки --- */
const BRUSH = { main: ["[ ]", "главная, равная"], sub: ["( )", "придаточная"], part: [WAVE, "причастный"], dee: [DASHDOT, "деепричастный"] };
function whyWrap(it, types) {
  const { ops, nodes } = tree(it.s);
  const id = nodes.findIndex((n, i) => n.type !== types[i]);
  const text = ops.filter((o) => o.k === "w" && o.id === id).map((o) => o.w);
  const about = `Посмотри на кусок «${escapeHtml(text.slice(0, 3).join(" "))}${text.length > 3 ? "…" : ""}».`;
  const [want, got] = [nodes[id].type, types[id]];
  if (isTurn(want) && isTurn(got)) return `${about} Он отвечает на вопрос «какой?» или «что делая? что сделав?»`;
  if (isTurn(want)) return `${about} Есть ли в нём грамматическая основа?`;
  if (isTurn(got)) return `${about} В нём есть сказуемое, значит, это не оборот.`;
  if (want === "sub") return `${about} Задай к нему вопрос от другой части. Получилось?`;
  return `${about} Зависит ли он от другой части? С какого слова начинается?`;
}
function showWrap(run, it) {
  const { stage } = run;
  const { ops, nodes } = tree(it.s);
  const brushes = LEVELS[it.level - 1].brushes;
  const types = nodes.map(() => "");
  // Куски — слова подряд с одним хозяином; разорванная часть красится целиком.
  let html = "";
  let open = -1;
  ops.forEach((o, i) => {
    if (o.k === "w") {
      if (o.id !== open) {
        if (open >= 0) html += "</button>";
        html += o.id >= 0 ? ` <button type="button" class="sk-chunk" data-id="${o.id}">` : " ";
        open = o.id;
      } else html += " ";
      html += o.id >= 0 ? escapeHtml(o.w) : `<span class="sk-link">${escapeHtml(o.w)}</span>`;
    } else if (o.k === "p") {
      const inside = open >= 0 && ops[i + 1]?.k === "w" && ops[i + 1].id === open;
      if (!inside && open >= 0) {
        html += "</button>";
        open = -1;
      }
      html += o.v === "—" ? " —" : o.v;
    }
  });
  if (open >= 0) html += "</button>";
  let brush = brushes[0];
  let tries = 0;
  let done = false;
  stage.innerHTML = `
    ${run.tag()}
    <p class="os-task">Выбери скобки внизу и нажми на кусок предложения</p>
    <div class="os-sent sk-chunks">${html}</div>
    <p class="sk-card sk-live" aria-live="polite"></p>
    <div class="os-msg" aria-live="polite"></div>
    <div class="os-dock">
      <div class="os-brushes sk-brushes">${brushes.map((b) => `<button type="button" class="os-brush ${TYPES[b].cls}" data-b="${b}" aria-label="${TYPES[b].name}"><strong>${BRUSH[b][0]}</strong><small>${BRUSH[b][1]}</small></button>`).join("")}</div>
      <div class="os-go"><button type="button" class="btn btn-lg os-wide" data-check disabled>Проверить</button></div>
    </div>`;
  const sent = stage.querySelector(".os-sent");
  const live = stage.querySelector(".sk-live");
  const btn = stage.querySelector("[data-check]");
  const say = sayIn(stage);
  const setBrush = (b) => {
    brush = b;
    stage.querySelectorAll("[data-b]").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.b === b)));
  };
  const paint = () => {
    sent.querySelectorAll(".sk-chunk").forEach((x) => (x.className = `sk-chunk ${TYPES[types[x.dataset.id]]?.cls || ""}`));
    live.innerHTML = schemeHtml(it.s, { types });
    btn.disabled = types.includes("");
  };
  stage.querySelectorAll("[data-b]").forEach((x) => (x.onclick = () => setBrush(x.dataset.b)));
  sent.addEventListener("click", (e) => {
    const b = e.target.closest(".sk-chunk");
    if (!b || done) return;
    types[Number(b.dataset.id)] = brush;
    say("");
    paint();
  });
  const verify = () => {
    if (done || btn.disabled) return;
    const ok = nodes.every((n, i) => n.type === types[i]);
    if (!ok) tries += 1;
    if (ok || tries >= 2) {
      done = true;
      return reveal(run, it, { clean: ok && tries === 0, ok, sent, say });
    }
    say(`<b>Пока не так.</b> ${whyWrap(it, types)}`, "is-no");
    sent.classList.add("is-shake");
    setTimeout(() => sent.classList.remove("is-shake"), 500);
  };
  btn.onclick = verify;
  run.keys((e) => {
    if (e.key === "Enter" && !e.target.closest?.("a, button")) verify();
    else if (brushes[Number(e.key) - 1]) setBrush(brushes[Number(e.key) - 1]);
    else return;
    e.preventDefault();
  });
  setBrush(brush);
  paint();
}

/* --- ступень 7: выбрать схему к предложению --- */
function showScheme(run, it) {
  const { stage } = run;
  const list = rand([it, ...similar(it, 3)]);
  const right = String(list.indexOf(it));
  stage.innerHTML = `${run.tag()}<p class="os-task">Какая схема у этого предложения?</p><div class="os-sent">${sentence(it.s)}</div>`;
  const box = run.question("", list.map((x, i) => [i, schemeHtml(x.s)]), (v, b, el) => {
    const ok = v === right;
    run.markOpts(el, right, v);
    stage.querySelector(".os-sent").outerHTML = truthHtml(it);
    run.finishItem(ok);
    run.outcome(`<p>${verdict(ok)}${it.w}</p>`);
  });
  box.classList.add("is-schemes");
  box.querySelector(".os-task").remove();
}

/* --- ступень 8: найти предложение по схеме --- */
function showBack(run, it) {
  const { stage } = run;
  const list = rand([it, ...similar(it, 2)]);
  const right = String(list.indexOf(it));
  stage.innerHTML = `${run.tag()}<p class="os-task">Какое предложение построено по этой схеме?</p><p class="sk-card is-big">${schemeHtml(it.s)}</p>`;
  const box = run.question("", list.map((x, i) => [i, escapeHtml(plain(x.s))]), (v, b, el) => {
    const ok = v === right;
    run.markOpts(el, right, v);
    stage.querySelector(".sk-card").outerHTML = truthHtml(it);
    run.finishItem(ok);
    const miss = ok ? "" : `<p class="sk-miss">У твоего предложения схема другая: ${schemeHtml(list[Number(v)].s)}</p>`;
    run.outcome(`<p>${verdict(ok)}${it.w}</p>${miss}`);
  });
  box.classList.add("is-sentences");
  box.querySelector(".os-task").remove();
}

/* ---------- Условные знаки ---------- */

const LEGEND = [
  [glyph("main"), "Независимая или главная часть", "Есть основа, вопрос к ней от другой части не задать."],
  [glyph("sub"), "Придаточная часть", "Есть основа, начинается с союза или союзного слова: что, когда, который."],
  [glyph("part"), "Причастный оборот", "Основы нет. Какой? Стоит внутри своей части."],
  [glyph("dee"), "Деепричастный оборот", "Основы нет. Что делая? Что сделав?"],
  [`<span class="sk-w">и, а, но</span>`, "Сочинительный союз", "Стоит между скобками: части равны."],
  [`<span class="sk-sign">, : —</span>`, "Знак без союза", "Запятая — «и», двоеточие — «потому что, а именно», тире — «поэтому, но, если»."],
];
const legendHtml = () => `<ul class="sk-legend">${LEGEND.map(([g, name, sub]) => `<li><span class="sk-scheme">${g}</span><span><strong>${name}</strong><span class="muted">${sub}</span></span></li>`).join("")}</ul>`;

export const mountSkhemy = createTrainer({
  slug: "skhemy",
  title: "Чертёж предложения",
  eyebrow: "Тренажёр · подготовка к заданиям 3, 4 и 5 ОГЭ",
  lede: "Научись видеть схему за словами: где главная часть, где придаточная, где оборот. Надевай скобки, и чертёж сложится сам.",
  demo: "[+Дом, (*где +мы =жили), =стоял у реки].",
  demoHtml: (src) => sentence(src, { truth: true }),
  best: "Чертёж готов!",
  levels: LEVELS,
  skills: SKILLS,
  skillOf: (it) => SKILL_OF[it.level],
  choose,
  steps: { cut: showCut, pick: showPick, wrap: showWrap, scheme: showScheme, back: showBack },
  hubExtra: `<section class="os-guide"><h2>Условные знаки</h2>${legendHtml()}</section>`,
  ruleExtra: () => `<h3>Условные знаки</h3>${legendHtml()}`,
  exam: {
    href: "#/oge/5",
    title: "Задание 5 как на экзамене",
    sub: "Расставить знаки в предложениях из банка ОГЭ",
    done: "К заданию 5 как на экзамене",
  },
});
