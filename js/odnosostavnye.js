// Тренажёр «Кто это сделал?»: типы односоставных предложений, 9 класс.
// #/trainer/odnosostavnye — ступени, /1…/8 — ступень, /mix — смешанный раунд, /errors — работа над ошибками.
// Главный приём: ученик подставляет в предложение деятеля (я, ты, мы, вы, они, никто) и по нему называет тип.
// Общий ход раунда, память и страница ступеней — в trainer-core.js.
import { escapeHtml } from "./ui.js";
import { LEVELS, TYPES } from "./odnosostavnye-data.js?v=land205";
import { createTrainer, joinRole, norm, parse, rand, sentenceHtml, words } from "./trainer-core.js?v=land205";

const SKILLS = {
  subj: "Есть ли подлежащее",
  ol: "Определённо-личные",
  nl: "Неопределённо-личные",
  bl: "Безличные",
  nom: "Назывные",
  ob: "Обобщённо-личные",
  two: "Двусоставные",
  part: "Часть сложного предложения",
};
const q = (w) => `«${w}»`;
const praise = () => rand(["Точно!", "Верно!", "Есть!", "Отлично!"])[0];
const options = (it) => LEVELS[it.level - 1].opts.map((k) => [k, TYPES[k].name, TYPES[k].formula]);
/** «Это безличное предложение.» — если ответ был другим. */
const lead = (ok, it) => (ok ? "" : `<b>Это ${TYPES[it.t].short} предложение.</b> `);

/* ---------- Состав раунда ---------- */

const take = (list, n) => list.slice(0, n);
function choose(l, list) {
  const of = (t) => list.filter((x) => x.t === t);
  if (l.kind === "find") return [...take(of("two"), 4), ...take(of("one"), 5)];
  if (l.kind === "sort") return l.n === 5 ? [...take(of("nom"), 5), ...take(of("two"), 4), ...take(of("bl"), 3)] : l.opts.flatMap((t) => take(of(t), 3));
  if (l.kind === "part") return l.opts.flatMap((t) => take(of(t), 2));
  // Свой тип ступени + «чужие», чтобы ответ нельзя было угадать по её названию.
  const main = { 2: "ol", 3: "nl", 4: "bl", 8: "ob" }[l.n];
  return [...take(of(main), l.n === 8 ? 5 : 6), ...take(list.filter((x) => x.t !== main), l.n === 8 ? 4 : 3)];
}
const skillOf = (it) => ({ find: "subj", part: "part" })[it.kind] || it.t;

/* ---------- Шаги ---------- */

function sayIn(stage) {
  const msg = stage.querySelector(".os-msg");
  return (text, kind = "") => {
    msg.className = `os-msg ${kind}`;
    msg.innerHTML = text ? `<p>${text}</p>` : "";
  };
}
/** Показать верный разбор: главные члены остаются, остальное гаснет. */
function xray(sent, tokens, who = "") {
  sent.classList.remove("is-live", "is-pick");
  sent.innerHTML = sentenceHtml(tokens.filter((t) => !t.slot || who).map((t) => (t.slot ? { ...t, who } : t)), { truth: true, zero: true });
  requestAnimationFrame(() => sent.classList.add("is-xray"));
}

