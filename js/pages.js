import { escapeHtml } from "./ui.js";
import { legend, mark } from "./markup.js";
import { EGE_TITLES } from "./ege.js?v=land206";
import { readProgress } from "./progress.js?v=land206";
import { STUDIO, studioTelegram, studioWhatsApp, RULE_COUNT } from "./config.js";
import { iconTelegram, iconWhatsApp } from "./icons.js";
import { accessState, currentProfile } from "./supa.js";

function contactsBlock(extraClass = "", { mail = true } = {}) {
  const tg = studioTelegram();
  const wa = studioWhatsApp();
  const mailBtn = mail
    ? `<a class="btn btn-lg secondary" href="mailto:${escapeHtml(STUDIO.applyEmail)}">Почта</a>`
    : "";
  const tgBtn = tg.url
    ? `<a class="btn btn-lg secondary msg-btn" href="${escapeHtml(tg.url)}" target="_blank" rel="noopener noreferrer">${iconTelegram()} Telegram</a>`
    : "";
  const waBtn = wa.url
    ? `<a class="btn btn-lg secondary msg-btn" href="${escapeHtml(wa.url)}" target="_blank" rel="noopener noreferrer">${iconWhatsApp()} WhatsApp</a>`
    : "";
  return `
    <div class="landing-contacts ${extraClass}">
      <button type="button" class="btn btn-lg secondary" data-reveal-phone>Позвонить</button>
      ${tgBtn}
      ${waBtn}
      ${mailBtn}
    </div>`;
}

/** Одна строка ссылок вместо второго ряда кнопок над формой записи. */
function contactsLine() {
  const tg = studioTelegram();
  const wa = studioWhatsApp();
  const links = [
    tg.url ? `<a href="${escapeHtml(tg.url)}" target="_blank" rel="noopener noreferrer">Telegram</a>` : "",
    wa.url ? `<a href="${escapeHtml(wa.url)}" target="_blank" rel="noopener noreferrer">WhatsApp</a>` : "",
    `<button type="button" class="link-btn" data-reveal-phone>Позвонить</button>`,
  ].filter(Boolean);
  return `<p class="landing-contacts-line muted">Удобнее сразу написать или позвонить? ${links.join(" · ")}</p>`;
}

function plainText(value) {
  return String(value ?? "").replace(/\{([^{}|]+)(?:\|[prseoxzmf])?\}/g, "$1");
}

function renderTable(table) {
  if (!table?.headers || !table?.rows) return "";
  const headers = table.headers;
  return `
    <div class="table-scroll">
      <table class="rule-table">
        <thead><tr>${headers.map((h) => `<th>${mark(h)}</th>`).join("")}</tr></thead>
        <tbody>
          ${table.rows
            .map(
              (row) =>
                `<tr>${row
                  .map((cell, i) => {
                    const label = escapeHtml(plainText(headers[i] || ""));
                    return `<td data-label="${label}">${mark(cell)}</td>`;
                  })
                  .join("")}</tr>`
            )
            .join("")}
        </tbody>
      </table>
    </div>
  `;
}

function renderTheory(rule) {
  return (rule.theory || [])
    .map(
      (block, i) => `
      <section class="theory-block">
        ${block.heading ? `<h3 id="t-${i}">${mark(block.heading)}</h3>` : ""}
        ${block.body ? `<p>${mark(block.body)}</p>` : ""}
        ${renderTable(block.table)}
        ${
          block.examples?.length
            ? `<ul class="ex-list">${block.examples
                .map((ex) => `<li class="ex-line">${mark(ex)}</li>`)
                .join("")}</ul>`
            : ""
        }
        ${block.note ? `<div class="note">${mark(block.note)}</div>` : ""}
      </section>`
    )
    .join("");
}

function ruleMatches(rule, query) {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const blob = [
    rule.title,
    rule.summary,
    ...(rule.theory || []).flatMap((t) => [
      t.heading,
      t.body,
      ...(t.examples || []),
      ...(t.table?.headers || []),
      ...(t.table?.rows || []).flat(),
    ]),
  ]
    .join(" ")
    .toLowerCase();
  return blob.includes(q);
}

function ruleWord(n) {
  const n10 = n % 10;
  const n100 = n % 100;
  if (n10 === 1 && n100 !== 11) return "правило";
  if (n10 >= 2 && n10 <= 4 && (n100 < 10 || n100 >= 20)) return "правила";
  return "правил";
}

function continueHtml(compact = false) {
  const p = readProgress();
  if (!p.lastId || !p.lastTask) return "";
  const variant = p.lastIndex ? ` · вариант ${p.lastIndex}` : "";
  if (compact) {
    return `
    <a class="landing-continue" href="#/ege/${encodeURIComponent(p.lastTask)}/${encodeURIComponent(p.lastId)}">
      Продолжить задание ${p.lastTask}${variant}
    </a>`;
  }
  return `
    <a class="card home-continue" href="#/ege/${encodeURIComponent(p.lastTask)}/${encodeURIComponent(p.lastId)}">
      <p class="kicker">Продолжить</p>
      <h2>Задание ${p.lastTask}${variant}</h2>
      <p>Вернуться к последнему бланку</p>
    </a>`;
}

