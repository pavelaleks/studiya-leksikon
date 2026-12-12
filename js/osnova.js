// Тренажёр «Рентген предложения»: грамматическая основа и виды сказуемого, 9 класс.
// #/trainer/osnova — лестница ступеней, /1…/8 — ступень, /mix — смешанный раунд, /errors — работа над ошибками.
// Ступень = короткий раунд: отметить основу прямо в предложении → назвать вид сказуемого → разбор.
import { escapeHtml } from "./ui.js";
import { accessState, currentProfile, currentUser, supa } from "./supa.js";
import { ITEMS, LEVELS, REASONS, TYPES, norm, parse } from "./osnova-data.js?v=land201";

const OGE_TRAINER = "#/trainer/trenazher-osnova-leksikon";
const HOME = "#/trainer/osnova";
const ROUND = { mark: 8, multi: 7, sort: 12, detect: 10, mix: 10 };
const SKILLS = {
  pgs: "Простое глагольное",
  sgs: "Составное глагольное",
  sis: "Составное именное",
  subj: "Трудное подлежащее",
  none: "Основа без подлежащего",
  multi: "Сложное предложение",
  det: "Ошибки в вариантах ОГЭ",
};

const rand = (a) => a.map((x) => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map((p) => p[1]);
const plural = (n, a, b, c) => (n % 10 === 1 && n % 100 !== 11 ? a : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? b : c);
const starsOf = (pct) => (pct >= 0.9 ? 3 : pct >= 0.7 ? 2 : pct >= 0.5 ? 1 : 0);
const q = (w) => `«${w}»`;

/* ---------- Память: на устройстве и в базе ---------- */

const key = () => `leksikon-osnova:${currentUser()?.id || "guest"}`;
function load() {
  let d = {};
  try {
    d = JSON.parse(localStorage.getItem(key()) || "{}");
  } catch {}
  return { best: {}, skills: {}, errors: [], seen: {}, unsent: [], intro: {}, ...d };
}
function save(d) {
  try {
    localStorage.setItem(key(), JSON.stringify(d));
  } catch {}
}

/** Отправить результаты раундов преподавателю; если сети нет, уйдут в следующий раз. */
async function flush() {
  if (accessState() !== "student") return;
  const runs = load().unsent;
  if (!runs.length) return;
  const { error } = await supa.from("trainer_runs").upsert(runs, { onConflict: "id", ignoreDuplicates: true });
  if (error) return console.warn("trainer_runs", error.message);
  const sent = new Set(runs.map((r) => r.id));
  const d = load();
  d.unsent = d.unsent.filter((r) => !sent.has(r.id));
  save(d);
}

/** Лучшие результаты с других устройств. */
async function pull() {
  if (accessState() !== "student") return false;
  const { data, error } = await supa.from("trainer_runs").select("level, correct, total").eq("student_id", currentUser().id).eq("trainer", "osnova").limit(1000);
  if (error || !data) return false;
  const d = load();
  let changed = false;
  data.forEach((r) => {
    const pct = r.correct / r.total;
    if (r.level > 0 && pct > (d.best[r.level] ?? -1)) {
      d.best[r.level] = pct;
      changed = true;
    }
  });
  if (changed) save(d);
  return changed;
}

/* ---------- Предложение ---------- */

const ROLE_CLASS = { s: "is-s", p: "is-p", a: "is-p is-a" };

/** marks: Map(i → s|p) — что отмечено; truth — показать верный разбор. */
function sentenceHtml(tokens, { marks = new Map(), truth = false, tap = false, zero = false } = {}) {
  return tokens
    .map((t) => {
      if (t.zero) return zero ? `<span class="os-zero" title="нулевая связка">∅</span>` : "";
      if (t.dash) return `<span class="os-dash">—</span>`;
      const role = truth ? t.role : marks.get(t.i);
      const cls = `os-w ${t.post ? "has-post " : ""}${role ? ROLE_CLASS[role] : ""}`;
      const inner = tap
        ? `<button type="button" class="${cls}" data-i="${t.i}" aria-pressed="${!!role}">${escapeHtml(t.w)}</button>`
        : `<span class="${cls}" data-i="${t.i}">${escapeHtml(t.w)}</span>`;
      return `<span class="os-tok">${escapeHtml(t.pre)}${inner}${escapeHtml(t.post)}</span>`;
    })
    .join(" ");
}

const words = (tokens) => tokens.filter((t) => t.w !== undefined);
const joinRole = (tokens, ...roles) => words(tokens).filter((t) => roles.includes(t.role)).map((t) => t.w.toLowerCase()).join(" ");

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

/* ---------- Лестница ---------- */

const starsHtml = (n) => `<span class="os-stars" role="img" aria-label="Звёзд: ${n} из 3">${[1, 2, 3].map((i) => `<i class="${i <= n ? "on" : ""}">★</i>`).join("")}</span>`;

function hubHtml() {
  const d = load();
  const next = LEVELS.find((l) => starsOf(d.best[l.n] || 0) < 2) || null;
  const fresh = !Object.keys(d.best).length;
  const demo = parse("[Учёные] пока {*^не могут} {объяснить} это явление.");
  const skills = Object.entries(SKILLS).filter(([k]) => d.skills[k]?.[1] >= 3);
  return `
    <div class="crumbs"><a href="#/oge">← ОГЭ</a></div>
    <header class="os-hero">
      <div>
        <p class="eyebrow">Тренажёр · подготовка к заданию 2 ОГЭ</p>
        <h1>Рентген предложения</h1>
        <p class="lede">Научись видеть грамматическую основу в любом предложении. Восемь коротких ступеней, по 3–5 минут каждая.</p>
        <p class="actions"><a class="btn btn-lg" href="${next ? `${HOME}/${next.n}` : `${HOME}/mix`}">${next ? (fresh ? "Начать с первой ступени" : `Продолжить: ступень ${next.n}`) : "Смешанный раунд"}</a></p>
      </div>
      <div class="os-hero-x os-sent is-xray is-demo" aria-hidden="true">${sentenceHtml(demo, { truth: true })}</div>
    </header>
    <ol class="os-ladder">
      ${LEVELS.map((l) => {
        const best = d.best[l.n];
        const st = starsOf(best || 0);
        return `<li class="${st >= 2 ? "is-done" : ""} ${next?.n === l.n ? "is-next" : ""}">
          <a href="${HOME}/${l.n}">
            <span class="os-step-n">${l.n}</span>
            <span class="os-step-t"><strong>${l.title}</strong><span class="muted">${l.sub}</span></span>
            <span class="os-step-demo os-sent" aria-hidden="true">${sentenceHtml(parse(l.demo), { truth: true, zero: true })}</span>
            <span class="os-step-r">${best === undefined ? `<small class="muted">${l.items.length} ${plural(l.items.length, "предложение", "предложения", "предложений")}</small>` : starsHtml(st)}</span>
          </a></li>`;
      }).join("")}
    </ol>
    <div class="os-extra">
      <a class="os-x-card" href="${HOME}/mix"><strong>Смешанный раунд</strong><span class="muted">10 предложений со всех ступеней, чаще то, что пока не выходит</span></a>
      ${d.errors.length ? `<a class="os-x-card" href="${HOME}/errors"><strong>Мои ошибки · ${d.errors.length}</strong><span class="muted">Реши правильно — предложение уйдёт из списка</span></a>` : ""}
      <a class="os-x-card" href="${OGE_TRAINER}"><strong>Задание 2 как на экзамене</strong><span class="muted">Пять вариантов ответа, 80 заданий</span></a>
    </div>
    ${
      skills.length
        ? `<section class="os-skills"><h2>Что уже получается</h2>${skills
            .map(([k, name]) => {
              const pct = Math.round((100 * d.skills[k][0]) / d.skills[k][1]);
              return `<div class="os-skill"><span>${name}</span><span class="os-bar"><i style="width:${pct}%"></i></span><b>${pct}%</b></div>`;
            })
            .join("")}</section>`
        : ""
    }
    <div id="os-class"></div>`;
}

/** Преподавателю на этой же странице — кто что прошёл. */
async function mountClass(host) {
  if (accessState() !== "teacher" || !host) return;
  const [{ data: runs, error }, { data: people }] = await Promise.all([
    supa.from("trainer_runs").select("student_id, level, correct, total, skills, created_at").eq("trainer", "osnova").order("created_at", { ascending: false }).limit(5000),
    supa.from("profiles").select("id, full_name, courses, status").eq("role", "student").eq("status", "active"),
  ]);
  if (error) {
    host.innerHTML = `<section class="os-class"><h2>Кто прошёл</h2><p class="muted">Таблица появится после обновления базы (миграция 0037_trainer_runs).</p></section>`;
    return;
  }
  const by = new Map();
  runs.forEach((r) => by.set(r.student_id, [...(by.get(r.student_id) || []), r]));
  const list = (people || [])
    .filter((p) => by.has(p.id) || (p.courses || []).includes("rus:9"))
    .sort((a, b) => (by.get(b.id)?.length || 0) - (by.get(a.id)?.length || 0) || String(a.full_name).localeCompare(String(b.full_name), "ru"));
  host.innerHTML = `
    <section class="os-class">
      <h2>Кто прошёл</h2>
      <p class="muted">Видно только вам. В клетке — лучший результат ступени. Показаны девятиклассники и все, кто открывал тренажёр.</p>
      ${
        list.length
          ? `<div class="t-table-wrap"><table class="t-table"><thead><tr><th>Ученик</th>${LEVELS.map((l) => `<th title="${l.title}">${l.n}</th>`).join("")}<th>Раундов</th><th>Труднее всего</th><th>Последний раз</th></tr></thead><tbody>
        ${list
          .map((p) => {
            const rs = by.get(p.id) || [];
            const sk = {};
            rs.forEach((r) => Object.entries(r.skills || {}).forEach(([k, [a, b]]) => ((sk[k] = sk[k] || [0, 0]), (sk[k][0] += a), (sk[k][1] += b))));
            const weak = Object.entries(sk).filter(([k, v]) => SKILLS[k] && v[1] >= 3 && v[0] / v[1] < 0.75).sort((a, b) => a[1][0] / a[1][1] - b[1][0] / b[1][1])[0];
            return `<tr><td><a href="#/cabinet/student/${p.id}">${escapeHtml(p.full_name || "без имени")}</a></td>${LEVELS.map((l) => {
              const own = rs.filter((r) => r.level === l.n);
              if (!own.length) return `<td class="muted">·</td>`;
              const pct = Math.max(...own.map((r) => r.correct / r.total));
              return `<td class="${pct >= 0.7 ? "os-c-ok" : "os-c-low"}">${Math.round(pct * 100)}%</td>`;
            }).join("")}<td>${rs.length || "—"}</td><td>${weak ? `${SKILLS[weak[0]]}, ${Math.round((100 * weak[1][0]) / weak[1][1])}%` : ""}</td><td>${rs[0] ? new Date(rs[0].created_at).toLocaleDateString("ru-RU", { day: "numeric", month: "short" }) : ""}</td></tr>`;
          })
          .join("")}</tbody></table></div>`
          : `<p>Пока никто не начинал.</p>`
      }
    </section>`;
}

/* ---------- Раунд ---------- */

function pickRound(mode) {
  const d = load();
  const bySeen = (list) => rand(list).sort((a, b) => (d.seen[a.id] || 0) - (d.seen[b.id] || 0));
  if (mode === "errors") return { title: "Мои ошибки", level: 0, items: rand(d.errors.map((id) => ITEMS.get(id)).filter(Boolean)).slice(0, ROUND.mix) };
  if (mode === "mix") {
    const weight = (l) => {
      const pct = d.best[l.n];
      return (pct === undefined ? 0.7 : 1.15 - pct) * (0.5 + Math.random());
    };
    const order = LEVELS.slice().sort((a, b) => weight(b) - weight(a));
    const pools = order.map((l) => bySeen(l.items));
    const items = [];
    for (let i = 0; items.length < ROUND.mix; i = (i + 1) % 6) items.push(pools[i].shift());
    return { title: "Смешанный раунд", level: 0, items: rand(items) };
  }
  const l = LEVELS[Number(mode) - 1];
  let items;
  if (l.kind === "detect") {
    const list = bySeen(l.items);
    items = rand([...list.filter((x) => !x.e).slice(0, 4), ...["cut", "cut", "case", "case", "extra", "lost"].reduce((a, e) => [...a, list.find((x) => x.e === e && !a.includes(x))], [])]);
  } else if (l.kind === "sort") {
    const list = bySeen(l.items);
    items = rand(["pgs", "sgs", "sis"].flatMap((t) => list.filter((x) => x.t === t).slice(0, ROUND.sort / 3)));
  } else {
    // В каждом раунде есть предложения «не по теме», чтобы ответ нельзя было угадать по названию ступени.
    const odd = { 2: (x) => x.t !== "sgs", 3: (x) => x.t !== "sis", 6: (x) => x.s.includes("["), 7: (x) => x.b.length === 1 }[l.n];
    const list = bySeen(l.items);
    const traps = odd ? list.filter(odd).slice(0, 2) : [];
    items = rand([...traps, ...list.filter((x) => !odd?.(x)).slice(0, ROUND[l.kind] - traps.length)]);
  }
  return { title: l.title, level: l.n, items, l };
}

const skillOf = (it) => ({ 5: "subj", 6: "none", 7: "multi", 8: "det" })[it.level] || it.t;

/** Карточка «Приём»: три строки правила и пример, который размечается сам. */
function introHtml(l) {
  return `
    <div class="os-intro">
      <p class="eyebrow">Ступень ${l.n} из ${LEVELS.length}</p>
      <h1>${l.title}</h1>
      <p class="muted">${l.sub}</p>
      <div class="os-sent os-intro-demo is-demo">${sentenceHtml(parse(l.demo), { truth: true, zero: true })}</div>
      <ol>${l.rule.map((r) => `<li>${r}</li>`).join("")}</ol>
      <button type="button" class="btn btn-lg" data-go>Понятно, начать</button>
    </div>`;
}

function runRound(root, mode) {
  const round = pickRound(mode);
  const first = round.items.length;
  const queue = round.items.map((it) => ({ it, again: false }));
  const results = []; // чисто решённые с первого раза
  const skills = {};
  const t0 = Date.now();
  let pos = 0;
  let combo = 0;
  let timer = 0;
  let keys = null;
  const add = (k, ok) => ((skills[k] = skills[k] || [0, 0]), (skills[k][0] += ok ? 1 : 0), (skills[k][1] += 1));
  const onKey = (e) => {
    if (e.target.closest?.("input, textarea") || e.metaKey || e.ctrlKey || e.altKey || document.querySelector(".os-rule[open]")) return;
    keys?.(e);
  };
  document.addEventListener("keydown", onKey);

  root.innerHTML = `
    <div class="os-run">
      <div class="os-top">
        <a class="os-close" href="${HOME}" aria-label="Выйти к ступеням">×</a>
        <div class="os-prog" role="img" aria-label="Ход раунда">${round.items.map(() => "<i></i>").join("")}</div>
        <span class="os-combo" aria-live="polite"></span>
        <button type="button" class="os-help" data-rule>Приём</button>
      </div>
      <div class="os-stage"></div>
      <dialog class="os-rule"></dialog>
    </div>`;
  const stage = root.querySelector(".os-stage");
  const dialog = root.querySelector(".os-rule");
  const bars = [...root.querySelectorAll(".os-prog i")];
  const levelNow = () => LEVELS[queue[Math.min(pos, queue.length - 1)].it.level - 1];
  root.querySelector("[data-rule]").onclick = () => {
    const l = levelNow();
    dialog.innerHTML = `<h2>${l.title}</h2><ol>${l.rule.map((r) => `<li>${r}</li>`).join("")}</ol><form method="dialog"><button class="btn">Закрыть</button></form>`;
    dialog.showModal();
  };

  const finishItem = (clean) => {
    const { it, again } = queue[pos];
    const d = load();
    d.seen[it.id] = (d.seen[it.id] || 0) + 1;
    // Повтор в том же раунде ошибку не снимает: она уйдёт, когда предложение решено в другой раз.
    if (!again) d.errors = d.errors.filter((id) => id !== it.id);
    if (!clean && !again) d.errors = [it.id, ...d.errors].slice(0, 60);
    save(d);
    if (!again) {
      results.push(clean);
      bars[pos].className = clean ? "ok" : "no";
      add(skillOf(it), clean);
      // Не вышло — предложение вернётся в конце раунда ещё раз.
      if (!clean) queue.push({ it, again: true });
    }
    combo = clean ? combo + 1 : 0;
    const c = root.querySelector(".os-combo");
    c.textContent = combo >= 3 ? `${combo} подряд` : "";
    if (clean) {
      try {
        navigator.vibrate?.(12);
      } catch {}
    }
  };
  const next = () => {
    clearTimeout(timer);
    keys = null;
    pos += 1;
    if (pos < queue.length) show();
    else finish();
  };
  const tag = () => (queue[pos].again ? `<p class="os-again">Ещё раз то, где была ошибка</p>` : "");

  function show() {
    const { it } = queue[pos];
    if (bars[pos]) bars[pos].className = "now";
    window.scrollTo({ top: 0, behavior: "instant" });
    stage.classList.remove("is-in");
    void stage.offsetWidth;
    stage.classList.add("is-in");
    ({ mark: showMark, multi: showMark, sort: showSort, detect: showDetect })[it.kind](it);
  }

  /* --- отметить основу --- */
  function showMark(it) {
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
      ${tag()}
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
      if (multi) askCount(it, clean);
      else if (round.level === 1) {
        finishItem(clean); // на первой ступени все сказуемые простые — спрашивать вид незачем
        outcome(`<p>${it.w}</p>`);
      }
      else askType(it, tokens, clean);
    };
    keys = (e) => {
      if (e.key === "1") setBrush("p");
      else if (e.key === "2") setBrush("s");
      else if (e.key === "3" && noBtn) toggleNo(!noSubj);
      else if (e.key === "Enter" && !e.target.closest?.("button, a")) verify();
      else return;
      e.preventDefault();
    };
  }

  const r0 = (it, tokens) => (it.kind === "multi" ? "Все подлежащие и сказуемые найдены." : words(tokens).some((t) => t.role === "s") ? "Осталась только основа." : "Подлежащего здесь нет.");

  function question(title, options, onPick) {
    const box = document.createElement("div");
    box.className = "os-q";
    box.innerHTML = `<p class="os-task">${title}</p><div class="os-opts">${options.map(([v, name, sub], i) => `<button type="button" class="os-opt" data-v="${v}"><kbd>${i + 1}</kbd><span><strong>${name}</strong>${sub ? `<small>${sub}</small>` : ""}</span></button>`).join("")}</div>`;
    stage.append(box);
    const pick = (b) => {
      if (!b || box.dataset.done) return;
      box.dataset.done = "1";
      keys = null;
      box.querySelectorAll(".os-opt").forEach((x) => (x.disabled = true));
      onPick(b.dataset.v, b, box);
    };
    box.querySelectorAll(".os-opt").forEach((b) => (b.onclick = () => pick(b)));
    keys = (e) => pick(box.querySelectorAll(".os-opt")[Number(e.key) - 1]);
    box.scrollIntoView({ block: "nearest", behavior: "smooth" });
    return box;
  }
  function outcome(html, label = "Дальше") {
    const box = document.createElement("div");
    box.className = "os-out";
    box.innerHTML = `${html}<button type="button" class="btn btn-lg" data-next>${pos + 1 >= queue.length ? "Итог" : label}</button>`;
    stage.append(box);
    const b = box.querySelector("[data-next]");
    b.onclick = next;
    b.focus({ preventScroll: true });
    box.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }
  const markOpts = (box, right, v) =>
    box.querySelectorAll(".os-opt").forEach((x) => x.classList.add(x.dataset.v === right ? "is-right" : x.dataset.v === v ? "is-miss" : "is-dim"));

  function askType(it, tokens, clean) {
    question("Какое это сказуемое?", Object.entries(TYPES).map(([k, t]) => [k, t.name, t.ex]), (v, b, box) => {
      const ok = v === it.t;
      markOpts(box, it.t, v);
      if (skillOf(it) !== it.t && !queue[pos].again) add(it.t, ok);
      finishItem(clean && ok);
      outcome(`${formulaHtml(it, tokens)}<p>${ok ? "" : `<b>Здесь ${TYPES[it.t].short}.</b> `}${it.w}</p>`);
    });
  }
  function askCount(it, clean) {
    question("Сколько здесь грамматических основ?", [["1", "Одна"], ["2", "Две"], ["3", "Три"], ["4", "Четыре"]], (v, b, box) => {
      const n = String(it.b.length);
      markOpts(box, n, v);
      finishItem(clean && v === n);
      outcome(`<ol class="os-bases">${it.b.map((x) => `<li>${escapeHtml(x)}</li>`).join("")}</ol><p>${it.w}</p>`);
    });
  }

  /* --- три корзины --- */
  function showSort(it) {
    const tokens = parse(it.s);
    stage.innerHTML = `${tag()}<p class="os-task">В какую корзину сказуемое?</p>
      <div class="os-card os-sent">${words(tokens).length ? sentenceHtml(tokens.map((t) => (t.role === "s" ? { ...t, role: null } : t)), { truth: true }) : ""}</div>`;
    question("", Object.entries(TYPES).map(([k, t]) => [k, t.name, t.formula]), (v, b, box) => {
      const ok = v === it.t;
      markOpts(box, it.t, v);
      finishItem(ok);
      if (ok) {
        stage.querySelector(".os-card").classList.add("is-away");
        box.insertAdjacentHTML("beforeend", `<p class="os-quick">${it.w}</p>`);
        timer = setTimeout(next, 1300);
      } else outcome(`${formulaHtml(it, tokens)}<p><b>Здесь ${TYPES[it.t].short}.</b> ${it.w}</p>`);
    }).classList.add("is-baskets");
    stage.querySelector(".os-q .os-task").remove();
  }

  /* --- детектор ошибок --- */
  function showDetect(it) {
    const tokens = parse(it.s);
    stage.innerHTML = `${tag()}<p class="os-task">Верно ли выписана основа?</p>
      <div class="os-sent">${sentenceHtml(tokens)}</div>
      <p class="os-claim"><span class="muted">Вариант ответа</span><strong>${escapeHtml(it.c)}</strong></p>`;
    const sent = stage.querySelector(".os-sent");
    const end = (clean, lead) => {
      sent.innerHTML = sentenceHtml(tokens, { truth: true, zero: true });
      requestAnimationFrame(() => sent.classList.add("is-xray"));
      finishItem(clean);
      outcome(`<p><b>${lead}</b> ${it.w}</p>`);
    };
    question("", [["ok", "Верно"], ["no", "Есть ошибка"]], (v, b, box) => {
      const right = it.e ? "no" : "ok";
      markOpts(box, right, v);
      if (!it.e) return end(v === "ok", v === "ok" ? "Да, основа выписана верно." : "Здесь всё верно.");
      if (v === "ok") return end(false, `Это ловушка: ${REASONS[it.e].name.toLowerCase()}.`);
      box.remove();
      question("В чём ошибка?", Object.entries(REASONS).map(([k, r]) => [k, r.name, r.sub]), (v2, b2, box2) => {
        markOpts(box2, it.e, v2);
        end(v2 === it.e, v2 === it.e ? "Ловушка раскрыта." : `${REASONS[it.e].name}.`);
      });
    }).classList.add("is-two");
    stage.querySelector(".os-q .os-task").remove();
  }

  function finish() {
    const good = results.filter(Boolean).length;
    const pct = good / first;
    const st = starsOf(pct);
    const d = load();
    const before = d.best[round.level];
    if (round.level) d.best[round.level] = Math.max(before ?? 0, pct);
    Object.entries(skills).forEach(([k, [a, b]]) => {
      const [x, y] = d.skills[k] || [0, 0];
      const keep = Math.min(1, 24 / (y || 1)); // старые ответы постепенно теряют вес
      d.skills[k] = [x * keep + a, y * keep + b];
    });
    const student = accessState() === "student";
    if (student) d.unsent = [...d.unsent, { id: crypto.randomUUID(), trainer: "osnova", level: round.level, correct: good, total: first, skills, seconds: Math.min(7200, Math.round((Date.now() - t0) / 1000)) }].slice(-50);
    save(d);
    flush();
    const nextL = round.level && round.level < LEVELS.length ? LEVELS[round.level] : null;
    const weak = Object.entries(skills).filter(([, v]) => v[0] < v[1]).sort((a, b) => a[1][0] / a[1][1] - b[1][0] / b[1][1])[0];
    const title = st === 3 ? "Отличный рентген!" : st === 2 ? "Ступень пройдена" : st === 1 ? "Почти получилось" : "Стоит пройти ещё раз";
    const primary =
      st >= 2 && nextL ? [`${HOME}/${nextL.n}`, `Дальше: «${nextL.title}»`] : st >= 2 && round.level === LEVELS.length ? [OGE_TRAINER, "К заданию 2 как на экзамене"] : null;
    root.innerHTML = `
      <div class="os-fin">
        <p class="eyebrow">${round.level ? `Ступень ${round.level} · ` : ""}${round.title}</p>
        <div class="os-fin-stars">${starsHtml(st)}</div>
        <h1>${round.level ? title : st >= 2 ? "Хороший раунд" : "Раунд закончен"}</h1>
        <p class="lede">С первого раза верно ${good} из ${first}.${st < 2 && round.level ? ` Чтобы пройти ступень, нужно ${Math.ceil(first * 0.7)}.` : ""}</p>
        ${weak ? `<p class="os-weak">Труднее всего: <b>${SKILLS[weak[0]][0].toLowerCase()}${SKILLS[weak[0]].slice(1)}</b>.${d.errors.length ? " Предложения с ошибками сохранены в «Моих ошибках», вернись к ним завтра." : ""}</p>` : ""}
        <div class="os-fin-btns">
          ${primary ? `<a class="btn btn-lg" href="${primary[0]}">${primary[1]}</a>` : ""}
          <button type="button" class="btn btn-lg ${primary ? "secondary" : ""}" data-again>Пройти ещё раз</button>
          <a class="btn btn-lg secondary" href="${HOME}">Все ступени</a>
        </div>
      </div>`;
    root.querySelector("[data-again]").onclick = () => start(root, mode, true);
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  show();
  return () => {
    clearTimeout(timer);
    document.removeEventListener("keydown", onKey);
  };
}

/* ---------- Вход ---------- */

let stop = null;
function cleanup() {
  stop?.();
  stop = null;
  document.body.classList.remove("is-osnova");
}

function start(root, mode, skipIntro = false) {
  cleanup();
  window.addEventListener("hashchange", cleanup, { once: true });
  if (mode === "errors" && !load().errors.length) {
    root.innerHTML = `<div class="empty">Ошибок нет: список пуст.<br><a href="${HOME}">К ступеням</a></div>`;
    return;
  }
  document.body.classList.add("is-osnova");
  const l = LEVELS[Number(mode) - 1];
  const d = load();
  if (l && !skipIntro && !d.intro[l.n]) {
    root.innerHTML = `<div class="os-run"><div class="os-top"><a class="os-close" href="${HOME}" aria-label="Выйти к ступеням">×</a></div>${introHtml(l)}</div>`;
    root.querySelector("[data-go]").onclick = () => {
      const x = load();
      x.intro[l.n] = 1;
      save(x);
      stop = runRound(root, mode);
    };
    return;
  }
  stop = runRound(root, mode);
}

export async function mountOsnova(root, sub = "") {
  cleanup();
  if (sub === "mix" || sub === "errors" || LEVELS[Number(sub) - 1]) return start(root, sub);
  root.innerHTML = hubHtml();
  mountClass(root.querySelector("#os-class")).catch((e) => console.warn(e));
  flush().catch(() => {});
  if (await pull().catch(() => false)) if (root.isConnected && root.querySelector(".os-ladder")) root.innerHTML = hubHtml();
}
