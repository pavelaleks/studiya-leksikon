// Тренажёр «Второе имя»: приложения и знаки при них, 9 класс.
// #/trainer/prilozheniya — ступени, /1…/8 — ступень, /mix — смешанный раунд, /errors — работа над ошибками.
// Главный приём: приложение — второе имя предмета. Ученик находит его, поворачивает падеж, сам ставит знаки в предложение.
// Общий ход раунда, память и страница ступеней — в trainer-core.js.
import { escapeHtml } from "./ui.js";
import { LEVELS, RULES } from "./prilozheniya-data.js?v=land208";
import { createTrainer, joinRole, norm, parse, rand, sentenceHtml, words } from "./trainer-core.js?v=land208";

const SKILLS = {
  find: "Найти приложение",
  agr: "Согласованные приложения",
  non: "Несогласованные приложения",
  glue: "Пробел, дефис, кавычки",
  name: "Знаки у имени и местоимения",
  noun: "Знаки у обычного слова",
  kak: "Приложение с «как»",
  dash: "Тире при приложении",
  why: "Объяснить знак",
};
const q = (w) => `«${w}»`;
const praise = () => rand(["Точно!", "Верно!", "Есть!", "Отлично!"])[0];
const verdict = (ok) => `<b>${ok ? praise() : "Не совсем."}</b> `;

/* ---------- Состав раунда ---------- */

const signsOf = (it) => words(parse(it.s)).filter((t) => t.gap !== undefined).map((t) => t.gap);
function choose(l, list) {
  const pick = (ok, n) => list.filter(ok).slice(0, n);
  if (l.kind === "find") return [...pick((x) => x.t === "yes", 6), ...pick((x) => x.t === "no", 3)];
  if (l.kind === "turn") return [...pick((x) => x.t === "agr", 4), ...pick((x) => x.t === "non", 5)];
  if (l.kind === "glue") return ["hyp", "gap", "quo"].flatMap((t, i) => pick((x) => x.t === t, i < 2 ? 4 : 3));
  if (l.kind === "why") return [["app", 2], ["appd", 2], ["pron", 1], ["sp", 1], ["part", 1]].flatMap(([t, n]) => pick((x) => x.t === t, n)).concat(pick((x) => ["gen", "inc"].includes(x.t), 1), pick((x) => ["voc", "loc", "cmp", "hom"].includes(x.t), 2));
  const dash = (x) => signsOf(x).includes("—");
  const none = (x) => !signsOf(x).some(Boolean);
  if (l.dash) return [...pick((x) => dash(x) && !x.s.includes("{"), 6), ...pick((x) => x.s.includes("{"), 1), ...pick((x) => !dash(x) && !none(x), 2), ...pick(none, 1)];
  return [...pick((x) => !none(x), l.skill === "kak" ? 5 : 6), ...pick(none, l.skill === "kak" ? 4 : 3)];
}
const skillOf = (it) => (it.kind === "turn" ? it.t : it.kind === "put" ? LEVELS[it.level - 1].skill : it.kind);

/* ---------- Шаги ---------- */

function sayIn(stage) {
  const msg = stage.querySelector(".os-msg");
  return (text, kind = "") => {
    msg.className = `os-msg ${kind}`;
    msg.innerHTML = text ? `<p>${text}</p>` : "";
  };
}
/** Показать верный разбор: приложение — волной, главное слово — крестиком, остальное гаснет. */
function xray(sent, tokens) {
  sent.classList.remove("is-live", "is-pick", "is-put");
  sent.innerHTML = sentenceHtml(tokens, { truth: true });
  requestAnimationFrame(() => sent.classList.add("is-xray"));
}