export function homeHitsHtml(content, raw) {
  const query = raw.trim();
  const q = query.toLowerCase();
  if (!q) return "";
  const rows = [];
  const num = Number(query);
  if (Number.isInteger(num) && EGE_TITLES[num]) {
    rows.push({
      href: `#/ege/${num}`,
      title: `ЕГЭ · задание ${num}. ${EGE_TITLES[num]}`,
      meta: "тренажёр",
    });
  }
  for (const [n, title] of Object.entries(EGE_TITLES)) {
    if (q.length < 2) break;
    if (title.toLowerCase().includes(q) || `задание ${n}`.includes(q)) {
      if (Number(n) === num) continue;
      rows.push({
        href: `#/ege/${n}`,
        title: `ЕГЭ · задание ${n}. ${title}`,
        meta: "тренажёр",
      });
    }
  }
  if (q.length >= 2) {
    for (const section of content.sections) {
      for (const chapter of section.chapters) {
        for (const rule of chapter.rules) {
          if (!ruleMatches(rule, query)) continue;
          rows.push({
            href: `#/rule/${encodeURIComponent(rule.slug || rule.id)}`,
            title: rule.title,
            meta: rule.rosenthal?.paragraph ? "§ " + rule.rosenthal.paragraph : "",
          });
          if (rows.length >= 10) break;
        }
        if (rows.length >= 10) break;
      }
      if (rows.length >= 10) break;
    }
  }
  if (!rows.length) {
    if (q.length < 2) return "";
    return `<p class="muted">Ничего не найдено. Попробуйте другое слово.</p>`;
  }
  return `
    <div class="card home-hits-list">
      ${rows
        .slice(0, 10)
        .map(
          (r) => `
        <a class="rule-row" href="${r.href}">
          <span>${escapeHtml(r.title)}</span>
          <small>${escapeHtml(r.meta || "")}</small>
        </a>`
        )
        .join("")}
      ${q.length >= 2 ? `<a class="rule-row" href="#/rules?q=${encodeURIComponent(query)}">Все правила в каталоге</a>` : ""}
    </div>
  `;
}

/** Плашка над материалами: что открыто именно этому посетителю. */
function accessNoteHtml() {
  const state = accessState();
  if (state === "teacher") {
    return `<div class="learn-access is-full">
      <p><strong>Вы вошли как преподаватель.</strong> Весь банк открыт: ЕГЭ и ОГЭ по русскому, литература — с ответами и разборами.</p>
      <p class="actions"><a class="btn" href="#/cabinet/lessons">Занятия</a><a class="btn secondary" href="#/cabinet/bank">Банк заданий</a><a class="btn secondary" href="#/cabinet/students">Ученики</a></p>
    </div>`;
  }
  if (state === "student") {
    return `<div class="learn-access is-full">
      <p><strong>Вам открыт весь банк заданий</strong> с проверкой и разборами. Задания от преподавателя — в разделе «Мои занятия».</p>
      <p class="actions"><a class="btn" href="#/me">Личный кабинет</a></p>
    </div>`;
  }
  if (state === "pending") {
    return `<div class="learn-access"><p><strong>Регистрация прошла.</strong> Как только преподаватель подтвердит доступ, здесь откроется весь банк заданий. Пока доступны демо-задания.</p></div>`;
  }
  if (state === "paused" || state === "expired") {
    return `<div class="learn-access"><p><strong>Доступ к банку приостановлен.</strong> Напишите преподавателю, чтобы продлить. Правила и тренажёры открыты.</p></div>`;
  }
  return `<div class="learn-access">
    <p>Правила и тренажёры открыты всем. <strong>Банк заданий с разборами</strong> — для учеников студии; гостям доступны демо-задания.</p>
    <p class="actions"><a class="btn" href="#/login">Войти</a><a class="btn secondary" href="#apply">Записаться</a></p>
  </div>`;
}

/** Первый экран: «Что вы хотите сделать?» — три пути; для вошедших — «С возвращением». */
function homeStartHtml() {
  const state = accessState();
  const p = currentProfile();
  const full = String(p?.full_name || "").trim();
  const first = String(p?.email || "").endsWith("@students.lexicon.local") ? full : full.split(/\s+/)[0];
  if (state === "teacher")
    return `<div class="home-back card"><p><strong>Вы вошли как преподаватель.</strong></p><p class="actions"><a class="btn btn-lg" href="#/cabinet/today">В кабинет преподавателя →</a></p></div>`;
  if (state === "student" || state === "expired" || state === "paused")
    return `<div class="home-back card">
        <p><strong>С возвращением${first ? `, ${escapeHtml(first)}` : ""}!</strong></p>
        <p class="muted">Занятия от преподавателя, тренировка дня и ваш прогресс — в кабинете.</p>
        <p class="actions"><a class="btn btn-lg" href="#/me">Продолжить в кабинете →</a></p>
      </div>`;
  if (state === "pending")
    return `<div class="home-back card">
        <p><strong>Регистрация прошла — ждём подтверждения преподавателя.</strong></p>
        <p class="muted">Как только Павел Викторович подтвердит доступ, откроются все задания. Пока можно решать демо-задания и читать правила.</p>
        <p class="actions"><a class="btn btn-lg" href="#/me">Мой кабинет →</a></p>
      </div>`;
  let been = false;
  try {
    been = !!localStorage.getItem("lx-was-student");
  } catch {}
  const join = `<a class="home-path" href="#apply">
        <span class="home-path-ico" aria-hidden="true">🙋</span>
        <span><strong>Хочу заниматься в студии</strong><span>Оставьте заявку — договоримся о времени и формате</span></span>
        <span class="home-path-go" aria-hidden="true">›</span>
      </a>`;
  const login = `<a class="home-path${been ? " is-main" : ""}" href="#/login">
        <span class="home-path-ico" aria-hidden="true">🔑</span>
        <span><strong>${been ? "Войти в кабинет" : "Я уже занимаюсь в студии"}</strong><span>${been ? "Вы уже заходили с этого устройства" : "Вход по логину и паролю от преподавателя"}</span></span>
        <span class="home-path-go" aria-hidden="true">›</span>
      </a>`;
  const tryit = `<a class="home-path" href="#/check">
        <span class="home-path-ico" aria-hidden="true">✏️</span>
        <span><strong>Проверьте себя перед экзаменом</strong><span>10 вопросов за 5–7 минут: ВПР, ОГЭ или ЕГЭ — и что подтянуть</span></span>
        <span class="home-path-go" aria-hidden="true">›</span>
      </a>`;
  return `<div class="home-start">
      <p class="home-start-q">Что вы хотите сделать?</p>
      ${been ? login + join : join + login}
      ${tryit}
    </div>`;
}

