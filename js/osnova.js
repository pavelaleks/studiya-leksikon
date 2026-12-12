// Тренажёр «Рентген предложения»: грамматическая основа и виды сказуемого, 9 класс.
// #/trainer/osnova — лестница ступеней, /1…/8 — ступень, /mix — смешанный раунд, /errors — работа над ошибками.
// Ступень = короткий раунд: отметить основу прямо в предложении → назвать вид сказуемого → разбор.
// Общий ход раунда, память и страница ступеней — в trainer-core.js.
import { escapeHtml } from "./ui.js";
import { LEVELS, REASONS, TYPES } from "./osnova-data.js?v=land202";
import { ROLE_CLASS, createTrainer, joinRole, norm, parse, rand, sentenceHtml, words } from "./trainer-core.js?v=land202";

const ROUND = { mark: 8, multi: 7, sort: 12 };
const SKILLS = {
  pgs: "Простое глагольное",
  sgs: "Составное глагольное",
  sis: "Составное именное",
  subj: "Трудное подлежащее",
  none: "Основа без подлежащего",
  multi: "Сложное предложение",
  det: "Ошибки в вариантах ОГЭ",
};
const q = (w) => `«${w}»`;

/** Формула сказуемого по частям: «должна была + пересдать». */
function formulaHtml(item, tokens) {
  const aux = joinRole(tokens, "a");
  const main = words(tokens).filter((t) => t.role === "p").map((t) => t.w.toLowerCase()).join(" ");
  const hasZero = tokens.some((t) => t.zero);
  const part = (w, l) => `<span class="os-part"><b>${escapeHtml(w)}</b><small>${l}</small></span>`;
  if (item.t === "pgs") return `<div class="os-formula">${part(main, "глагольное сказуемое")}</div>`;
  if (item.t === "sgs") return `<div class="os-formula">${part(aux, "вспомогательная часть")}<i>+</i>${part(main, "инфинитив")}</div>`;
  return `<div class="os-formula">${part(aux || (hasZero ? "∅" : ""), aux ? "связка" : "нулевая связка")}<i>+</i>${part(main, "именная часть")}</div>`;
}

/* ---------- Диагностика: что именно не так ---------- */

function check(item, tokens, marks, noSubj) {
  const ws = words(tokens);
  const want = (t) => (t.role === "a" ? "p" : t.role);
  const wrong = ws.filter((t) => marks.has(t.i) && marks.get(t.i) !== want(t));
  const missing = ws.filter((t) => t.role && !t.opt && !marks.has(t.i));
  const noneExpected = item.kind !== "multi" && !ws.some((t) => t.role === "s");
  const flagWrong = noSubj && !noneExpected;
  const ok = !wrong.length && !missing.length && !flagWrong;
  return { ok, wrong, missing, flagWrong, noneExpected, msg: ok ? "" : diagnose(item, ws, marks, { wrong, missing, flagWrong, noneExpected }) };
}