/* --- ступень 1: найти подлежащее или сказать, что его нет --- */
function showFind(run, it) {
  const { stage } = run;
  const tokens = parse(it.s);
  const has = it.t === "two";
  let tries = 0;
  let done = false;
  stage.innerHTML = `
    ${run.tag()}
    <p class="os-task">Нажми на подлежащее. Если его нет, нажми кнопку внизу</p>
    <div class="os-sent is-live is-pick" data-brush="s">${sentenceHtml(tokens, { tap: true })}</div>
    <div class="os-msg" aria-live="polite"></div>
    <div class="os-dock"><button type="button" class="btn btn-lg os-wide" data-no>Подлежащего нет</button></div>`;
  const sent = stage.querySelector(".os-sent");
  const say = sayIn(stage);
  const answer = (t, el) => {
    if (done) return;
    if (t ? t.role === "s" : !has) return end(tries === 0, true);
    tries += 1;
    const why = !t
      ? it.x?.["нет"] || `Подлежащее здесь есть. Спроси: ${joinRole(tokens, "a", "p")} — кто? что?`
      : it.x?.[norm(t.w)] || (t.role ? `${q(t.w)} — сказуемое. Спроси от него: кто? что?` : `${q(t.w)} не отвечает на вопрос «кто? что?» от сказуемого ${q(joinRole(tokens, "a", "p"))}.`);
    if (tries >= 2) return end(false, false, why);
    say(`<b>Пока не совсем.</b> ${escapeHtml(why)}`, "is-no");
    el?.classList.add("is-shake");
    setTimeout(() => el?.classList.remove("is-shake"), 500);
  };
  const end = (clean, ok, why = "") => {
    done = true;
    stage.querySelector(".os-dock").remove();
    xray(sent, tokens);
    say(ok ? `<b>${clean ? praise() : "Теперь верно."}</b> ${it.w}` : `${escapeHtml(why)} <b>${has ? "Двусоставное." : "Односоставное."}</b>`, ok ? "is-ok" : "is-no");
    run.finishItem(clean);
    run.outcome(ok ? "" : `<p>${it.w}</p>`);
  };
  sent.addEventListener("click", (e) => {
    const b = e.target.closest("button.os-w");
    if (b) answer(words(tokens)[Number(b.dataset.i)], b);
  });
  stage.querySelector("[data-no]").onclick = () => answer(null);
}

/* --- ступени 2, 3, 4, 8: примерить деятеля --- */
const CAST = [
  ["я", "я"],
  ["ты", "ты"],
  ["мы", "мы"],
  ["вы", "вы"],
  ["они", "они", "кто-то, неважно кто"],
  ["все", "любой", "каждый человек"],
  ["0", "никто", "происходит само"],
  ["есть", "уже назван", "подлежащее есть"],
];
const BADGE = { все: "любой", 0: "∅", есть: "" };
const badge = (v) => BADGE[v] ?? v;

function whyNot(it, v, tokens) {
  if (it.x?.[v]) return it.x[v];
  const verb = joinRole(tokens, "a", "p");
  const tried = `«${v} ${verb}»`;
  if (it.who === "есть") return `Подлежащее уже стоит в предложении. Спроси: ${verb} — кто? что?`;
  if (v === "есть") return `Слова в именительном падеже, от которого зависит сказуемое, здесь нет. Спроси: ${verb} — кто? что?`;
  if (it.who === "все") {
    if (it.fit.includes(v)) return "По форме подходит. Но разве это сказано про кого-то одного? Так говорят обо всех.";
    if (v === "0") return "Само собой это не происходит: действует человек. Вопрос, какой именно.";
    return `${tried} — так не говорят. И подумай, к кому обращена эта мысль.`;
  }
  if (v === "все") return it.t === "bl" ? "Деятеля подставить нельзя вообще: состояние возникает само." : "Это не общее правило для всех, а конкретный случай.";
  if (it.t === "ol") return v === "0" ? "Деятель есть, его выдаёт форма глагола. Примерь «я», «ты», «мы», «вы»." : `${tried} — так не говорят. Посмотри на окончание глагола.`;
  if (it.t === "nl") {
    if (v === "0") return "Само собой это не случится: кто-то это делает, просто он не назван.";
    return ["мы", "вы"].includes(v) && /ли(сь)?$/.test(verb) ? `${tried} сказать можно, но из предложения это не следует. Кто это сделал, не сообщается.` : `${tried} — так не говорят. Посмотри на окончание глагола.`;
  }
  return `${tried} — так не говорят. Попробуй других. А если не подходит никто?`;
}