export function homePage() {
  const ruleCount = RULE_COUNT; // главная не ждёт загрузки самих правил
  const ogeTrainers = (STUDIO.trainers || []).length;
  return `
    <section class="landing-hero" aria-label="Студия Лексикон">
      <div class="landing-hero-copy">
        <p class="landing-exams landing-exams-hero" aria-label="К чему готовим">
          <a href="#program-vpr" title="Подготовка к ВПР, 8 класс"><span class="exam-vpr">ВПР</span></a><a href="#program-oge" title="Подготовка к ОГЭ, 9 класс"><span class="exam-oge">ОГЭ</span></a><a href="#program-ege" title="Подготовка к ЕГЭ, 10–11 класс"><span class="exam-ege">ЕГЭ</span></a>
        </p>
        <p class="eyebrow landing-kicker">
          <span>Студия Лексикон</span>
          <span aria-hidden="true">·</span>
          <span>${escapeHtml(STUDIO.city)}</span>
        </p>
        <h1 class="landing-subjects">
          <span class="landing-subject">Русский язык</span>
          <span class="landing-subject landing-subject-second">и литература</span>
        </h1>
        <p class="landing-title">Готовим учеников 8–11 классов к ВПР, ОГЭ и ЕГЭ: разбираемся в правилах и учимся писать изложение и сочинение на высокий балл</p>
        <ul class="landing-facts" aria-label="Формат занятий">
          <li>Очно и онлайн</li>
          <li>Индивидуально или в группе до четырёх</li>
          <li><a href="#platform">Своя учебная платформа</a></li>
          <li><a href="#prices">Идёт набор в группы</a></li>
        </ul>
        <p class="landing-teacher-line">Ведёт <a href="#teacher">Павел Викторович Алексеев</a> — доктор филологических наук, преподаёт с 2002 года</p>
        ${homeStartHtml()}
      </div>
      <figure class="landing-hero-art">
        <div class="landing-hero-frame">
          <picture>
            <source media="(max-width: 720px)" type="image/webp" srcset="./css/art/sarbinaz-hero-sm.webp" />
            <source type="image/webp" srcset="./css/art/sarbinaz-hero.webp" />
            <source media="(max-width: 720px)" srcset="./css/art/sarbinaz-hero-sm.jpg" />
            <img
              src="./css/art/sarbinaz-hero.jpg"
              alt="Рисунок Сарбиназ Алексеевой: манулы в горах"
              width="1500"
              height="2000"
              decoding="async"
              fetchpriority="high"
            />
          </picture>
        </div>
        <figcaption>Рисунок Сарбиназ Алексеевой</figcaption>
      </figure>
    </section>

    <section class="landing-platform" id="platform" aria-labelledby="platform-title">
      <p class="eyebrow">Как мы занимаемся</p>
      <h2 id="platform-title">Своя учебная платформа</h2>
      <p class="lede">Студия занимается на собственной платформе: мы разработали её под свои уроки. Она связывает занятие и работу дома. Ученик закрепляет тему между уроками, а преподаватель видит, где он ошибается, и начинает занятие с этого. Поэтому онлайн заниматься так же удобно, как очно.</p>
      <div class="landing-platform-grid">
        <article class="lp-card">
          <span class="lp-ico" aria-hidden="true">🗓</span>
          <h3>Задания к каждому занятию</h3>
          <p>В личном кабинете видно, что сделать и к какому сроку. Если подключить Telegram, придут напоминания.</p>
        </article>
        <article class="lp-card">
          <span class="lp-ico" aria-hidden="true">✅</span>
          <h3>Проверка сразу</h3>
          <p>Больше 7&nbsp;000 заданий ВПР, ОГЭ и ЕГЭ по русскому и 3&nbsp;000 по литературе. Ответ проверяется сразу, разбор открывается после попытки.</p>
        </article>
        <article class="lp-card">
          <span class="lp-ico" aria-hidden="true">🔁</span>
          <h3>Тренировка дня</h3>
          <p>10 заданий в день: по прошлым ошибкам, слабым и новым номерам. Трудное возвращается, пока не закрепится.</p>
        </article>
        <article class="lp-card">
          <span class="lp-ico" aria-hidden="true">📖</span>
          <h3>Теория к каждому номеру</h3>
          <p>Как устроено задание, алгоритм и частые ловушки. Если ученик ошибается, сайт подскажет, что повторить.</p>
        </article>
        <article class="lp-card">
          <span class="lp-ico" aria-hidden="true">✍️</span>
          <h3>Сочинения проверяет преподаватель</h3>
          <p>Пометки пером прямо на тексте, как ручкой в тетради, и баллы по критериям экзамена. Проверенная работа приходит в кабинет.</p>
        </article>
        <article class="lp-card">
          <span class="lp-ico" aria-hidden="true">📈</span>
          <h3>Видно, где вы сейчас</h3>
          <p>Пробные экзамены с таймером и прогресс по каждому номеру. Преподаватель видит, кто что решал и где ошибся.</p>
        </article>
      </div>
      <p class="landing-platform-note">Доступ к платформе получает каждый ученик студии — он входит в стоимость занятий. <a href="#/check">Попробуйте: 10 вопросов перед экзаменом →</a></p>
    </section>

    <section class="landing-about" id="teacher" aria-labelledby="teacher-title">
      <p class="eyebrow">Команда</p>
      <h2 id="teacher-title">Преподаватели студии</h2>
      <div class="landing-teacher-card">
        <img
          class="landing-teacher-photo"
          src="./css/art/alekseev.webp"
          alt="Павел Викторович Алексеев"
          width="160"
          height="160"
          decoding="async"
        />
        <div>
          <h3>${escapeHtml(STUDIO.teacherFull)}</h3>
          <p>Доктор филологических наук, профессор. Основатель, руководитель и ведущий преподаватель студии.</p>
          <ul class="landing-teacher-facts">
            <li>Преподаёт с 2002 года</li>
            <li>Был членом региональной государственной экзаменационной комиссии по проведению ЕГЭ в Республике Алтай</li>
          </ul>
          <p>Открыл студию в 2024 году и ведёт большую часть занятий. Вместе с ним работает команда опытных филологов.</p>
          <p><a href="${escapeHtml(STUDIO.teacherSite)}" target="_blank" rel="noopener noreferrer">Личный сайт</a></p>
        </div>
      </div>
      <div class="landing-teacher-card">
        <img
          class="landing-teacher-photo"
          src="./css/art/alekseeva.webp"
          alt="Асель Адилбековна Алексеева"
          width="160"
          height="160"
          loading="lazy"
          decoding="async"
        />
        <div>
          <h3>Асель Адилбековна Алексеева</h3>
          <p>Учитель русского языка и литературы Лицея №&nbsp;1 г.&nbsp;Горно-Алтайска, первая квалификационная категория.</p>
        </div>
      </div>
    </section>

    <section class="landing-offer" id="about" aria-labelledby="offer-title">
      <p class="eyebrow">Программы</p>
      <h2 id="offer-title">Чему учим</h2>
      <p class="lede">Знаем все типы заданий ВПР, ОГЭ и ЕГЭ по русскому языку, критерии проверки и ошибки, на которых чаще всего теряют баллы. Больше всего времени уделяем письменной части: изложению и сочинению.</p>

      <div class="landing-programs">
        <article class="landing-program" id="program-vpr">
          <p class="landing-program-tag">8 класс</p>
          <h3>ВПР по русскому языку</h3>
          <p class="landing-program-format">Группа до 4 человек или индивидуально</p>
          <ul>
            <li>Все задания проверочной работы: списывание, синтаксический анализ, обособленные члены, работа с текстом</li>
            <li>Основа для ОГЭ: грамматическая основа, причастные и деепричастные обороты, типы предложений</li>
          </ul>
          <p class="landing-program-focus"><strong>Упор на синтаксис и пунктуацию.</strong> Пробелы отсюда потом стоят баллов на ОГЭ — закрываем их заранее.</p>
          <p class="landing-program-check"><a href="#/check?g=8">Проверить свои знания перед ВПР — 10 вопросов, 5–7 минут →</a></p>
        </article>

        <article class="landing-program" id="program-oge">
          <p class="landing-program-tag">9 класс</p>
          <h3>ОГЭ по русскому языку</h3>
          <p class="landing-program-format">Группа до 4 человек или индивидуально</p>
          <ul>
            <li>Все задания экзамена: изложение, тестовая часть, сочинение</li>
            <li>Итоговое собеседование в феврале (допуск к ОГЭ)</li>
          </ul>
          <p class="landing-program-focus"><strong>Упор на изложение и сочинение.</strong> Учимся выделять микротемы и сжимать текст, строить рассуждение и подбирать примеры из текста.</p>
          <p class="landing-program-check"><a href="#/check?g=9">Проверить свои знания перед ОГЭ — 10 вопросов, 5–7 минут →</a></p>
        </article>

        <article class="landing-program" id="program-ege">
          <p class="landing-program-tag">10–11 класс</p>
          <h3>ЕГЭ по русскому языку</h3>
          <p class="landing-program-format">Группа до 4 человек или индивидуально</p>
          <ul>
            <li>Все 27 заданий экзамена: тестовая часть 1–26 (орфография, пунктуация, нормы, работа с текстом) и сочинение, задание 27</li>
            <li>Итоговое сочинение в декабре (допуск к ЕГЭ)</li>
          </ul>
          <p class="landing-program-focus"><strong>Упор на сочинение (задание 27).</strong> Формулируем проблему и позицию автора, пишем комментарий с примерами, обосновываем своё мнение. Каждую работу разбираем по критериям.</p>
          <p class="landing-program-check"><a href="#/check?g=11">Проверить свои знания перед ЕГЭ — 10 вопросов, 5–7 минут →</a></p>
        </article>

        <article class="landing-program">
          <p class="landing-program-tag">8–11 класс</p>
          <h3>Литература</h3>
          <p class="landing-program-format">Только индивидуально</p>
          <ul>
            <li>Чтение и разбор произведений школьной программы</li>
            <li>Подготовка к ОГЭ и ЕГЭ по литературе</li>
          </ul>
          <p class="landing-program-focus"><strong>Сочинение своими словами.</strong> Учимся формулировать тезис, подбирать аргументы из текста и точно пользоваться терминами.</p>
        </article>
      </div>

      <p class="landing-source">Задания берём из открытого банка ФИПИ. Для трудных тем делаем свои тренажёры. Занятия очно в Горно-Алтайске или онлайн.</p>
    </section>

    <section class="landing-prices" id="prices" aria-labelledby="prices-title">
      <p class="eyebrow">Стоимость</p>
      <h2 id="prices-title">Сколько стоят занятия</h2>
      <div class="landing-price-grid">
        <article class="landing-price card">
          <p class="landing-program-tag">Индивидуально</p>
          <p class="landing-price-sum">от 1000 ₽ <span>в час</span></p>
          <p class="muted">Программа под ученика: свой темп и упор на слабые места.</p>
        </article>
        <article class="landing-price card">
          <p class="landing-program-tag">В группе до четырёх</p>
          <p class="landing-price-sum">от 6000 ₽ <span>за 8 часов в месяц</span></p>
          <p class="muted"><strong>Идёт набор в группы.</strong> Подберём группу по классу и экзамену.</p>
        </article>
      </div>
      <p class="actions"><a class="btn btn-lg" href="#apply">Записаться</a> <a class="btn btn-lg secondary" href="#/check">Проверить себя перед экзаменом</a></p>
    </section>

    <section class="landing-reviews" id="reviews" aria-labelledby="reviews-title">
      <p class="eyebrow">Отзывы</p>
      <h2 id="reviews-title">Что говорят родители</h2>
      <a class="landing-rating card" href="https://2gis.ru/gornoaltaysk/firm/70000001093540016/tab/reviews" target="_blank" rel="noopener noreferrer">
        <span class="landing-rating-score">5,0 <span aria-hidden="true">★★★★★</span></span>
        <span><strong>Оценка студии на 2ГИС</strong><span class="muted">7 оценок · 5 отзывов родителей</span></span>
        <span class="landing-rating-go">Читать отзывы →</span>
      </a>
    </section>

    <section class="landing-learn" id="learn" aria-labelledby="learn-title">
      <p class="eyebrow">На сайте</p>
      <h2 id="learn-title">Материалы для занятий</h2>
      <p class="lede">Правила, тренажёры и задания ВПР, ОГЭ и ЕГЭ — работаем с ними на уроках, заниматься можно и дома.</p>
      ${continueHtml(true)}

      <div class="landing-learn-subjects">
        <article class="landing-learn-subject">
          <header class="landing-learn-subject-head">
            <p class="landing-learn-label">Русский язык</p>
            <p class="landing-learn-subject-note">ВПР, ОГЭ и ЕГЭ</p>
          </header>
          <div class="landing-learn-links landing-learn-links-ru">
            <a href="#/ege"><strong>ЕГЭ</strong><span>Задания 1–27</span></a>
            <a href="#/oge"><strong>ОГЭ</strong><span>Задания 1–13 · ${ogeTrainers} тренажёра</span></a>
            <a href="#/vpr"><strong>ВПР, 8 класс</strong><span>Задания 1–12</span></a>
            <a href="#/rules"><strong>Правила</strong><span>${ruleCount} ${ruleWord(ruleCount)}</span></a>
          </div>
        </article>
        <article class="landing-learn-subject">
          <header class="landing-learn-subject-head">
            <p class="landing-learn-label">Литература</p>
            <p class="landing-learn-subject-note">ЕГЭ и ОГЭ</p>
          </header>
          <div class="landing-learn-links landing-learn-links-lit">
            <a href="#/literature"><strong>Задания 1–11</strong><span>Фрагменты, ответы, пояснения</span></a>
            <a href="#/literature/terms"><strong>Словарь терминов</strong><span>Поиск и тренажёр</span></a>
            <a href="#/literature/oge"><strong>ОГЭ</strong><span>Задания 1–5 с проверкой преподавателя</span></a>
          </div>
        </article>
      </div>
    </section>

    <section class="landing-faq" id="faq" aria-labelledby="faq-title">
      <p class="eyebrow">Вопросы</p>
      <h2 id="faq-title">Частые вопросы</h2>
      <div class="landing-faq-list">
        <details class="landing-faq-item" open>
          <summary>Сколько стоят занятия?</summary>
          <p>Индивидуально — от 1000 ₽ в час. В группе до четырёх человек — от 6000 ₽ за 8 часов в месяц. Точная стоимость зависит от формата и программы. Доступ к <a href="#platform">учебной платформе студии</a> входит в стоимость.</p>
        </details>
        <details class="landing-faq-item">
          <summary>Как проходят занятия онлайн?</summary>
          <p>По видеосвязи в согласованное время, с теми же заданиями и проверкой работ, что и очно. Ссылку присылаем после записи. Задания, разборы и проверка идут через платформу студии: ученик решает прямо на сайте, а преподаватель сразу видит его ошибки. Сочинение можно набрать на сайте или прислать фото тетради — проверенная работа с пометками вернётся в личный кабинет.</p>
        </details>
        <details class="landing-faq-item">
          <summary>Когда лучше начинать готовиться?</summary>
          <p>Спокойнее всего — с начала учебного года: хватит времени и на правила, и на письменную часть. Если до экзамена осталось меньше, составим план под оставшееся время.</p>
        </details>
        <details class="landing-faq-item">
          <summary>Как узнать о прогрессе ребёнка?</summary>
          <p>У каждого ученика есть личный кабинет на сайте: задания от преподавателя, тренировки, прогресс по каждому номеру экзамена, результаты пробных экзаменов и проверенные работы с пометками. Родитель может посмотреть всё это вместе с ребёнком, а о результатах всегда можно спросить преподавателя.</p>
        </details>
        <details class="landing-faq-item">
          <summary>Нужно ли что-то устанавливать?</summary>
          <p>Нет. Платформа работает в браузере на компьютере, планшете и телефоне. Напоминания о заданиях можно получать в Telegram — по желанию.</p>
        </details>
        <details class="landing-faq-item">
          <summary>Сколько действует доступ к платформе?</summary>
          <p>Весь учебный год, до 31 августа, пока ученик занимается в студии. Доступ входит в стоимость занятий.</p>
        </details>
        <details class="landing-faq-item">
          <summary>Можно ли пользоваться платформой без занятий?</summary>
          <p>Нет: платформа сделана для учеников студии и работает в паре с уроками — преподаватель задаёт работу, проверяет сочинения и разбирает ошибки. Самостоятельно можно пройти бесплатную <a href="#/check">проверку из 10 вопросов перед экзаменом</a>.</p>
        </details>
        <details class="landing-faq-item">
          <summary>С чего начать?</summary>
          <p>Пройдите короткий тест <a href="#/check">«Проверь себя перед экзаменом»</a> и оставьте заявку — перезвоним в течение дня и договоримся о времени и формате.</p>
        </details>
      </div>
    </section>

    <section class="landing-apply" id="apply" aria-labelledby="apply-title">
      <div class="landing-apply-intro">
        <p class="eyebrow">Запись</p>
        <h2 id="apply-title">Записаться</h2>
        <p class="lede">Оставьте заявку — перезвоним в течение дня и договоримся о времени и формате.</p>
        ${contactsLine()}
      </div>
      <form class="apply-form" id="apply-form" novalidate>
        <div class="apply-row">
          <label class="apply-field">
            <span>Имя ученика или родителя</span>
            <input class="search apply-input" name="name" required autocomplete="name" placeholder="Как к вам обращаться" />
          </label>
          <label class="apply-field">
            <span>Телефон</span>
            <input class="search apply-input" name="phone" type="tel" required autocomplete="tel" placeholder="+7 …" />
          </label>
        </div>

        <div class="apply-row">
          <label class="apply-field">
            <span>Класс</span>
            <select class="search apply-input" name="grade" required>
              <option value="">Выберите</option>
              <option>8</option><option>9</option><option>10</option><option>11</option>
            </select>
          </label>
          <label class="apply-field">
            <span>Предмет</span>
            <select class="search apply-input" name="subject" required>
              <option value="">Выберите</option>
              <option>Русский язык</option>
              <option>Литература</option>
              <option>Русский язык и литература</option>
            </select>
          </label>
        </div>

        <div class="apply-row">
          <label class="apply-field">
            <span>Цель</span>
            <select class="search apply-input" name="goal" required>
              <option value="">Выберите</option>
              <option>ВПР</option>
              <option>ОГЭ</option>
              <option>ЕГЭ</option>
              <option>Подтянуть школьную программу</option>
              <option>Другое</option>
            </select>
          </label>
          <fieldset class="apply-field apply-fieldset">
            <legend>Где удобнее</legend>
            <label class="apply-check"><input type="radio" name="place" value="Очно в студии" required /> Очно</label>
            <label class="apply-check"><input type="radio" name="place" value="Онлайн" /> Онлайн</label>
            <label class="apply-check"><input type="radio" name="place" value="Пока не знаю" /> Пока не знаю</label>
          </fieldset>
        </div>

        <fieldset class="apply-field apply-fieldset">
          <legend>С кем заниматься</legend>
          <label class="apply-check"><input type="radio" name="mode" value="Индивидуально" required /> Один на один</label>
          <label class="apply-check"><input type="radio" name="mode" value="В группе до 4 человек" /> В группе (до 4)</label>
          <label class="apply-check"><input type="radio" name="mode" value="Посоветуйте" /> Посоветуйте</label>
        </fieldset>

        <label class="apply-field">
          <span>Комментарий <span class="muted">(необязательно)</span></span>
          <textarea class="search apply-input apply-textarea" name="note" rows="3" placeholder="Например, удобные дни и время"></textarea>
        </label>

        <label class="apply-consent">
          <input type="checkbox" name="consent" required />
          <span>Даю <a href="#/consent" target="_blank" rel="noopener">согласие на обработку персональных данных</a>. Если ученику нет 14 лет, согласие даёт родитель. <a href="#/privacy" target="_blank" rel="noopener">Политика конфиденциальности</a></span>
        </label>

        <div class="apply-send" role="group" aria-label="Отправить заявку">
          <p class="apply-send-label">Отправить заявку</p>
          <div class="landing-cta home-actions apply-actions apply-channel-grid">
            <button type="submit" class="btn btn-lg msg-btn" name="channel" value="telegram">${iconTelegram()} Отправить в Telegram</button>
            <button type="submit" class="btn btn-lg secondary msg-btn" name="channel" value="whatsapp">${iconWhatsApp()} Отправить в WhatsApp</button>
          </div>
          <p class="muted apply-hint">Откроется чат с уже заполненной заявкой — останется нажать «Отправить» в мессенджере.</p>
        </div>
        <p class="apply-status" id="apply-status" role="status" hidden></p>
      </form>
    </section>

    <section class="landing-contact" id="contact" aria-labelledby="contact-title">
      <div>
        <p class="eyebrow">Контакты</p>
        <h2 id="contact-title">${escapeHtml(STUDIO.city)}</h2>
        <p class="lede">${escapeHtml(STUDIO.address)} · ${escapeHtml(STUDIO.addressHint)}</p>
        ${contactsBlock("", { mail: false })}
        <p class="muted landing-contact-mail">
          <a href="mailto:${escapeHtml(STUDIO.applyEmail)}">${escapeHtml(STUDIO.applyEmail)}</a>
        </p>
        <p class="landing-contact-map">
          <a href="${escapeHtml(STUDIO.mapUrl)}" target="_blank" rel="noopener noreferrer">Как добраться (2ГИС)</a>
        </p>
      </div>
    </section>
  `;
}