/* --- ступень 1: найти приложение или сказать, что его нет --- */
function showFind(run, it) {
  const { stage } = run;
  const tokens = parse(it.s);
  const has = it.t === "yes";
  let tries = 0;
  let done = false;
  stage.innerHTML = `
    ${run.tag()}
    <p class="os-task">Нажми на приложение. Если его нет, нажми кнопку внизу</p>
    <div class="os-sent is-live is-pick" data-brush="x">${sentenceHtml(tokens, { tap: true })}</div>
    <div class="os-msg" aria-live="polite"></div>
    <div class="os-dock"><button type="button" class="btn btn-lg os-wide" data-no>Приложения нет</button></div>`;
  const sent = stage.querySelector(".os-sent");
  const say = sayIn(stage);
  const hint = (t) => {
    if (!t) return "Приложение здесь есть. Поищи предмет или человека, которого назвали дважды.";
    if (it.x?.[norm(t.w)]) return it.x[norm(t.w)];
    if (t.role === "h") return `${q(t.w)} — главное слово. А где его второе имя?`;
    return has ? `${q(t.w)} не называет предмет второй раз. Где здесь можно поставить «=»?` : `${q(t.w)} — а какой предмет это слово назвало бы второй раз? Проверь знаком «=».`;
  };
  const answer = (t, el) => {
    if (done) return;
    if (t ? t.role === "x" : !has) return end(tries === 0, true);
    tries += 1;
    const why = hint(t);
    if (tries >= 2) return end(false, false, why);
    say(`<b>Пока не совсем.</b> ${escapeHtml(why)}`, "is-no");
    el?.classList.add("is-shake");
    setTimeout(() => el?.classList.remove("is-shake"), 500);
  };
  const end = (clean, ok, why = "") => {
    done = true;
    stage.querySelector(".os-dock").remove();
    xray(sent, tokens);
    say(ok ? `<b>${clean ? praise() : "Теперь верно."}</b> ${it.w}` : `${escapeHtml(why)} <b>${has ? `Приложение — ${q(joinRole(tokens, "x"))}.` : "Приложения здесь нет."}</b>`, ok ? "is-ok" : "is-no");
    run.finishItem(clean);
    run.outcome(ok ? "" : `<p>${it.w}</p>`);
  };
  sent.addEventListener("click", (e) => {
    const b = e.target.closest("button.os-w");
    if (b) answer(words(tokens)[Number(b.dataset.i)], b);
  });
  stage.querySelector("[data-no]").onclick = () => answer(null);
}

/* --- ступень 2: повернуть падеж --- */
const TURN = { agr: "Согласованное", non: "Несогласованное" };
function showTurn(run, it) {
  const { stage } = run;
  const before = it.s.indexOf("<") < it.s.indexOf("@"); // «врач Иванов»: приложение стоит впереди
  const comma = !before && it.s.includes(", <") ? "," : "";
  const pair = (h, p) => (before ? `${p} ${h}` : `${h}${comma} ${p}`);
  const right = it.t === "agr" ? 1 : 0;
  stage.innerHTML = `
    ${run.tag()}
    <p class="os-task">Главное слово сменило падеж. А приложение?</p>
    <div class="os-sent os-small">${sentenceHtml(parse(it.s), { truth: true })}</div>
    <div class="os-turn">
      <p class="os-turn-q">${it.q}</p>
      <p class="os-turn-p">${pair(`<span class="os-turn-h">${escapeHtml(it.h[1])}</span>`, `<span class="os-slot"></span>`)}</p>
    </div>`;
  const slot = stage.querySelector(".os-slot");
  const forms = rand([0, 1]).map((i) => [i, escapeHtml(it.p[i])]);
  const first = run.question("", forms, (v, b, box) => {
    const ok1 = Number(v) === right;
    run.markOpts(box, String(right), v);
    slot.textContent = it.p[right];
    slot.classList.add("is-on");
    box.insertAdjacentHTML("beforeend", `<p class="os-quick ${ok1 ? "" : "is-no"}">${ok1 ? "Да" : "Верно так"}: ${q(pair(it.h[1], it.p[right]).replace(/[«»]/g, (c) => (c === "«" ? "„" : "“")))}. ${right ? "Изменились оба слова." : "Приложение застыло."}</p>`);
    const second = run.question("Значит, приложение какое?", Object.entries(TURN).map(([k, name]) => [k, name, k === "agr" ? "падеж меняется вместе" : "падеж не меняется"]), (v2, b2, box2) => {
      const ok2 = v2 === it.t;
      run.markOpts(box2, it.t, v2);
      run.finishItem(ok1 && ok2);
      run.outcome(`<p>${ok2 ? "" : `<b>Это ${TURN[it.t].toLowerCase()} приложение.</b> `}${it.w}</p>`);
    });
    second.classList.add("is-two");
  });
  first.classList.add("is-two");
  first.querySelector(".os-task").remove();
}

/* --- ступень 3: пробел, дефис или кавычки --- */
const GLUE = [
  ["gap", "Раздельно", "река Волга"],
  ["hyp", "Через дефис", "город-герой"],
  ["quo", "В кавычках", "газета «Труд»"],
];
function showGlue(run, it) {
  const { stage } = run;
  stage.innerHTML = `
    ${run.tag()}
    <p class="os-task">Как записать выделенные слова?</p>
    <div class="os-sent os-glue">${escapeHtml(it.before)} <span class="os-pair"><span>${escapeHtml(it.a)}</span><i aria-hidden="true">?</i><span>${escapeHtml(it.b)}</span></span>${/^[.,!?]/.test(it.after) ? "" : " "}${escapeHtml(it.after)}</div>`;
  run.question("", GLUE, (v, b, box) => {
    const ok = v === it.t;
    run.markOpts(box, it.t, v);
    const pair = stage.querySelector(".os-pair");
    pair.className = `os-pair is-set is-${it.t}`;
    pair.innerHTML = `${escapeHtml(it.a)}${it.t === "hyp" ? "<b>-</b>" : " "}${it.t === "quo" ? "<b>«</b>" : ""}${escapeHtml(it.b)}${it.t === "quo" ? "<b>»</b>" : ""}`;
    run.finishItem(ok);
    run.outcome(`<p>${verdict(ok)}${it.w}</p>`);
  });
  stage.querySelector(".os-q .os-task").remove();
}