function showWho(run, it) {
  const { stage } = run;
  const l = LEVELS[it.level - 1];
  const tokens = parse(it.s);
  const cast = CAST.filter(([v]) => v !== "все" || l.all).filter(([v]) => v !== "есть" || !l.all);
  let pick = null;
  let tries = 0;
  let done = false;
  stage.innerHTML = `
    ${run.tag()}
    <p class="os-task">Кто это делает? Примерь деятеля и прочитай, что получилось</p>
    <div class="os-sent is-try">${sentenceHtml(tokens)}</div>
    <div class="os-msg" aria-live="polite"></div>
    <div class="os-dock">
      <div class="os-cast" role="group" aria-label="Деятель">${cast
        .map(([v, name, sub]) => `<button type="button" class="os-who ${sub ? "is-long" : ""}" data-who="${v}" aria-pressed="false"><strong>${name}</strong>${sub ? `<small>${sub}</small>` : ""}</button>`)
        .join("")}</div>
      <div class="os-go"><button type="button" class="btn btn-lg os-wide" data-check disabled>Подходит</button></div>
    </div>`;
  const sent = stage.querySelector(".os-sent");
  const slot = sent.querySelector(".os-slot");
  const btn = stage.querySelector("[data-check]");
  const say = sayIn(stage);
  const chips = [...stage.querySelectorAll("[data-who]")];
  const setPick = (v) => {
    if (done) return;
    pick = v;
    chips.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.who === v)));
    btn.disabled = v === null;
    slot.textContent = v === null ? "" : badge(v);
    slot.className = `os-slot ${v === null ? "" : v === "есть" ? "is-gone" : "is-on"}`;
    if (v !== null) say("");
  };
  chips.forEach((b) => (b.onclick = () => setPick(b.dataset.who)));
  const verify = () => {
    if (pick === null || done) return;
    if (pick === it.who) return end(tries === 0, true);
    const why = whyNot(it, pick, tokens);
    tries += 1;
    if (tries >= 2) return end(false, false, why);
    const bad = chips.find((b) => b.dataset.who === pick);
    bad.disabled = true;
    say(`<b>Не подходит.</b> ${escapeHtml(why)}`, "is-no");
    slot.classList.add("is-shake");
    setTimeout(() => {
      if (done || pick !== bad.dataset.who) return;
      const keep = stage.querySelector(".os-msg").innerHTML;
      setPick(null);
      stage.querySelector(".os-msg").innerHTML = keep;
    }, 600);
  };
  btn.onclick = verify;
  const end = (clean, ok, why = "") => {
    done = true;
    stage.querySelector(".os-dock").remove();
    xray(sent, tokens, it.who === "есть" ? "" : badge(it.who));
    const answer = { есть: "Деятель назван: это подлежащее.", 0: "Деятеля нет и быть не может.", все: "Так поступает любой человек.", они: "Кто-то это делает, но он не назван." }[it.who] || `Деятель — «${it.who}».`;
    say(ok ? `<b>${clean ? praise() : "Теперь верно."}</b> ${answer}` : `${escapeHtml(why)} <b>${answer}</b>`, ok ? "is-ok" : "is-no");
    run.question("Какое это предложение?", options(it).map(([k, name]) => [k, name]), (v, b, box) => {
      const right = v === it.t;
      run.markOpts(box, it.t, v);
      run.finishItem(clean && right);
      run.outcome(`<p>${lead(right, it)}${it.w}</p>`);
    });
  };
  run.keys((e) => {
    if (e.key === "Enter" && !e.target.closest?.("a, [data-check]")) verify();
    else if (chips[Number(e.key) - 1] && !chips[Number(e.key) - 1].disabled) setPick(chips[Number(e.key) - 1].dataset.who);
    else return;
    e.preventDefault();
  });
}