export function thanksPage() {
  let channel = "telegram";
  try {
    channel = sessionStorage.getItem("applyChannel") || "telegram";
  } catch {
    /* ignore */
  }
  const tg = studioTelegram();
  const wa = studioWhatsApp();
  const viaWa = channel === "whatsapp";
  const messenger = viaWa
    ? `${iconWhatsApp()} <a href="${escapeHtml(wa.url)}" target="_blank" rel="noopener noreferrer">WhatsApp</a>`
    : `${iconTelegram()} <a href="${escapeHtml(tg.url)}" target="_blank" rel="noopener noreferrer">Telegram (${escapeHtml(tg.handle)})</a>`;
  const alt = viaWa
    ? `${iconTelegram("msg-icon msg-icon-tg msg-icon-inline")} <a href="${escapeHtml(tg.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(tg.handle)}</a>`
    : `${iconWhatsApp("msg-icon msg-icon-wa msg-icon-inline")} <a href="${escapeHtml(wa.url)}" target="_blank" rel="noopener noreferrer">WhatsApp</a>`;
  return `
    <p class="eyebrow">Заявка</p>
    <h1>Спасибо, заявка почти отправлена</h1>
    <p class="lede thanks-lede">Откройте ${messenger} и нажмите «Отправить» в чате — текст заявки уже подставлен. Если чат не открылся, напишите в ${alt} или позвоните.</p>
    <div class="home-actions">
      <a class="btn btn-lg" href="#/">На главную</a>
      <a class="btn btn-lg secondary" href="#/ege">К заданиям ЕГЭ</a>
    </div>
  `;
}

