export const SITE = {
  title: "Студия Лексикон",
  subtitle: "Русский язык и литература",
  githubUser: "pavelaleks",
  repo: "studiya-leksikon",
};

export const BASE = (() => {
  const parts = location.pathname.split("/").filter(Boolean);
  if (parts[0] === SITE.repo) return `/${SITE.repo}/`;
  return "./";
})();

/** Сколько правил в справочнике (для главной). При публикации tools/build.mjs подставляет точное число. */
export const RULE_COUNT = 214;

/** Настройки студии для лендинга и заявок. */
export const STUDIO = {
  name: "Студия Лексикон",
  city: "Горно-Алтайск",
  address: "пр. Коммунистический, 47",
  addressHint: "вход со стороны ул. Головина",
  mapUrl: "https://go.2gis.com/lknNX",
  teacher: "П. В. Алексеев",
  teacherFull: "Павел Викторович Алексеев",
  teacherTitle: "доктор филологических наук, профессор",
  teacherSite: "https://palekseev.ru/",
  applyEmail: "pavel.alekseev.gasu@gmail.com",
  telegram: "terminus12",
  /** WhatsApp: тот же номер, что и телефон. */
  whatsapp: "79139985310",
  /** Части номера — собираются только по клику «Позвонить». */
  phoneParts: ["+7", "913", "998", "53", "10"],
  /** Страница «спасибо» после заявки. */
  applyThanksUrl: "https://lexicon-school.ru/#/thanks",
  /** Тренажёры ОГЭ: JSON в js/trainers-data/, маршрут #/trainer/:slug */
  trainers: [
    {
      slug: "osnova",
      title: "Рентген предложения",
      blurb: "Учимся находить основу и различать виды сказуемого: 8 ступеней от простого к сложному",
      tag: "Начни отсюда",
    },
    {
      slug: "trenazher-osnova-leksikon",
      title: "Задание 2: грамматическая основа",
      blurb: "Как на экзамене: пять вариантов ответа · 80 заданий",
      tag: "Синтаксис",
    },
    {
      slug: "odnosostavnye",
      title: "Кто это сделал?",
      blurb: "Односоставные предложения: определяем тип по деятелю · 8 ступеней",
      tag: "К заданию 3",
    },
    {
      slug: "znaki",
      title: "Почему здесь знак?",
      blurb: "Ставим знак и называем причину: запятые, двоеточие, тире, кавычки · 8 ступеней",
      tag: "К заданиям 4 и 5",
    },
    {
      slug: "skhemy",
      title: "Чертёж предложения",
      blurb: "Схемы сложных предложений: союзы, бессоюзная связь, причастные и деепричастные обороты · 8 ступеней",
      tag: "К заданиям 3, 4 и 5",
    },
    {
      slug: "trenazher-n-nn-leksikon",
      title: "Н и НН",
      blurb: "В прилагательных, причастиях и наречиях · 174 задания",
      tag: "Орфография",
    },
    {
      slug: "trenazher-oborotov-leksikon",
      title: "Причастные и деепричастные обороты",
      blurb: "Запятые при оборотах · 75 заданий",
      tag: "Пунктуация",
    },
  ],
};

export function studioPhone() {
  const parts = STUDIO.phoneParts || [];
  let digits = parts.join("").replace(/\D/g, "");
  if (digits.startsWith("8")) digits = "7" + digits.slice(1);
  if (!digits.startsWith("7")) digits = "7" + digits;
  const local = digits.slice(1);
  const display = `+7 ${local.slice(0, 3)} ${local.slice(3, 6)}-${local.slice(6, 8)}-${local.slice(8)}`;
  return { display, tel: `+${digits}`, digits };
}

export function studioWhatsApp() {
  let digits = String(STUDIO.whatsapp || studioPhone().digits || "").replace(/\D/g, "");
  if (digits.startsWith("8")) digits = "7" + digits.slice(1);
  if (digits && !digits.startsWith("7")) digits = "7" + digits;
  const local = digits.slice(1);
  const display = digits
    ? `+7 ${local.slice(0, 3)} ${local.slice(3, 6)}-${local.slice(6, 8)}-${local.slice(8)}`
    : "";
  return {
    digits,
    display,
    url: digits ? `https://wa.me/${digits}` : "",
  };
}

export function studioTelegram() {
  const nick = String(STUDIO.telegram || "").replace(/^@/, "");
  return {
    nick,
    handle: nick ? `@${nick}` : "",
    url: nick ? `https://t.me/${nick}` : "",
  };
}