/* --- ступени 5 и 6: корзины --- */
function showSort(run, it) {
  const { stage } = run;
  const tokens = parse(it.s);
  stage.innerHTML = `${run.tag()}<p class="os-task">${LEVELS[it.level - 1].ask}</p><div class="os-card os-sent">${sentenceHtml(tokens)}</div>`;
  run
    .question("", options(it), (v, b, box) => {
      const ok = v === it.t;
      const card = stage.querySelector(".os-card");
      run.markOpts(box, it.t, v);
      run.finishItem(ok);
      if (ok) {
        card.classList.add("is-away");
        box.insertAdjacentHTML("beforeend", `<p class="os-quick">${it.w}</p>`);
        return run.nextIn(1500);
      }
      card.innerHTML = sentenceHtml(tokens, { truth: true, zero: true });
      run.outcome(`<p>${lead(false, it)}${it.w}</p>`);
    })
    .classList.add("is-baskets");
  stage.querySelector(".os-q .os-task").remove();
}

/* --- ступень 7: часть сложного предложения, как в задании 3 ОГЭ --- */
function showPart(run, it) {
  const { stage } = run;
  const tokens = parse(it.s);
  const part = it.n === 1 ? "Первая" : "Вторая";
  stage.innerHTML = `${run.tag()}<p class="os-task">Какая это часть? Смотри только на выделенное</p><div class="os-sent">${sentenceHtml(tokens)}</div>`;
  run.question("", options(it), (v, b, box) => {
    const ok = v === it.t;
    run.markOpts(box, it.t, v);
    stage.querySelector(".os-sent").innerHTML = sentenceHtml(tokens, { truth: true, zero: true });
    run.finishItem(ok);
    run.outcome(`<p><b>${ok ? praise() : "Не совсем."}</b> ${it.w}</p><p class="os-claim"><span class="muted">В варианте ОГЭ это звучит так</span><strong>${part} часть предложения — ${it.t === "two" ? "двусоставное предложение" : `односоставное ${TYPES[it.t].short} предложение`}</strong></p>`);
  });
  stage.querySelector(".os-q .os-task").remove();
}

/* ---------- Определитель: весь приём на одной схеме ---------- */

const PATH = [
  ["Есть и «кто? что?», и сказуемое?", "two"],
  ["Главный член один, и это предмет в именительном падеже?", "nom"],
  ["Сказано про любого человека, как в пословице?", "ob"],
  ["Подходит «я», «ты», «мы» или «вы»?", "ol"],
  ["Подходят «они», но кто это, неважно?", "nl"],
  ["Не подходит никто, всё происходит само?", "bl"],
];
const pathHtml = () => `<ol class="os-path">${PATH.map(([ask, k]) => `<li><span class="os-path-q">${ask}</span><span class="os-path-a"><strong>${TYPES[k].name}</strong><span class="muted">${TYPES[k].ex}</span></span></li>`).join("")}</ol>`;

export const mountOdnosostavnye = createTrainer({
  slug: "odnosostavnye",
  title: "Кто это сделал?",
  eyebrow: "Тренажёр · подготовка к заданию 3 ОГЭ",
  lede: "Научись различать односоставные предложения. Подставляй деятеля: я, ты, они или никто — и тип станет виден сам.",
  demo: "В дверь тихо _они {постучали}.",
  best: "Дело раскрыто!",
  levels: LEVELS,
  skills: SKILLS,
  skillOf,
  choose,
  steps: { find: showFind, who: showWho, sort: showSort, part: showPart },
  hubExtra: `<section class="os-guide"><h2>Определитель</h2><p class="muted">Иди сверху вниз и остановись на первом «да».</p>${pathHtml()}</section>`,
  ruleExtra: (l) => (l.kind === "sort" || l.kind === "part" ? `<h3>Определитель</h3>${pathHtml()}` : ""),
  exam: {
    href: "#/oge/3",
    title: "Задание 3 как на экзамене",
    sub: "Характеристика предложений из банка ОГЭ",
    done: "К заданию 3 как на экзамене",
  },
});