export function ogePage() {
  return `<div class="lit-page" id="oge-root"><p class="lede muted">Загружаем задания…</p></div>`;
}

export function literaturePage() {
  return `<div class="lit-page" id="lit-root"><p class="lede muted">Загружаем задания…</p></div>`;
}

export function rulesIndex(content, sectionId = "", q = "") {
  const query = q.trim().toLowerCase();
  const sections = sectionId ? content.sections.filter((s) => s.id === sectionId) : content.sections;
  const filters = `
    <div class="filter-bar">
      <a class="pill ${!sectionId ? "active" : ""}" href="#/rules">Все</a>
      ${content.sections
        .map(
          (s) =>
            `<a class="pill ${sectionId === s.id ? "active" : ""}" href="#/rules/${s.id}">${escapeHtml(s.title)}</a>`
        )
        .join("")}
    </div>
    <input class="search" id="rule-search" placeholder="Найти правило или пример…" value="${escapeHtml(q)}" />
  `;

  const chapters = sections
    .map((section) => {
      const ch = section.chapters
        .map((chapter, ci) => {
          const all = chapter.rules;
          const rules = all.filter((r) => ruleMatches(r, query));
          if (query && !rules.length) return "";
          if (!all.length && query) return "";
          const open = query || (ci === 0 && section === sections[0]);
          return `
            <details class="card chapter" data-chapter="${chapter.id}" ${open ? "open" : ""}>
              <summary><span>${escapeHtml(chapter.roman ? chapter.roman + ". " : "")}${escapeHtml(chapter.title)}</span><span class="muted">${rules.length || "скоро"}</span></summary>
              ${
                rules.length
                  ? rules
                      .map(
                        (r) => `
                <a class="rule-row" href="#/rule/${encodeURIComponent(r.slug || r.id)}">
                  <span>${escapeHtml(r.title)}</span>
                  <small>${r.rosenthal?.paragraph ? "§ " + r.rosenthal.paragraph : ""}</small>
                </a>`
                      )
                      .join("")
                  : `<div class="rule-row"><span class="muted">Этот блок ещё наполняется.</span></div>`
              }
            </details>`;
        })
        .join("");
      return ch
        ? `<h2>${escapeHtml(section.title)}</h2>${section.status !== "ready" ? `<p class="muted">${escapeHtml(section.lead)}</p>` : ""}${ch}`
        : "";
    })
    .join("");

  return `
    <p class="crumbs"><a href="#/">← Студия</a></p>
    <p class="eyebrow">Русский язык</p>
    <h1>Правила</h1>
    <p class="lede">Орфография, пунктуация, стилистика. Откройте главу, затем карточку.</p>
    ${filters}
    ${chapters || `<div class="empty">Ничего не найдено.</div>`}
  `;
}

