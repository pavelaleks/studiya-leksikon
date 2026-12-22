// «Подключить Telegram»: ссылка t.me/<бот>?start=<код> привязывает чат к аккаунту.
// Блок появляется, только когда бот настроен (app_settings.tg_bot).
import { escapeHtml } from "./ui.js";
import { iconTelegram } from "./icons.js";
import { supa } from "./supa.js";

export const tgSlotHtml = () => `<section class="me-section tg-block" id="tg-block" hidden></section>`;

export async function mountTg(host, role = "student") {
  const slot = host.querySelector("#tg-block");
  if (!slot) return;
  const [{ data: bot }, { data: me }] = await Promise.all([
    supa.from("app_settings").select("value").eq("key", "tg_bot").maybeSingle(),
    supa.from("me").select("tg_linked").maybeSingle(),
  ]);
  if (!bot?.value || !me) return;
  const what =
    role === "teacher"
      ? "новые работы на проверку, заявки и запросы на курсы"
      : "новые занятия и письменные работы, напоминания о занятиях по расписанию и о сроках, проверенные работы, вечернее напоминание о серии";
  if (me.tg_linked) {
    slot.innerHTML = `
      <h2>Уведомления в Telegram</h2>
      <div class="tg-card card">
        <p><strong>✓ Подключено.</strong> <span class="muted">Приходят: ${what}.</span></p>
        <p class="actions"><button class="btn secondary" type="button" data-tg-off>Отключить</button></p>
      </div>`;
    slot.querySelector("[data-tg-off]").addEventListener("click", async () => {
      await supa.rpc("tg_unlink");
      slot.hidden = true;
      mountTg(host, role);
    });
  } else {
    const { data: code } = await supa.rpc("tg_link");
    if (!code) return;
    const href = `https://t.me/${encodeURIComponent(bot.value)}?start=${encodeURIComponent(code)}`;
    slot.innerHTML = `
      <h2>Уведомления в Telegram</h2>
      <div class="tg-card card">
        <p class="muted">Бот @${escapeHtml(bot.value)} пришлёт: ${what}. Нажмите кнопку, в Telegram — «Запустить».</p>
        <p class="actions"><a class="btn" href="${href}" target="_blank" rel="noopener" data-tg-on>Подключить Telegram</a>
        <button class="btn secondary" type="button" data-tg-check hidden>Я подключил</button></p>
      </div>`;
    slot.querySelector("[data-tg-on]").addEventListener("click", () => {
      slot.querySelector("[data-tg-check]").hidden = false;
    });
    slot.querySelector("[data-tg-check]").addEventListener("click", () => mountTg(host, role));
  }
  slot.hidden = false;
}

/* ---------- Главная ученика: карточка, пока Telegram не подключён ---------- */

/** Ссылка на бота, если ученик ещё не подключился; null — подключён, бот не настроен или нет связи. */
export async function tgInvite() {
  try {
    const [{ data: bot }, { data: me }] = await Promise.all([
      supa.from("app_settings").select("value").eq("key", "tg_bot").maybeSingle(),
      supa.from("me").select("tg_linked").maybeSingle(),
    ]);
    if (!bot?.value || !me || me.tg_linked) return null;
    const { data: code } = await supa.rpc("tg_link");
    return code ? `https://t.me/${encodeURIComponent(bot.value)}?start=${encodeURIComponent(code)}` : null;
  } catch {
    return null;
  }
}

export function tgHomeHtml(href) {
  if (!href) return "";
  return `
    <section class="tg-home" id="tg-home" aria-label="Подключить Telegram">
      <span class="tg-home-text">
        <strong>Подключи Telegram, чтобы ничего не пропустить</strong>
        <span id="tg-home-note" role="status">Бот напишет о новом занятии, сроке сдачи и проверенной работе. Нажми кнопку, а в Telegram — «Запустить».</span>
      </span>
      <a class="btn msg-btn" href="${escapeHtml(href)}" target="_blank" rel="noopener" data-tg-go>${iconTelegram()} Подключить Telegram</a>
    </section>`;
}

/** Ученик вернулся из Telegram — сами проверяем, получилось ли, и убираем карточку. */
export function bindTgHome(host) {
  const box = host.querySelector("#tg-home");
  if (!box) return;
  const note = box.querySelector("#tg-home-note");
  let busy = false;
  const check = async () => {
    if (!box.isConnected) {
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
      return;
    }
    if (busy || document.hidden) return;
    busy = true;
    try {
      // бот отвечает не мгновенно — несколько попыток
      for (let i = 0; i < 5 && box.isConnected; i += 1) {
        const { data } = await supa.from("me").select("tg_linked").maybeSingle();
        if (data?.tg_linked) {
          document.removeEventListener("visibilitychange", check);
          window.removeEventListener("focus", check);
          box.classList.add("is-ok");
          box.innerHTML = `<span class="tg-home-text" role="status"><strong>✓ Telegram подключён</strong><span>Теперь о занятиях, сроках и проверенных работах напишет бот.</span></span>`;
          setTimeout(() => box.remove(), 8000);
          return;
        }
        await new Promise((r) => setTimeout(r, 2000));
      }
      note.textContent = "Пока не подключилось. Открой бота ещё раз и нажми в Telegram «Запустить» (или «Start»).";
    } catch {
      /* нет связи — карточка остаётся */
    } finally {
      busy = false;
    }
  };
  box.querySelector("[data-tg-go]").addEventListener("click", () => {
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
  });
}
