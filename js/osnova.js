// Тренажёр «Рентген предложения»: грамматическая основа и виды сказуемого, 9 класс.
// #/trainer/osnova — лестница ступеней, /1…/8 — ступень, /mix — смешанный раунд, /errors — работа над ошибками.
// Ступень = короткий раунд: нажать сказуемое → протянуть от него вопрос к подлежащему → бросить сказуемое в лоток вида.
// Ответ проверяется сразу, слово за словом; движение — в trainer-scene.js, вид — css/scene.css.
// Общий ход раунда, память и страница ступеней — в trainer-core.js.
import { escapeHtml } from "./ui.js";
import { LEVELS, REASONS, TYPES } from "./osnova-data.js?v=land210";
import { createTrainer, joinRole, norm, parse, rand, words } from "./trainer-core.js?v=land210";
import { calm, dragTo, film, fly, sink } from "./trainer-scene.js?v=land210";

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

/* ---------- Диагностика: что именно не так ---------- */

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

/* ---------- Основа как набор частей ---------- */

/** Части основы: у каждой — подлежащие s, слова сказуемого p и сами сказуемые clusters («вошёл», «снял», «сел» — три). */
export function basesOf(it, tokens) {
  const ws = words(tokens).filter((t) => t.role);
  const left = new Set(ws);
  const lists = it.b
    ? it.b.map((b) =>
        b.split(/[\s,]+/).map((w) => {
          const t = ws.find((x) => left.has(x) && norm(x.w) === w);
          if (t) left.delete(t);
          return t;
        }).filter(Boolean)
      )
    : [ws];
  return lists.map((list) => {
    list.sort((a, b) => a.i - b.i);
    const p = list.filter((t) => t.role !== "s");
    const clusters = [];
    p.forEach((t, k) => {
      const prev = p[k - 1];
      const fresh = !prev || (prev.role === "p" && (t.role === "a" || t.i !== prev.i + 1 || prev.post));
      if (fresh) clusters.push([t]);
      else clusters.at(-1).push(t);
    });
    return { s: list.filter((t) => t.role === "s"), p, clusters };
  }).sort((a, b) => a.p[0].i - b.p[0].i);
}
const say = (list) => list.slice().sort((a, b) => a.i - b.i).map((t) => t.w.toLowerCase()).join(" ");

/* ---------- Шаги ---------- */

const LAMP = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.2h5c0-.9.4-1.6 1.1-2.2A6 6 0 0 0 12 3Z"/></svg>`;
const FORM = {
  pgs: `<i class="f-v"></i>`,
  sgs: `<i class="f-h"></i><em>+</em><i class="f-v"></i>`,
  sis: `<i class="f-o"></i><em>+</em><i class="f-n"></i>`,
};
const FORM_SUB = { pgs: "один глагол", sgs: "помощник + что делать?", sis: "был или ∅ + какой? кто?" };
const traysHtml = (count) => `<div class="rx-trays">${Object.entries(TYPES).map(([k, t]) => `<button type="button" class="rx-tray" data-v="${k}"><span class="rx-form" aria-hidden="true">${FORM[k]}</span><strong>${t.name}</strong><small>${FORM_SUB[k]}</small>${count ? `<b class="rx-count">${count[k] || ""}</b>` : ""}</button>`).join("")}</div>`;
const praise = () => rand(["Точно!", "Верно!", "Есть!", "Отлично!", "Чисто!"])[0];

/** Каркас шага: задание, экран, реплика, нижняя панель под большим пальцем. */
function scene(run, tokens, opts) {
  const { stage } = run;
  stage.innerHTML = `${run.tag()}<p class="rx-ask" aria-live="polite"></p><div class="rx-say" aria-live="polite"></div><div class="rx-dock"></div>`;
  const f = film(tokens, opts);
  stage.querySelector(".rx-say").before(f.el);
  const ask = stage.querySelector(".rx-ask");
  const note = stage.querySelector(".rx-say");
  return {
    f,
    dock: stage.querySelector(".rx-dock"),
    ask(html) {
      if (ask.dataset.q === html) return;
      ask.dataset.q = html;
      ask.innerHTML = `<span>${html}</span>`;
      if (!calm()) ask.animate([{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }], 260);
    },
    note(html, kind = "") {
      note.className = `rx-say ${kind}`;
      note.innerHTML = html ? `<p>${html}</p>` : "";
    },
    later: (ms, fn) => setTimeout(() => f.el.isConnected && fn(), calm() ? 0 : ms),
  };
}