export function rulePage(rule, neighbors = {}) {
  if (!rule) {
    return `<div class="empty">Правило не найдено. <a href="#/rules">Ко всем правилам</a></div>`;
  }
  const hasPractice = (neighbors.exerciseCount || 0) > 0;
  const tocItems = (rule.theory || [])
    .map((b, i) => ({ heading: b.heading, i }))
    .filter((b) => b.heading);
  const toc =
    tocItems.length >= 4
      ? `<nav class="rule-toc" aria-label="Содержание карточки">${tocItems
          .map((b) => `<a href="#t-${b.i}">${escapeHtml(plainText(b.heading))}</a>`)
          .join("")}</nav>`
      : "";
  return `
    <div class="crumbs">
      <a href="#/rules">Правила</a>
      <span>/</span>
      <a href="#/rules/${rule.section.id}">${escapeHtml(rule.section.title)}</a>
      <span>/</span>
      <span>${escapeHtml(rule.title)}</span>
    </div>
    <article class="rule-article">
      <div class="print-sheet-header" aria-hidden="true">
        <span class="print-logo-mark">Л</span>
        <div class="print-logo-text">
          <strong>Студия Лексикон</strong>
          <span>Орфография · пунктуация · стилистика</span>
        </div>
      </div>
      <p class="kicker">${escapeHtml(rule.chapter.title)}${rule.rosenthal?.paragraph ? " · § " + rule.rosenthal.paragraph : ""}</p>
      <h1>${escapeHtml(rule.title)}</h1>
      <div class="summary-box">${mark(rule.summary)}</div>
      ${legend(rule.section?.id)}
      ${toc}
      ${renderTheory(rule)}
      ${
        rule.exceptions?.length
          ? `<div class="exceptions"><strong>Исключения.</strong> ${rule.exceptions.map((x) => mark(x)).join("; ")}</div>`
          : ""
      }
      ${
        rule.typicalMistakes?.length
          ? `<div class="mistakes"><strong>Типичные ошибки.</strong> ${rule.typicalMistakes.map((x) => mark(x)).join("; ")}</div>`
          : ""
      }
      <div class="actions">
        <button type="button" class="btn secondary" id="rule-print" title="Откроет диалог печати — можно сохранить как PDF">Распечатать</button>
        ${
          hasPractice
            ? `<a class="btn" href="#/practice/${encodeURIComponent(rule.slug || rule.id)}">Закрепить заданиями</a>`
            : ""
        }
      </div>
      <div class="pager">
        ${
          neighbors.prev
            ? `<a href="#/rule/${encodeURIComponent(neighbors.prev.slug || neighbors.prev.id)}">← ${escapeHtml(neighbors.prev.title)}</a>`
            : "<span></span>"
        }
        ${
          neighbors.next
            ? `<a href="#/rule/${encodeURIComponent(neighbors.next.slug || neighbors.next.id)}">${escapeHtml(neighbors.next.title)} →</a>`
            : "<span></span>"
        }
      </div>
    </article>
    <section id="rule-quiz" class="rule-quiz-host" data-chapter="${escapeHtml(rule.chapter.id)}" data-chapter-title="${escapeHtml(rule.chapter.title)}"></section>
  `;
}