function diagnose(item, ws, marks, { wrong, missing, flagWrong, noneExpected }) {
  const right = (r) => ws.filter((t) => t.role === r && marks.get(t.i) === (r === "s" ? "s" : "p"));
  const trap = wrong.find((t) => !t.role && item.x?.[norm(t.w)]);
  if (trap) return item.x[norm(trap.w)];
  if (wrong.some((t) => t.role)) return "Основа почти найдена, но роли перепутаны. Подлежащее отвечает на «кто? что?», сказуемое — «что делает? каков? кто такой?»";
  const asSubj = wrong.find((t) => marks.get(t.i) === "s");
  if (asSubj) return noneExpected ? `${q(asSubj.w)} стоит не в именительном падеже. Проверь, есть ли здесь вообще ответ на вопрос «кто? что?»` : `${q(asSubj.w)} — не подлежащее. Задай вопрос «кто? что?» прямо от сказуемого.`;
  const asPred = wrong[0];
  if (asPred) return `${q(asPred.w)} не входит в сказуемое. Задай к этому слову вопрос: это второстепенный член.`;

  const miss = (r) => missing.filter((t) => t.role === r);
  if (item.kind === "multi") {
    const special = missing.find((t) => item.forget?.[norm(t.w)]);
    if (special) return item.forget[norm(special.w)];
    if (miss("p").length) return right("a").some((a) => miss("p").includes(ws.find((t) => t.i > a.i && t.role === "p"))) ? "Одно из сказуемых обрезано: мысль не закончена. Найди вторую часть." : "Отмечены не все сказуемые. Пройди предложение до конца и найди каждое.";
    if (miss("a").length) return "У одного из сказуемых пропущена связка или вспомогательное слово.";
    return "Сказуемые найдены, но не у всех отмечено подлежащее. Спроси от каждого: кто? что?";
  }
  if (miss("p").length && right("a").length && !right("p").length) {
    const a = right("a").map((t) => t.w.toLowerCase()).join(" ");
    return item.t === "sgs" ? `${q(a)} — мысль не закончена. Что делать (что сделать)? Отметь и это слово.` : `${q(a)} — только связка. Какой? Кем? Что с ним сделано? Нужна именная часть.`;
  }
  if (miss("p").length && right("p").length) return item.more || "Сказуемое взято не полностью. Посмотри, нет ли однородного сказуемого или второго слова.";
  if (miss("a").length) return item.t === "sgs" ? "Инфинитив найден, но одному ему не справиться. Какое слово ему помогает?" : "Найдена именная часть, но пропущена связка: какое слово показывает время?";
  if (miss("p").length) return "Не хватает сказуемого. Что говорится о предмете: что делает? каков? кто такой?";
  if (flagWrong) return `Подлежащее здесь есть. Спроси от сказуемого: «${joinRole(ws, "a", "p")}» — кто? что?`;
  if (miss("s").length) return right("s").length ? "Подлежащее взято не полностью: посмотри, нет ли второго слова или однородного подлежащего." : "Сказуемое верно. Теперь спроси от него: кто? что?";
  return "Проверь основу ещё раз.";
}

/** Состав раунда; list — предложения ступени, сначала те, что встречались реже. */
function choose(l, list) {
  if (l.kind === "detect") {
    return [...list.filter((x) => !x.e).slice(0, 4), ...["cut", "cut", "case", "case", "extra", "lost"].reduce((a, e) => [...a, list.find((x) => x.e === e && !a.includes(x))], [])];
  } else if (l.kind === "sort") {
    return ["pgs", "sgs", "sis"].flatMap((t) => list.filter((x) => x.t === t).slice(0, ROUND.sort / 3));
  } else {
    // В каждом раунде есть предложения «не по теме», чтобы ответ нельзя было угадать по названию ступени.
    const odd = { 2: (x) => x.t !== "sgs", 3: (x) => x.t !== "sis", 6: (x) => x.s.includes("["), 7: (x) => x.b.length === 1 }[l.n];
    const traps = odd ? list.filter(odd).slice(0, 2) : [];
    return [...traps, ...list.filter((x) => !odd?.(x)).slice(0, ROUND[l.kind] - traps.length)];
  }
}

const skillOf = (it) => ({ 5: "subj", 6: "none", 7: "multi", 8: "det" })[it.level] || it.t;

/* ---------- Шаги ---------- */