/* --- найти основу: слово за словом, без «Проверить» --- */
function showBuild(run, it) {
  const tokens = parse(it.s);
  const ws = words(tokens);
  const multi = it.kind === "multi";
  const bases = basesOf(it, tokens);
  const pWords = bases.flatMap((b) => b.p);
  const sc = scene(run, tokens);
  const { f, dock } = sc;
  const got = new Set();
  let slips = 0; // ошибок всего
  let row = 0; // ошибок на этом шаге
  let hints = 0;
  let tap = () => {};
  let confirm = () => {};

  dock.innerHTML = `
    ${multi ? "" : `<div class="rx-slots"><div class="rx-slot b-s"><small>кто? что?</small><span></span></div><div class="rx-slot b-p"><small>что делает? каков?</small><span></span></div></div>`}
    <div class="rx-acts"><button type="button" class="rx-lamp" aria-label="Подсказка">${LAMP}</button><button type="button" class="rx-main" hidden></button></div>`;
  const main = dock.querySelector(".rx-main");
  const lamp = dock.querySelector(".rx-lamp");
  const slot = (r) => dock.querySelector(`.b-${r} span`);
  const button = (text, fn, quiet = false) => {
    main.classList.toggle("is-quiet", quiet);
    main.classList.remove("is-tip");
    main.hidden = !text;
    main.textContent = text || "";
    confirm = fn || (() => {});
  };
  main.onclick = () => confirm();
  f.el.addEventListener("click", (e) => {
    const b = e.target.closest("button.rx-w");
    if (b) tap(ws.find((t) => t.i === Number(b.dataset.i)));
  });

  const take = (t, r) => {
    got.add(t.i);
    const w = f.word(t.i);
    w.classList.remove("is-tip");
    w.classList.add(`is-${r}`);
    sc.note("");
    row = 0;
    const host = slot(r);
    if (!host) return;
    const chip = document.createElement("b");
    chip.dataset.i = t.i;
    chip.textContent = t.w.toLowerCase();
    const after = [...host.children].find((c) => Number(c.dataset.i) > t.i);
    host.insertBefore(chip, after || null);
    host.parentElement.classList.add("is-full");
    fly(w, chip);
  };
  const tip = (list) => list.forEach((t) => f.word(t.i).classList.add("is-tip"));
  /** Ошибка: слово вздрагивает, объяснение сразу; со второй на том же месте — показать, что искать. */
  const slip = (t, msg, want) => {
    slips += 1;
    row += 1;
    if (t) f.shake(t.i);
    else if (!calm()) main.animate([{ transform: "none" }, { transform: "translateX(-5px)" }, { transform: "translateX(5px)" }, { transform: "none" }], 260);
    sc.note(escapeHtml(msg), "is-no");
    if (row >= 2) tip(want());
  };
  const missing = (list) => list.filter((t) => !t.opt && !got.has(t.i));
  const why = (state) => diagnose(it, ws, state.marks || new Map(), { wrong: [], missing: [], flagWrong: false, noneExpected: false, ...state });
  let want = () => [];
  lamp.onclick = () => {
    hints += 1;
    if (hints === 1) return sc.note(LEVELS[it.level - 1].hint, "is-hint");
    const w = want();
    tip(w);
    sc.note(w.length ? "Нужное слово подсвечено." : "Здесь всё уже найдено: нажми кнопку внизу.", "is-hint");
  };

  /* 1. Сказуемое */
  function predicate() {
    const auto = !multi && (it.level === 1 || it.level === 5);
    want = () => missing(pWords).slice(0, 1);
    sc.ask(multi ? "Нажми на <b class='c-p'>каждое сказуемое</b>" : "Что говорится? Нажми на <b class='c-p'>сказуемое</b>");
    slot("p")?.parentElement.classList.add("is-now");
    const full = () => !missing(pWords).length;
    const go = () => {
      slot("p")?.parentElement.classList.remove("is-now");
      button("");
      tap = () => {};
      subjects();
    };
    tap = (t) => {
      if (got.has(t.i)) return;
      if (t.role === "p" || t.role === "a") {
        take(t, "p");
        if (auto && full()) return go();
        if (auto) return sc.ask("Одного слова мало. Что ещё входит в <b class='c-p'>сказуемое</b>?");
        sc.ask(multi ? "Есть ещё <b class='c-p'>сказуемые</b>?" : "Сказуемое целое или нужно <b class='c-p'>ещё слово</b>?");
        return button(multi ? "Больше нет" : "Сказуемое целое", () => {
          if (full()) return go();
          const m = missing(pWords);
          slip(null, why({ missing: m, marks: new Map([...got].map((i) => [i, "p"])) }), () => m.slice(0, 1));
        });
      }
      const special = it.x?.[norm(t.w)];
      slip(t, special || (t.role === "s" ? `${q(t.w)} отвечает на «кто? что?» — это подлежащее. Сейчас ищем, что о нём говорится.` : `${q(t.w)} не входит в сказуемое. Что здесь происходит или каков предмет?`), want);
    };
  }

  /* 2. Подлежащее: от сказуемого тянется вопрос */
  function subjects() {
    const list = multi ? bases.flatMap((b) => b.clusters.map((c, k) => ({ ...b, c, again: k > 0 }))) : [{ ...bases[0], c: bases[0].p, again: false }];
    let k = 0;
    const one = () => {
      const cur = list[k];
      if (!cur) return multi ? count() : found();
      hints = Math.min(hints, 1);
      row = 0;
      const from = cur.c.find((t) => t.role === "p" && !t.opt) || cur.c[0];
      const mine = new Set();
      const need = () => (cur.again ? (mine.size ? [] : cur.s.slice(0, 1)) : cur.s.filter((t) => !t.opt && !mine.has(t.i)));
      want = need;
      cur.c.forEach((t) => f.word(t.i).classList.add("is-now"));
      slot("s")?.parentElement.classList.add("is-now");
      sc.ask(`<q>${escapeHtml(say(cur.c))}</q> <b class="c-s">кто? что?</b>`);
      const unpull = f.pull(from.i, (i) => tap(ws.find((t) => t.i === i)));
      const close = () => {
        unpull();
        cur.c.forEach((t) => f.word(t.i).classList.remove("is-now"));
        slot("s")?.parentElement.classList.remove("is-now");
        tap = () => {};
        button("");
        k += 1;
        sc.later(380, one);
      };
      const nobody = () => {
        if (!cur.s.length) {
          const host = slot("s");
          if (host) {
            host.innerHTML = `<b class="is-none">нет</b>`;
            host.parentElement.classList.add("is-full");
          }
          sc.note("");
          return close();
        }
        const forget = cur.s.map((t) => it.forget?.[norm(t.w)]).find(Boolean);
        slip(null, forget || `Подлежащее есть. Спроси: ${say(cur.c)} — кто? что?`, need);
      };
      button("Подлежащего нет", nobody, true);
      tap = (t) => {
        if (mine.has(t.i)) return;
        if (cur.s.includes(t)) {
          mine.add(t.i);
          if (!got.has(t.i)) take(t, "s");
          if (mine.size === 1) f.link(from.i, t.i);
          const rest = need();
          if (it.level === 5) {
            sc.ask("Подлежащее целое или нужно <b class='c-s'>ещё слово</b>?");
            return button("Подлежащее целое", () => (need().length ? slip(null, "Подлежащее взято не полностью. Посмотри, какое слово с ним неразрывно.", need) : close()));
          }
          if (!rest.length) return close();
          button("");
          return sc.ask("Это не всё. Кто или что <b class='c-s'>ещё</b>?");
        }
        if (cur.c.includes(t)) return sc.note("Это само сказуемое. Протяни от него нить к подлежащему или просто нажми на нужное слово.", "is-hint");
        const other = t.role === "s" && `${q(t.w)} — подлежащее, но у другого сказуемого. Спроси именно от «${say(cur.c)}».`;
        slip(t, it.x?.[norm(t.w)] || other || (t.role ? `${q(t.w)} — сказуемое, а нужен ответ на «кто? что?»` : why({ wrong: [t], marks: new Map([[t.i, "s"]]), noneExpected: !cur.s.length })), need);
        if (row >= 2 && !cur.s.length) main.classList.add("is-tip");
      };
    };
    one();
  }

  /* 3. Сложное: сосчитать основы по нитям */
  function count() {
    sc.ask("Посмотри на нити. <b>Сколько здесь основ?</b>");
    dock.innerHTML = `<div class="rx-nums">${[1, 2, 3, 4].map((n) => `<button type="button" data-v="${n}">${n}</button>`).join("")}</div>`;
    const right = String(bases.length);
    const pick = (b) => {
      if (!b || b.disabled) return;
      dock.querySelectorAll("button").forEach((x) => ((x.disabled = true), x.dataset.v === right && x.classList.add("is-yes")));
      const ok = b.dataset.v === right;
      if (!ok) b.classList.add("is-no");
      f.develop();
      run.finishItem(!slips && hints < 2 && ok);
      sc.later(900, () => run.outcome(`<ol class="rx-bases">${it.b.map((x) => `<li>${escapeHtml(x)}</li>`).join("")}</ol><p>${it.w}</p>`, { ok, title: ok ? praise() : `Основ: ${right}` }));
    };
    dock.querySelectorAll("button").forEach((b) => (b.onclick = () => pick(b)));
    run.keys((e) => pick(dock.querySelector(`[data-v="${e.key}"]`)));
  }

  /* 4. Основа найдена: снимок и вид сказуемого */
  function found() {
    const clean = !slips && hints < 2;
    sc.note("");
    f.develop();
    if (run.round.level === 1) {
      run.finishItem(clean); // на первой ступени все сказуемые простые — спрашивать вид незачем
      return sc.later(900, () => run.outcome(`<p>${it.w}</p>`, { ok: true, title: clean ? praise() : "Основа найдена" }));
    }
    sc.later(800, () => {
      sc.ask("Какое это <b class='c-p'>сказуемое</b>?");
      dock.innerHTML = `<div class="rx-card is-chip">${escapeHtml(say(pWords))}</div>${traysHtml()}`;
      trays(run, dock, it, (ok) => {
        if (skillOf(it) !== it.t && !run.isAgain()) run.add(it.t, ok);
        run.finishItem(clean && ok);
        run.outcome(`<p>${it.w}</p>`, { ok, title: ok ? praise() : `${TYPES[it.t].name}` });
      });
    });
  }

  run.keys((e) => {
    if (e.key !== "Enter" || main.hidden || e.target.closest?.("button, a")) return;
    e.preventDefault();
    confirm();
  });
  predicate();
}