export function practiceIndex(content, filterId = "") {
  const rules = content.sections.flatMap((s) => s.chapters.flatMap((c) => c.rules.map((r) => ({ ...r, section: s }))));
  const list = content.exercises.filter((ex) => {
    if (!filterId) return true;
    return ex.ruleId === filterId || (ex.ruleIds || []).includes(filterId) || ex.section === filterId;
  });
  const ruleMap = Object.fromEntries(rules.map((r) => [r.id, r]));
  return `
    <p class="eyebrow">Тренировка</p>
    <h1>Задания</h1>
    <p class="lede">Можно идти отдельно от теории: выберите раздел и решайте тесты и списывание. Тренажёр ЕГЭ (задания 1–27) — отдельным пунктом.</p>
    <div class="filter-bar">
      <a class="pill ${!filterId ? "active" : ""}" href="#/practice">Все</a>
      ${content.sections.map((s) => `<a class="pill ${filterId === s.id ? "active" : ""}" href="#/practice/${s.id}">${escapeHtml(s.title)}</a>`).join("")}
      <a class="pill" href="#/ege">ЕГЭ</a>
    </div>
    <div class="grid-2">
      <div>
        ${
          list
            .map((ex) => {
              const rule = ruleMap[ex.ruleId];
              return `
              <a class="card" href="#/exercise/${encodeURIComponent(ex.id)}" style="margin-bottom:12px">
                <div class="kicker">${ex.type === "copy" ? "Списывание" : ex.type === "insert" ? "Вставить букву" : "Тест"}</div>
                <h3>${escapeHtml(ex.title)}</h3>
                <p>${escapeHtml(rule?.title || ex.prompt || "")}</p>
              </a>`;
            })
            .join("") || `<div class="empty">Заданий в этом разделе пока нет.</div>`
        }
      </div>
      <div class="card class-only">
        <h3>На занятии</h3>
        <p>Откройте задание на проекторе или скиньте ссылку в чат. Дома ученик проходит тот же вариант — без регистрации.</p>
      </div>
    </div>
  `;
}

export function egePage() {
  return `<div class="lit-page" id="rus-root"><p class="lede muted">Загружаем задания…</p></div>`;
}
