// Общий движок тренажёров-лестниц: «Рентген предложения» (osnova.js), «Кто это сделал?» (odnosostavnye.js), «Второе имя» (prilozheniya.js),
// «Чертёж предложения» (skhemy.js), «Почему здесь знак?» (znaki.js).
// Здесь — память и отправка результатов, страница ступеней, ход раунда, вопрос с вариантами, итог.
// Тренажёр задаёт банк (levels) и свои виды шагов (steps): { kind: (run, item) => … }.
import { escapeHtml } from "./ui.js";
import { accessState, currentUser, supa } from "./supa.js";

export const rand = (a) => a.map((x) => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map((p) => p[1]);
const plural = (n, a, b, c) => (n % 10 === 1 && n % 100 !== 11 ? a : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? b : c);
const starsOf = (pct) => (pct >= 0.9 ? 3 : pct >= 0.7 ? 2 : pct >= 0.5 ? 1 : 0);

/* ---------- Предложение ---------- */

const PUNCT_PRE = /^[«"(]+/;
const PUNCT_POST = /[»",.!?…:;)]+$/;
export const norm = (w) => String(w).toLowerCase();

/** Разбор разметки в список слов: { pre, w, post, role: s|p|a|null, opt, hl, i } и меток.
 *  [подлежащее] {сказуемое} {*связка} ^необязательное {0} — нулевая связка;
 *  _ — место деятеля (_я — сразу с подписью); |часть предложения| — выделить цветом;
 *  @определяемое <приложение>; (,) (-) () — место знака, оно хранится у предыдущего слова: gap = "," | "—" | "". */
export function parse(src) {
  const out = [];
  let role = null;
  let hl = false;
  let n = 0;
  let gaps = 0;
  for (const raw of src.trim().split(/\s+/)) {
    const g = raw.match(/^\(([,-]?)\)$/);
    if (g) {
      Object.assign(out.at(-1), { gap: g[1] === "-" ? "—" : g[1], g: gaps++ });
      continue;
    }
    let t = raw;
    if (t.startsWith("|")) {
      hl = true;
      t = t.slice(1);
    }
    const endHl = t.includes("|");
    t = t.replace("|", "");
    if (t === "{0}") out.push({ zero: true, hl });
    else if (t.startsWith("_")) out.push({ slot: true, who: t.slice(1), hl });
    else {
      let opt = false;
      const open = t.match(/^(\[|\{\*|\{|<)/);
      if (open) {
        role = { "[": "s", "{*": "a", "{": "p", "<": "x" }[open[1]];
        t = t.slice(open[1].length);
      }
      if (t.startsWith("^")) {
        opt = true;
        t = t.slice(1);
      }
      const head = t.startsWith("@");
      if (head) t = t.slice(1);
      const close = /[\]}>]/.test(t);
      t = t.replace(/[\]}>]/g, "");
      const pre = t.match(PUNCT_PRE)?.[0] || "";
      t = t.slice(pre.length);
      const post = t.match(PUNCT_POST)?.[0] || "";
      t = post ? t.slice(0, -post.length) : t;
      if (/^[—–-]$/.test(t)) out.push({ dash: true, hl });
      else out.push({ pre, w: t, post, role: head ? "h" : role, opt, hl, i: n++ });
      if (close) role = null;
    }
    if (endHl) hl = false;
  }
  return out;
}

export const ROLE_CLASS = { s: "is-s", p: "is-p", a: "is-p is-a", x: "is-x", h: "is-h" };
export const slotHtml = (who = "") => `<span class="os-slot ${who ? "is-on" : ""}">${escapeHtml(who)}</span>`;

const SIGN = { ",": "запятая", "—": "тире", "": "нет знака" };
/** Знак на своём месте: запятая и тире примыкают к слову. gaps — что расставил ученик (тогда место — кнопка). */
const signHtml = (t, gaps) => {
  if (t.gap === undefined) return "";
  if (gaps) return `<button type="button" class="os-gap" data-g="${t.g}" aria-label="Место ${t.g + 1}: ${SIGN[gaps[t.g]]}">${gaps[t.g]}</button>`;
  return t.gap ? `<span class="os-sign">${t.gap === "—" ? "&nbsp;—" : ","}</span>` : "";
};

/** marks: Map(i → s|p) — что отмечено; truth — показать верный разбор; gaps — знаки, которые ставит ученик. */
export function sentenceHtml(all, { marks = new Map(), truth = false, tap = false, zero = false, gaps = null } = {}) {
  const html = (t) => {
    if (t.zero) return zero ? `<span class="os-zero" title="нулевая связка">∅</span>` : "";
    if (t.slot) return slotHtml(t.who);
    if (t.dash) return `<span class="os-dash">—</span>`;
    const role = truth ? t.role : marks.get(t.i);
    const cls = `os-w ${t.post ? "has-post " : ""}${role ? ROLE_CLASS[role] : ""}`;
    const inner = tap
      ? `<button type="button" class="${cls}" data-i="${t.i}" aria-pressed="${!!role}">${escapeHtml(t.w)}</button>`
      : `<span class="${cls}" data-i="${t.i}">${escapeHtml(t.w)}</span>`;
    return `<span class="os-tok">${escapeHtml(t.pre)}${inner}${escapeHtml(t.post)}${signHtml(t, gaps)}</span>`;
  };
  const tokens = all.filter((t) => zero || !t.zero);
  return tokens
    .map((t, k) => `${t.hl && !tokens[k - 1]?.hl ? `<mark class="os-hl">` : ""}${html(t)}${t.hl && !tokens[k + 1]?.hl ? "</mark>" : ""}`)
    .join(" ");
}

export const words = (tokens) => tokens.filter((t) => t.w !== undefined);
export const joinRole = (tokens, ...roles) => words(tokens).filter((t) => roles.includes(t.role)).map((t) => t.w.toLowerCase()).join(" ");
export const starsHtml = (n) => `<span class="os-stars" role="img" aria-label="Звёзд: ${n} из 3">${[1, 2, 3].map((i) => `<i class="${i <= n ? "on" : ""}">★</i>`).join("")}</span>`;

/* ---------- Тренажёр ---------- */

/**
 * cfg: slug, title, eyebrow, lede, demo, levels, skills {ключ: имя}, skillOf(item),
 *      choose(level, list) — состав раунда, steps {kind: fn}, exam {href, title, sub, done}, best — заголовок трёх звёзд,
 *      hubExtra — блок под лестницей, ruleExtra(level) — добавка к окну «Приём»,
 *      scene — новая сцена (trainer-scene.js): раунд на весь экран, разбор выезжает снизу, ступени — кадры плёнки, без страницы «Приём»,
 *      heroHtml() — своя картинка на странице ступеней,
 *      demoHtml(src) — если у тренажёра своя разметка примеров.
 * Возвращает mount(root, sub).
 */
export function createTrainer(cfg) {
  const LEVELS = cfg.levels;
  const SKILLS = cfg.skills;
  const HOME = `#/trainer/${cfg.slug}`;
  const MIX = 10;
  let lesson = ""; // ступень открыта из занятия (?lesson=<id>): после раунда возвращаем туда
  const exitHtml = () => `<a class="os-close" href="${lesson ? `#/lesson/${lesson}` : HOME}" aria-label="${lesson ? "Вернуться в занятие" : "Выйти к ступеням"}">×</a>`;
  const demoHtml = cfg.demoHtml || ((src, opts) => sentenceHtml(parse(src), opts));
  LEVELS.forEach((l) => l.items.forEach((it, k) => ((it.id = `${l.n}-${k + 1}`), (it.level = l.n), (it.kind = l.kind))));
  const ITEMS = new Map(LEVELS.flatMap((l) => l.items.map((it) => [it.id, it])));

  /* ---------- Память: на устройстве и в базе ---------- */

  const key = () => `leksikon-${cfg.slug}:${currentUser()?.id || "guest"}`;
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
    const { data, error } = await supa.from("trainer_runs").select("level, correct, total").eq("student_id", currentUser().id).eq("trainer", cfg.slug).limit(1000);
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

  /* ---------- Лестница ---------- */

  function hubHtml() {
    const d = load();
    const next = LEVELS.find((l) => starsOf(d.best[l.n] || 0) < 2) || null;
    const fresh = !Object.keys(d.best).length;
    const skills = Object.entries(SKILLS).filter(([k]) => d.skills[k]?.[1] >= 3);
    if (cfg.scene) return reelHtml(d, next, fresh) + extraHtml(d, skills);
    return `
      <div class="crumbs"><a href="#/oge">← ОГЭ</a></div>
      <header class="os-hero">
        <div>
          <p class="eyebrow">${cfg.eyebrow}</p>
          <h1>${cfg.title}</h1>
          <p class="lede">${cfg.lede}</p>
          <p class="actions"><a class="btn btn-lg" href="${next ? `${HOME}/${next.n}` : `${HOME}/mix`}">${next ? (fresh ? "Начать с первой ступени" : `Продолжить: ступень ${next.n}`) : "Смешанный раунд"}</a></p>
        </div>
        <div class="os-hero-x os-sent is-xray is-demo" aria-hidden="true">${demoHtml(cfg.demo, { truth: true })}</div>
      </header>
      <ol class="os-ladder">
        ${LEVELS.map((l) => {
          const best = d.best[l.n];
          const st = starsOf(best || 0);
          return `<li class="${st >= 2 ? "is-done" : ""} ${next?.n === l.n ? "is-next" : ""}">
            <a href="${HOME}/${l.n}">
              <span class="os-step-n">${l.n}</span>
              <span class="os-step-t"><strong>${l.title}</strong><span class="muted">${l.sub}</span></span>
              <span class="os-step-demo os-sent" aria-hidden="true">${demoHtml(l.demo, { truth: true, zero: true })}</span>
              <span class="os-step-r">${best === undefined ? `<small class="muted">${l.items.length} ${plural(l.items.length, "предложение", "предложения", "предложений")}</small>` : starsHtml(st)}</span>
            </a></li>`;
        }).join("")}
      </ol>
      ${extraHtml(d, skills)}`;
  }

  /** Ступени кадрами: пройденные проявлены, следующий ждёт. */
  function reelHtml(d, next, fresh) {
    return `
      <div class="crumbs"><a href="#/oge">← ОГЭ</a></div>
      <header class="rx-hero">
        ${cfg.heroHtml ? cfg.heroHtml() : `<div class="rx-film is-dev is-show" aria-hidden="true"><div class="rx-line rx-truth">${parse(cfg.demo).map((t) => (t.zero ? "" : t.dash ? "—" : `<span class="rx-tok">${t.pre}<span class="rx-w ${t.role ? `is-${t.role === "a" ? "p" : t.role}` : ""}">${escapeHtml(t.w)}</span><i class="rx-post">${t.post}</i></span>`)).join(" ")}</div><i class="rx-scan"></i></div>`}
        <div>
          <p class="eyebrow">${cfg.eyebrow}</p>
          <h1>${cfg.title}</h1>
          <p class="lede">${cfg.lede}</p>
          <a class="btn btn-lg" href="${next ? `${HOME}/${next.n}` : `${HOME}/mix`}">${next ? (fresh ? "Начать" : `Продолжить: «${next.title}»`) : "Смешанный раунд"}</a>
        </div>
      </header>
      <ol class="rx-reel">
        ${LEVELS.map((l) => {
          const st = starsOf(d.best[l.n] || 0);
          return `<li><a class="${st >= 2 ? "is-done" : ""} ${next?.n === l.n ? "is-next" : ""}" href="${HOME}/${l.n}"><span class="rx-no">${l.n}</span><strong>${l.title}</strong><small>${l.sub}</small>${d.best[l.n] === undefined ? "" : starsHtml(st)}</a></li>`;
        }).join("")}
      </ol>`;
  }

  function extraHtml(d, skills) {
    return `
      <div class="os-extra">
        <a class="os-x-card" href="${HOME}/mix"><strong>Смешанный раунд</strong><span class="muted">10 предложений со всех ступеней, чаще то, что пока не выходит</span></a>
        ${d.errors.length ? `<a class="os-x-card" href="${HOME}/errors"><strong>Мои ошибки · ${d.errors.length}</strong><span class="muted">Реши правильно — предложение уйдёт из списка</span></a>` : ""}
        <a class="os-x-card" href="${cfg.exam.href}"><strong>${cfg.exam.title}</strong><span class="muted">${cfg.exam.sub}</span></a>
      </div>
      ${cfg.hubExtra || ""}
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
      supa.from("trainer_runs").select("student_id, level, correct, total, skills, created_at").eq("trainer", cfg.slug).order("created_at", { ascending: false }).limit(5000),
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
    if (mode === "errors") return { title: "Мои ошибки", level: 0, items: rand(d.errors.map((id) => ITEMS.get(id)).filter(Boolean)).slice(0, MIX) };
    if (mode === "mix") {
      const weight = (l) => {
        const pct = d.best[l.n];
        return (pct === undefined ? 0.7 : 1.15 - pct) * (0.5 + Math.random());
      };
      const order = LEVELS.slice().sort((a, b) => weight(b) - weight(a));
      const pools = order.map((l) => bySeen(l.items));
      const items = [];
      for (let i = 0; items.length < MIX; i = (i + 1) % Math.min(6, pools.length)) items.push(pools[i].shift());
      return { title: "Смешанный раунд", level: 0, items: rand(items) };
    }
    const l = LEVELS[Number(mode) - 1];
    const items = rand(cfg.choose(l, bySeen(l.items)));
    return { title: l.title, level: l.n, items, l };
  }

  /** Карточка «Приём»: три строки правила и пример, который размечается сам. */
  function introHtml(l) {
    return `
      <div class="os-intro">
        <p class="eyebrow">Ступень ${l.n} из ${LEVELS.length}</p>
        <h1>${l.title}</h1>
        <p class="muted">${l.sub}</p>
        <div class="os-sent os-intro-demo is-demo">${demoHtml(l.demo, { truth: true, zero: true })}</div>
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
      <div class="os-run ${cfg.scene ? "rx-run" : ""}">
        <div class="os-top">
          ${exitHtml()}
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
      dialog.innerHTML = `<h2>${l.title}</h2><ol>${l.rule.map((r) => `<li>${r}</li>`).join("")}</ol>${cfg.ruleExtra?.(l) || ""}<form method="dialog"><button class="btn">Закрыть</button></form>`;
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
        add(cfg.skillOf(it), clean);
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
      stage.classList.remove("is-in", "has-sheet", "has-list");
      void stage.offsetWidth;
      stage.classList.add("is-in");
      cfg.steps[it.kind](run, it);
    }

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
    /** Разбор листом снизу: итог крупно, объяснение, кнопка под большим пальцем. */
    function sheet(html, { ok = true, title = "" } = {}) {
      const box = document.createElement("div");
      box.className = `rx-sheet ${ok ? "is-ok" : "is-no"}`;
      box.innerHTML = `<div><h2>${title}</h2>${html}<button type="button" class="rx-main" data-next>${pos + 1 >= queue.length ? "Итог" : "Дальше"}</button></div>`;
      stage.append(box);
      stage.classList.add("has-sheet");
      const b = box.querySelector("[data-next]");
      b.onclick = next;
      b.focus({ preventScroll: true });
    }
    function outcome(html, label = "Дальше") {
      if (cfg.scene) return sheet(html, label);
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
      if (student) d.unsent = [...d.unsent, { id: crypto.randomUUID(), trainer: cfg.slug, level: round.level, correct: good, total: first, skills, seconds: Math.min(7200, Math.round((Date.now() - t0) / 1000)) }].slice(-50);
      save(d);
      flush();
      const nextL = round.level && round.level < LEVELS.length ? LEVELS[round.level] : null;
      const weak = Object.entries(skills).filter(([, v]) => v[0] < v[1]).sort((a, b) => a[1][0] / a[1][1] - b[1][0] / b[1][1])[0];
      const title = st === 3 ? cfg.best : st === 2 ? "Ступень пройдена" : st === 1 ? "Почти получилось" : "Стоит пройти ещё раз";
      const primary =
        lesson ? (st >= 2 ? [`#/lesson/${lesson}`, "Вернуться в занятие"] : null) : st >= 2 && nextL ? [`${HOME}/${nextL.n}`, `Дальше: «${nextL.title}»`] : st >= 2 && round.level === LEVELS.length ? [cfg.exam.href, cfg.exam.done] : null;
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
            ${lesson && primary ? "" : `<a class="btn btn-lg secondary" href="${lesson ? `#/lesson/${lesson}` : HOME}">${lesson ? "Вернуться в занятие" : "Все ступени"}</a>`}
          </div>
        </div>`;
      root.querySelector("[data-again]").onclick = () => start(root, mode, true);
      window.scrollTo({ top: 0, behavior: "instant" });
    }

    /** То, чем пользуются шаги тренажёра. */
    const run = {
      round,
      stage,
      tag,
      question,
      outcome,
      markOpts,
      finishItem,
      next,
      add,
      isAgain: () => queue[pos].again,
      keys: (fn) => (keys = fn),
      nextIn: (ms) => (timer = setTimeout(next, ms)),
    };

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
    document.body.classList.remove("is-osnova", "is-scene");
  }

  function start(root, mode, skipIntro = false) {
    cleanup();
    window.addEventListener("hashchange", cleanup, { once: true });
    if (mode === "errors" && !load().errors.length) {
      root.innerHTML = `<div class="empty">Ошибок нет: список пуст.<br><a href="${HOME}">К ступеням</a></div>`;
      return;
    }
    document.body.classList.add("is-osnova");
    document.body.classList.toggle("is-scene", !!cfg.scene);
    const l = LEVELS[Number(mode) - 1];
    const d = load();
    if (l && !cfg.scene && !skipIntro && !d.intro[l.n]) {
      root.innerHTML = `<div class="os-run"><div class="os-top">${exitHtml()}</div>${introHtml(l)}</div>`;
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

  return async function mount(root, sub = "") {
    cleanup();
    const from = new URLSearchParams(location.hash.split("?")[1] || "").get("lesson") || "";
    lesson = /^[0-9a-f-]{36}$/.test(from) ? from : "";
    if (sub === "mix" || sub === "errors" || LEVELS[Number(sub) - 1]) return start(root, sub);
    root.innerHTML = hubHtml();
    mountClass(root.querySelector("#os-class")).catch((e) => console.warn(e));
    flush().catch(() => {});
    if (await pull().catch(() => false)) if (root.isConnected && root.querySelector(".os-ladder, .rx-reel")) root.innerHTML = hubHtml();
  };
}