/* --- отметить основу --- */
function showMark(run, it) {
  const { stage } = run;
  const tokens = parse(it.s);
  const ws = words(tokens);
  const marks = new Map();
  let brush = "p";
  let noSubj = false;
  let tries = 0;
  let hints = 0;
  let done = false;
  const multi = it.kind === "multi";
  stage.innerHTML = `
    ${run.tag()}
    <p class="os-task">${multi ? "Отметь все подлежащие и сказуемые" : "Отметь грамматическую основу"}</p>
    <div class="os-sent is-live">${sentenceHtml(tokens, { tap: true, zero: false })}</div>
    <div class="os-msg" aria-live="polite"></div>
    <div class="os-dock">
      <div class="os-brushes" role="group" aria-label="Чем отмечаем">
        <button type="button" class="os-brush b-p" data-brush="p" aria-pressed="true"><span>Сказуемое</span></button>
        <button type="button" class="os-brush b-s" data-brush="s" aria-pressed="false"><span>Подлежащее</span></button>
        ${multi ? "" : `<button type="button" class="os-nosubj" aria-pressed="false">Подлежащего нет</button>`}
      </div>
      <div class="os-go"><button type="button" class="btn secondary" data-hint>Подсказка</button><button type="button" class="btn btn-lg" data-check disabled>Проверить</button></div>
    </div>`;
  const sent = stage.querySelector(".os-sent");
  const msg = stage.querySelector(".os-msg");
  const btn = stage.querySelector("[data-check]");
  const noBtn = stage.querySelector(".os-nosubj");
  const el = (i) => sent.querySelector(`[data-i="${i}"]`);
  const say = (text, kind = "") => {
    msg.className = `os-msg ${kind}`;
    msg.innerHTML = text ? `<p>${text}</p>` : "";
  };
  const setBrush = (b) => {
    brush = b;
    stage.querySelectorAll("[data-brush]").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.brush === b)));
    sent.dataset.brush = b;
  };
  const paint = (i, role) => {
    if (role) marks.set(i, role);
    else marks.delete(i);
    const w = el(i);
    w.classList.remove("is-s", "is-p", "is-shake");
    if (role) w.classList.add(ROLE_CLASS[role]);
    w.setAttribute("aria-pressed", String(!!role));
    if (role === "s" && noSubj) toggleNo(false);
    refresh();
  };
  const toggleNo = (v) => {
    noSubj = v;
    noBtn?.setAttribute("aria-pressed", String(v));
    if (v) [...marks].forEach(([i, r]) => r === "s" && paint(i, null));
    refresh();
  };
  const refresh = () => {
    const has = [...marks.values()];
    btn.disabled = !has.includes("p") || (!multi && !has.includes("s") && !noSubj);
  };
  setBrush("p");
  stage.querySelectorAll("[data-brush]").forEach((b) => (b.onclick = () => setBrush(b.dataset.brush)));
  noBtn?.addEventListener("click", () => toggleNo(!noSubj));

  // Нажать слово или провести по нескольким: первое слово решает, рисуем или стираем.
  let drag = null;
  const apply = (w) => {
    const i = Number(w.dataset.i);
    if (drag.hit.has(i)) return;
    drag.hit.add(i);
    paint(i, drag.erase ? null : brush);
  };
  sent.addEventListener("pointerdown", (e) => {
    const w = e.target.closest("button.os-w");
    if (!w || done || e.button) return;
    drag = { erase: marks.get(Number(w.dataset.i)) === brush, hit: new Set(), x: e.clientX, y: e.clientY, start: w, moved: false };
    sent.setPointerCapture?.(e.pointerId);
  });
  sent.addEventListener("pointermove", (e) => {
    if (!drag || done) return;
    if (!drag.moved && Math.abs(e.clientX - drag.x) < 10) return;
    drag.moved = true;
    apply(drag.start);
    const w = document.elementFromPoint(e.clientX, e.clientY)?.closest?.("button.os-w");
    if (w && sent.contains(w)) apply(w);
  });
  sent.addEventListener("pointerup", () => {
    if (drag && !done) apply(drag.start);
    drag = null;
  });
  sent.addEventListener("pointercancel", () => (drag = null));
  sent.addEventListener("click", (e) => {
    const w = e.target.closest("button.os-w");
    if (!w || done || e.detail !== 0) return; // мышь и палец обработаны выше, здесь — клавиатура
    const i = Number(w.dataset.i);
    paint(i, marks.get(i) === brush ? null : brush);
  });

  const hint = () => {
    if (done) return;
    hints += 1;
    if (hints === 1) return say(LEVELS[it.level - 1].hint, "is-hint");
    ws.filter((t) => (t.role === "p" || t.role === "a")).forEach((t) => paint(t.i, "p"));
    if (!multi) setBrush("s");
    say(multi ? "Сказуемые показаны. Проверь, нет ли лишних отметок, и найди подлежащие." : "Сказуемое показано. Спроси от него: кто? что? Если ответа нет, нажми «Подлежащего нет».", "is-hint");
    stage.querySelector("[data-hint]").disabled = true;
  };
  stage.querySelector("[data-hint]").onclick = hint;

  const verify = () => {
    if (btn.disabled || done) return;
    const r = check(it, tokens, marks, noSubj);
    if (r.ok) return reveal(tries === 0 && hints < 2, true);
    tries += 1;
    if (tries >= 2) return reveal(false, false, r.msg);
    say(`<b>Пока не совсем.</b> ${escapeHtml(r.msg)}`, "is-no");
    r.wrong.forEach((t) => {
      const w = el(t.i);
      w.classList.add("is-shake");
      setTimeout(() => {
        w.classList.remove("is-shake");
        if (!done) paint(t.i, null);
      }, 520);
    });
    if (r.flagWrong) toggleNo(false);
  };
  btn.onclick = verify;

  // Рентген: второстепенные члены гаснут, остаётся основа.
  const reveal = (clean, ok, why = "") => {
    done = true;
    sent.classList.remove("is-live");
    sent.innerHTML = sentenceHtml(tokens, { truth: true, zero: true });
    requestAnimationFrame(() => sent.classList.add("is-xray"));
    stage.querySelector(".os-dock").remove();
    say(ok ? `<b>${clean ? rand(["Точно!", "Верно!", "Есть!", "Отлично!"])[0] : "Теперь верно."}</b> ${r0(it, tokens)}` : `<b>Вот основа.</b> ${escapeHtml(why)}`, ok ? "is-ok" : "is-no");
    if (multi) askCount(run, it, clean);
    else if (run.round.level === 1) {
      run.finishItem(clean); // на первой ступени все сказуемые простые — спрашивать вид незачем
      run.outcome(`<p>${it.w}</p>`);
    }
    else askType(run, it, tokens, clean);
  };
  run.keys((e) => {
    if (e.key === "1") setBrush("p");
    else if (e.key === "2") setBrush("s");
    else if (e.key === "3" && noBtn) toggleNo(!noSubj);
    else if (e.key === "Enter" && !e.target.closest?.("button, a")) verify();
    else return;
    e.preventDefault();
  });
}