/* --- ступени 4–7: расставить знаки --- */
const code = (signs) => signs.map((x) => ({ ",": ",", "—": "-" })[x] || "_").join("");

/** Подсказка по первой ошибке: место не называем, чтобы второе решение осталось за учеником. */
function whyGap(it, want, got, around) {
  const extra = want.findIndex((w, i) => !w && got[i]);
  if (want.join("") === "" && extra >= 0) {
    const l = LEVELS[it.level - 1];
    if (l.skill === "kak") return "Замени «как» на «в качестве». Смысл не изменился? Тогда приложение не выделяют.";
    return "Проверь, где стоит приложение: перед главным словом или после него? И нет ли здесь дефиса или названия?";
  }
  if (extra >= 0 && !around[extra]) return "Лишний знак: в одном месте нет границы приложения, а знак стоит.";
  const miss = want.findIndex((w, i) => w && !got[i]);
  if (miss >= 0) {
    const closed = want.some((w, i) => w && got[i]);
    if (it.s.includes("{")) return "Между подлежащим и сказуемым, двумя существительными, чего-то не хватает.";
    if (!around[miss]) return "Знака не хватает между однородными членами: здесь перечисляют разных людей.";
    if (closed) return "Знака не хватает. Проверь, с обеих ли сторон закрыто приложение.";
    return LEVELS[it.level - 1].skill === "kak" ? "Замени «как» на «потому что он был…». Подходит? Тогда приложение выделяют." : "Приложение здесь нужно выделить. Найди, где оно начинается и где заканчивается.";
  }
  if (extra >= 0) return "Лишний знак: приложение выделяют только там, где оно граничит с остальным предложением.";
  if (it.s.includes("{")) return "Это подлежащее и сказуемое. Запятая разорвала бы основу, нужен другой знак.";
  const i = want.findIndex((w, k) => w !== got[k]);
  if (want[i] === "—") return it.alt ? "Выдели пояснение одинаковыми знаками с обеих сторон." : "Запятая здесь запутает: получится перечисление. Подставь «а именно». Какой знак просится?";
  return "Место верное, знак другой. Тире здесь слишком сильное: вспомни про местоимение, «как» и приложение впереди.";
}