/** Карточку сказуемого — в один из трёх лотков: бросить или нажать. */
function trays(run, host, it, done) {
  const card = host.querySelector(".rx-card") || run.stage.querySelector(".rx-card");
  const list = [...host.querySelectorAll(".rx-tray")];
  dragTo(card, list, (v, t) => {
    const ok = v === it.t;
    const right = list.find((x) => x.dataset.v === it.t);
    right.classList.add("is-yes");
    if (!ok) t.classList.add("is-no");
    sink(card, right);
    done(ok);
  });
  run.keys((e) => list[Number(e.key) - 1]?.click());
}

/* --- три лотка: карточки летят одна за другой --- */
const sorted = new WeakMap();
function showSort(run, it) {
  const { stage } = run;
  if (!sorted.has(run)) sorted.set(run, {});
  const count = sorted.get(run);
  const html = parse(it.s)
    .map((t) => (t.zero ? "" : t.dash ? "—" : `${escapeHtml(t.pre)}${t.role === "p" || t.role === "a" ? `<b>${escapeHtml(t.w)}</b>` : escapeHtml(t.w)}${escapeHtml(t.post)}`))
    .join(" ");
  stage.innerHTML = `${run.tag()}<p class="rx-ask"><span>Брось карточку в <b class="c-p">свой лоток</b></span></p><div class="rx-deck"><div class="rx-card">${html}</div></div><div class="rx-dock">${traysHtml(count)}</div>`;
  trays(run, stage.querySelector(".rx-dock"), it, (ok) => {
    run.finishItem(ok);
    if (!ok) return run.outcome(`<p>${it.w}</p>`, { ok, title: TYPES[it.t].name });
    count[it.t] = (count[it.t] || 0) + 1;
    const c = stage.querySelector(`.rx-tray[data-v="${it.t}"] .rx-count`);
    setTimeout(() => (c.textContent = count[it.t]), 300);
    stage.querySelector(".rx-deck").insertAdjacentHTML("beforeend", `<p class="rx-why">${it.w}</p>`);
    run.nextIn(1500);
  });
}