const r0 = (it, tokens) => (it.kind === "multi" ? "Все подлежащие и сказуемые найдены." : words(tokens).some((t) => t.role === "s") ? "Осталась только основа." : "Подлежащего здесь нет.");

function askType(run, it, tokens, clean) {
  run.question("Какое это сказуемое?", Object.entries(TYPES).map(([k, t]) => [k, t.name, t.ex]), (v, b, box) => {
    const ok = v === it.t;
    run.markOpts(box, it.t, v);
    if (skillOf(it) !== it.t && !run.isAgain()) run.add(it.t, ok);
    run.finishItem(clean && ok);
    run.outcome(`${formulaHtml(it, tokens)}<p>${ok ? "" : `<b>Здесь ${TYPES[it.t].short}.</b> `}${it.w}</p>`);
  });
}
function askCount(run, it, clean) {
  run.question("Сколько здесь грамматических основ?", [["1", "Одна"], ["2", "Две"], ["3", "Три"], ["4", "Четыре"]], (v, b, box) => {
    const n = String(it.b.length);
    run.markOpts(box, n, v);
    run.finishItem(clean && v === n);
    run.outcome(`<ol class="os-bases">${it.b.map((x) => `<li>${escapeHtml(x)}</li>`).join("")}</ol><p>${it.w}</p>`);
  });
}