function showPut(run, it) {
  const { stage } = run;
  const l = LEVELS[it.level - 1];
  const tokens = parse(it.s);
  const ws = words(tokens);
  const marked = ws.filter((t) => t.gap !== undefined);
  const want = marked.map((t) => t.gap);
  const edge = (a, b) => (a?.role === "x") !== (b?.role === "x");
  const around = marked.map((t) => edge(t, ws[t.i + 1]));
  const got = want.map(() => "");
  const cycle = l.dash ? ["", ",", "—"] : ["", ","];
  let tries = 0;
  let done = false;
  stage.innerHTML = `
    ${run.tag()}
    <p class="os-task">Расставь знаки. ${l.dash ? "Нажимай на место: запятая, тире, пусто" : "Нажми на место, где нужна запятая"}</p>
    <div class="os-sent is-put">${sentenceHtml(tokens, { gaps: got })}</div>
    <div class="os-msg" aria-live="polite"></div>
    <div class="os-dock"><div class="os-go"><button type="button" class="btn btn-lg os-wide" data-check>Знаков не нужно</button></div></div>`;
  const sent = stage.querySelector(".os-sent");
  const btn = stage.querySelector("[data-check]");
  const say = sayIn(stage);
  const turn = (i) => {
    if (done || got[i] === undefined) return;
    got[i] = cycle[(cycle.indexOf(got[i]) + 1) % cycle.length];
    const b = sent.querySelector(`[data-g="${i}"]`);
    b.textContent = got[i];
    b.classList.toggle("is-on", !!got[i]);
    b.setAttribute("aria-label", `Место ${i + 1}: ${{ ",": "запятая", "—": "тире", "": "нет знака" }[got[i]]}`);
    btn.textContent = got.some(Boolean) ? "Проверить" : "Знаков не нужно";
    say("");
  };
  const verify = () => {
    if (done) return;
    const c = code(got);
    if (c === code(want)) return end(tries === 0, true);
    if (it.alt?.includes(c)) return end(tries === 0, true, "", true);
    tries += 1;
    const why = whyGap(it, want, got, around);
    if (tries >= 2) return end(false, false, why);
    say(`<b>Пока не так.</b> ${why}`, "is-no");
    sent.classList.add("is-shake");
    setTimeout(() => sent.classList.remove("is-shake"), 500);
  };
  const end = (clean, ok, why = "", alt = false) => {
    done = true;
    run.keys(null);
    stage.querySelector(".os-dock").remove();
    // Допустимый вариант ученика оставляем на месте, иначе показываем верные знаки.
    if (alt) marked.forEach((t, i) => (t.gap = got[i]));
    xray(sent, tokens);
    const none = want.every((x) => !x);
    const text = alt ? `Запятая здесь тоже допустима. ${it.w}` : it.w;
    say(ok ? `<b>${clean ? praise() : "Теперь верно."}</b> ${text}` : `<b>${none ? "Знаки здесь не нужны." : "Верные знаки — в предложении."}</b> ${it.w}`, ok ? "is-ok" : "is-no");
    run.finishItem(clean);
    run.outcome("");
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

/* --- ступень 8: какое правило объясняет знак --- */
function showWhy(run, it) {
  const { stage } = run;
  const tokens = parse(it.s);
  const sign = RULES[it.t][1];
  // «Приложение» и «приложение при местоимении» вместе не предлагаем: к местоимению подходят оба.
  const base = it.t === "pron" ? ["pron", "part", "voc", "loc"] : ["app", "part", "voc", "loc"];
  const keys = sign === "—" ? ["appd", "sp", "gen", "inc"] : base.includes(it.t) ? base : [...base.slice(0, 3), it.t];
  const many = words(tokens).filter((t) => t.gap).length > 1;
  stage.innerHTML = `${run.tag()}<p class="os-task">${sign === "—" ? "Почему здесь тире?" : many ? "Почему здесь запятые?" : "Почему здесь выделенная запятая?"}</p><div class="os-sent is-why">${sentenceHtml(tokens)}</div>`;
  const box = run.question("", rand(keys).map((k) => [k, RULES[k][0]]), (v, b, el) => {
    const ok = v === it.t;
    run.markOpts(el, it.t, v);
    stage.querySelector(".os-sent").innerHTML = sentenceHtml(tokens, { truth: true });
    run.finishItem(ok);
    run.outcome(`<p>${verdict(ok)}${it.w}</p>`);
  });
  box.classList.add("is-rules");
  box.querySelector(".os-task").remove();
}

/* ---------- Определитель ---------- */

const PATH = [
  ["Относится к местоимению: я, ты, он, мы?", "Запятые", "Мне, врачу, это знакомо."],
  ["Начинается с «как»?", "Потому что — запятые, в качестве — ничего", "Как врач, она не спешила. Известна как врач."],
  ["Это название после общего слова?", "Раздельно, условное — в кавычках", "река Волга, журнал «Юность»"],
  ["Два нарицательных слова, одно описывает другое?", "Дефис", "город-герой"],
  ["Стоит впереди главного слова?", "Ничего, а при значении причины — запятая", "Поэт Пушкин. Опытный охотник, отец заметил след."],
  ["Стоит в конце, и просится «а именно»?", "Тире", "В лесу жил один хозяин — медведь."],
  ["Стоит после имени или распространено?", "Запятые", "Пушкин, великий поэт, родился в Москве."],
];
const pathHtml = () => `<ol class="os-path">${PATH.map(([ask, a, ex]) => `<li><span class="os-path-q">${ask}</span><span class="os-path-a"><strong>${a}</strong><span class="muted">${ex}</span></span></li>`).join("")}</ol>`;

export const mountPrilozheniya = createTrainer({
  slug: "prilozheniya",
  title: "Второе имя",
  eyebrow: "Тренажёр · подготовка к заданиям 4 и 5 ОГЭ",
  lede: "Пушкин и великий поэт — один человек с двумя именами. Научись находить приложение и ставить при нём запятые, тире и дефис.",
  demo: "@Пушкин (,) <великий поэт> (,) родился в Москве.",
  best: "Имена раскрыты!",
  levels: LEVELS,
  skills: SKILLS,
  skillOf,
  choose,
  steps: { find: showFind, turn: showTurn, glue: showGlue, put: showPut, why: showWhy },
  hubExtra: `<section class="os-guide"><h2>Какой знак поставить</h2><p class="muted">Иди сверху вниз и остановись на первом «да».</p>${pathHtml()}</section>`,
  ruleExtra: (l) => (l.kind === "put" || l.kind === "why" ? `<h3>Какой знак поставить</h3>${pathHtml()}` : ""),
  exam: {
    href: "#/oge/4",
    title: "Задание 4 как на экзамене",
    sub: "Пунктуационные правила и примеры к ним из банка ОГЭ",
    done: "К заданию 4 как на экзамене",
  },
});