/* --- детектор: смахнуть вариант, а если он с ошибкой — починить --- */
function showDetect(run, it) {
  const tokens = parse(it.s);
  const ws = words(tokens);
  const sc = scene(run, tokens);
  const { f, dock } = sc;
  const claimed = it.c.split(" ");
  const inClaim = new Set(ws.filter((t) => claimed.includes(norm(t.w)) && !(t.role === null && norm(t.w).length < 2)).map((t) => t.i));
  inClaim.forEach((i) => f.word(i).classList.add("is-claim"));
  sc.ask("Основу выписали так. <b>Верно?</b>");
  dock.innerHTML = `<div class="rx-card is-claim">${escapeHtml(it.c)}</div><div class="rx-two"><button type="button" class="rx-tray v-no" data-v="no"><strong>Есть ошибка</strong></button><button type="button" class="rx-tray v-ok" data-v="ok"><strong>Всё верно</strong></button></div>`;
  const card = dock.querySelector(".rx-card");
  const two = [...dock.querySelectorAll(".rx-tray")];
  const end = (clean, ok, title) => {
    inClaim.forEach((i) => f.word(i).classList.remove("is-claim"));
    f.develop();
    run.finishItem(clean);
    sc.later(850, () => run.outcome(`<p>${it.w}</p>`, { ok, title }));
  };
  dragTo(card, two, (v, t) => {
    const ok = v === (it.e ? "no" : "ok");
    t.classList.add(ok ? "is-yes" : "is-no");
    card.style.transition = "";
    card.style.transform = "";
    if (!ok) return end(false, false, it.e ? `Ловушка: ${REASONS[it.e].name.toLowerCase()}` : "Здесь всё верно");
    if (!it.e) return end(true, true, praise());
    repair();
  });
  run.keys((e) => two[{ ArrowLeft: 0, ArrowRight: 1, 1: 0, 2: 1 }[e.key]]?.click());

  function repair() {
    run.keys(null);
    let slips = 0;
    const now = new Set(inClaim);
    const bad = () => ws.filter((t) => now.has(t.i) && !t.role);
    const lack = () => ws.filter((t) => t.role && !t.opt && !now.has(t.i));
    const left = () => bad().length + lack().length;
    const write = () => {
      card.innerHTML = ws.filter((t) => now.has(t.i)).map((t) => `<span>${escapeHtml(t.w.toLowerCase())}</span>`).join(" ");
    };
    sc.ask("Ошибка есть. <b>Почини:</b> нажми на лишнее слово или на забытое");
    dock.querySelector(".rx-two").remove();
    card.classList.remove("is-grab");
    f.el.addEventListener("click", (e) => {
      const b = e.target.closest("button.rx-w");
      const t = b && ws.find((x) => x.i === Number(b.dataset.i));
      if (!t || !left()) return;
      if (bad().includes(t)) {
        now.delete(t.i);
        b.classList.remove("is-claim");
        b.classList.add("is-cut");
        sc.note("");
      } else if (t.role && !now.has(t.i)) {
        now.add(t.i);
        b.classList.add("is-claim");
        fly(b, card);
        sc.note("");
      } else {
        slips += 1;
        f.shake(t.i);
        sc.note(now.has(t.i) ? `${q(t.w)} стоит в основе по праву.` : `${q(t.w)} в эту основу не входит.`, "is-no");
        if (slips >= 2) [...bad(), ...lack()].slice(0, 1).forEach((x) => f.word(x.i).classList.add("is-tip"));
        return;
      }
      write();
      if (left()) return sc.note("Уже лучше. Осталось ещё исправление.", "is-hint");
      end(!slips, true, slips ? "Теперь основа верная" : "Починено!");
    });
  }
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
  scene: true,
  steps: { mark: showBuild, multi: showBuild, sort: showSort, detect: showDetect },
  exam: {
    href: "#/trainer/trenazher-osnova-leksikon",
    title: "Задание 2 как на экзамене",
    sub: "Пять вариантов ответа, 80 заданий",
    done: "К заданию 2 как на экзамене",
  },
});