/* --- три корзины --- */
function showSort(run, it) {
  const { stage } = run;
  const tokens = parse(it.s);
  stage.innerHTML = `${run.tag()}<p class="os-task">В какую корзину сказуемое?</p>
    <div class="os-card os-sent">${words(tokens).length ? sentenceHtml(tokens.map((t) => (t.role === "s" ? { ...t, role: null } : t)), { truth: true }) : ""}</div>`;
  run.question("", Object.entries(TYPES).map(([k, t]) => [k, t.name, t.formula]), (v, b, box) => {
    const ok = v === it.t;
    run.markOpts(box, it.t, v);
    run.finishItem(ok);
    if (ok) {
      stage.querySelector(".os-card").classList.add("is-away");
      box.insertAdjacentHTML("beforeend", `<p class="os-quick">${it.w}</p>`);
      run.nextIn(1300);
    } else run.outcome(`${formulaHtml(it, tokens)}<p><b>Здесь ${TYPES[it.t].short}.</b> ${it.w}</p>`);
  }).classList.add("is-baskets");
  stage.querySelector(".os-q .os-task").remove();
}

/* --- детектор ошибок --- */
function showDetect(run, it) {
  const { stage } = run;
  const tokens = parse(it.s);
  stage.innerHTML = `${run.tag()}<p class="os-task">Верно ли выписана основа?</p>
    <div class="os-sent">${sentenceHtml(tokens)}</div>
    <p class="os-claim"><span class="muted">Вариант ответа</span><strong>${escapeHtml(it.c)}</strong></p>`;
  const sent = stage.querySelector(".os-sent");
  const end = (clean, lead) => {
    sent.innerHTML = sentenceHtml(tokens, { truth: true, zero: true });
    requestAnimationFrame(() => sent.classList.add("is-xray"));
    run.finishItem(clean);
    run.outcome(`<p><b>${lead}</b> ${it.w}</p>`);
  };
  run.question("", [["ok", "Верно"], ["no", "Есть ошибка"]], (v, b, box) => {
    const right = it.e ? "no" : "ok";
    run.markOpts(box, right, v);
    if (!it.e) return end(v === "ok", v === "ok" ? "Да, основа выписана верно." : "Здесь всё верно.");
    if (v === "ok") return end(false, `Это ловушка: ${REASONS[it.e].name.toLowerCase()}.`);
    box.remove();
    run.question("В чём ошибка?", Object.entries(REASONS).map(([k, r]) => [k, r.name, r.sub]), (v2, b2, box2) => {
      run.markOpts(box2, it.e, v2);
      end(v2 === it.e, v2 === it.e ? "Ловушка раскрыта." : `${REASONS[it.e].name}.`);
    });
  }).classList.add("is-two");
  stage.querySelector(".os-q .os-task").remove();
}

export const mountOsnova = createTrainer({
  slug: "osnova",
  title: "Рентген предложения",
  eyebrow: "Тренажёр · подготовка к заданию 2 ОГЭ",
  lede: "Научись видеть грамматическую основу в любом предложении. Восемь коротких ступеней, по 3–5 минут каждая.",
  demo: "[Учёные] пока {*^не могут} {объяснить} это явление.",
  best: "Отличный рентген!",
  levels: LEVELS,
  skills: SKILLS,
  skillOf,
  choose,
  steps: { mark: showMark, multi: showMark, sort: showSort, detect: showDetect },
  exam: {
    href: "#/trainer/trenazher-osnova-leksikon",
    title: "Задание 2 как на экзамене",
    sub: "Пять вариантов ответа, 80 заданий",
    done: "К заданию 2 как на экзамене",
  },
});
