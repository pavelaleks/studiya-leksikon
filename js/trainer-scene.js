// Сцена тренажёров: предложение из живых слов-плиток, «проявление снимка», нити-вопросы, полёт слова и перетаскивание.
// Здесь нет правил русского языка — только то, что двигается. Правила и ход шага — в самом тренажёре (osnova.js).
import { escapeHtml } from "./ui.js";

export const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const buzz = (p) => {
  try {
    navigator.vibrate?.(p);
  } catch {}
};
const SVG = "http://www.w3.org/2000/svg";

/** Предложение плитками. truth — с готовым разбором (слой снимка), иначе слова — кнопки. */
function lineHtml(tokens, { truth = false, tap = true } = {}) {
  return tokens
    .map((t) => {
      if (t.zero) return truth ? `<span class="rx-zero"><b>∅</b></span>` : "";
      if (t.dash) return `<span class="rx-dash">—</span>`;
      const role = truth && t.role ? `is-${t.role === "a" ? "p" : t.role}` : "";
      const w = truth || !tap ? `<span class="rx-w ${role}">${escapeHtml(t.w)}</span>` : `<button type="button" class="rx-w" data-i="${t.i}">${escapeHtml(t.w)}</button>`;
      return `<span class="rx-tok">${escapeHtml(t.pre)}${w}${t.post ? `<i class="rx-post">${escapeHtml(t.post)}</i>` : ""}</span>`;
    })
    .join(" ");
}

/** Экран со словами; возвращает управление им. */
export function film(tokens, { tap = true } = {}) {
  const el = document.createElement("div");
  el.className = "rx-film";
  el.innerHTML = `<div class="rx-line">${lineHtml(tokens, { tap })}</div>
    <div class="rx-line rx-truth" aria-hidden="true">${lineHtml(tokens, { truth: true })}</div>
    <svg class="rx-arcs" aria-hidden="true"></svg><i class="rx-scan"></i>`;
  const arcs = el.querySelector(".rx-arcs");
  const word = (i) => el.querySelector(`button[data-i="${i}"]`);
  const box = (n) => {
    const a = n.getBoundingClientRect();
    const b = el.getBoundingClientRect();
    return { l: a.left - b.left, r: a.right - b.left, t: a.top - b.top, b: a.bottom - b.top, x: a.left - b.left + a.width / 2, y: a.top - b.top + a.height / 2 };
  };
  const curve = (a, b) => {
    if (Math.abs(a.y - b.y) < 12) {
      const top = Math.min(a.t, b.t) + 3;
      const h = Math.min(30, 14 + Math.abs(a.x - b.x) / 12);
      return `M${a.x} ${top} C${a.x} ${top - h} ${b.x} ${top - h} ${b.x} ${top}`;
    }
    const down = b.y > a.y;
    const y1 = down ? a.b - 4 : a.t + 3;
    const y2 = down ? b.t + 3 : b.b - 4;
    const m = (y1 + y2) / 2;
    return `M${a.x} ${y1} C${a.x} ${m} ${b.x} ${m} ${b.x} ${y2}`;
  };
  const links = [];
  const path = (cls) => {
    const p = document.createElementNS(SVG, "path");
    p.setAttribute("class", cls);
    arcs.append(p);
    return p;
  };
  const redraw = () => links.forEach((l) => l.p.setAttribute("d", curve(box(l.a), box(l.b))));
  new ResizeObserver(redraw).observe(el);

  return {
    el,
    word,
    /** Нить от слова к слову; остаётся на месте. */
    link(i, j) {
      const p = path("rx-arc");
      links.push({ a: word(i), b: word(j), p });
      redraw();
      const n = p.getTotalLength();
      if (!calm()) p.animate([{ strokeDasharray: `${n}`, strokeDashoffset: n }, { strokeDasharray: `${n}`, strokeDashoffset: 0 }], { duration: 380, easing: "ease-out" });
    },
    /** Потянуть нить от слова from; onDrop(i) — над каким словом отпустили. Возвращает отмену. */
    pull(from, onDrop) {
      const src = word(from);
      src.classList.add("is-src");
      let p = null;
      let over = null;
      const at = (e) => document.elementFromPoint(e.clientX, e.clientY)?.closest?.("button.rx-w");
      const down = (e) => {
        if (e.button) return;
        p = path("rx-arc is-live");
        src.setPointerCapture(e.pointerId);
      };
      const move = (e) => {
        if (!p) return;
        const b = el.getBoundingClientRect();
        const x = e.clientX - b.left;
        const y = e.clientY - b.top;
        p.setAttribute("d", curve(box(src), { x, y, t: y, b: y }));
        const w = at(e);
        if (w !== over) {
          over?.classList.remove("is-over");
          over = w && el.contains(w) && w !== src ? w : null;
          over?.classList.add("is-over");
        }
      };
      const up = (e) => {
        if (!p) return;
        p.remove();
        p = null;
        over?.classList.remove("is-over");
        const hit = over;
        over = null;
        if (hit && e.type === "pointerup") onDrop(Number(hit.dataset.i));
      };
      const on = [["pointerdown", down], ["pointermove", move], ["pointerup", up], ["pointercancel", up]];
      on.forEach(([n, f]) => src.addEventListener(n, f));
      return () => {
        src.classList.remove("is-src");
        on.forEach(([n, f]) => src.removeEventListener(n, f));
      };
    },
    shake(i) {
      const w = word(i);
      w.classList.remove("is-no");
      void w.offsetWidth;
      w.classList.add("is-no");
      buzz([20, 40, 20]);
      setTimeout(() => w.classList.remove("is-no"), 700);
    },
    /** Луч проходит по предложению, остаётся только основа. */
    develop() {
      el.querySelectorAll("button.rx-w").forEach((b) => (b.disabled = true));
      el.classList.add("is-dev");
      buzz(15);
    },
  };
}

/** Слово перелетает из предложения на своё место. */
export function fly(from, to) {
  if (calm() || !from || !to) return;
  const a = from.getBoundingClientRect();
  const b = to.getBoundingClientRect();
  const c = from.cloneNode(true);
  c.className = "rx-fly";
  c.removeAttribute("data-i");
  Object.assign(c.style, { left: `${a.left}px`, top: `${a.top}px`, width: `${a.width}px`, height: `${a.height}px`, font: getComputedStyle(from).font });
  document.body.append(c);
  const x = b.left + b.width / 2 - a.left - a.width / 2;
  const y = b.top + b.height / 2 - a.top - a.height / 2;
  to.animate([{ opacity: 0 }, { opacity: 0, offset: 0.85 }, { opacity: 1 }], { duration: 420 });
  const done = () => c.remove();
  c.animate([{ transform: "none" }, { transform: `translate(${x * 0.5}px, ${y * 0.5 - 26}px) scale(1.06) rotate(-2deg)`, offset: 0.5 }, { transform: `translate(${x}px, ${y}px) scale(.82)` }], { duration: 420, easing: "cubic-bezier(.4,.1,.3,1)" }).finished.then(done, done);
}

/** Карточку можно бросить в одну из целей или просто нажать на цель. pick(value, target) вызывается один раз. */
export function dragTo(card, targets, pick) {
  let start = null;
  let hot = null;
  let done = false;
  const end = (t) => {
    if (done) return;
    done = true;
    targets.forEach((x) => (x.disabled = true));
    card.classList.remove("is-drag", "is-grab");
    pick(t.dataset.v, t);
  };
  targets.forEach((t) => (t.onclick = () => end(t)));
  const heat = (t) => {
    if (t === hot) return;
    hot?.classList.remove("is-hot");
    hot = t;
    hot?.classList.add("is-hot");
  };
  const near = (e) =>
    targets.find((t) => {
      const r = t.getBoundingClientRect();
      const c = card.getBoundingClientRect();
      const x = c.left + c.width / 2;
      const inX = (v) => v > r.left - 4 && v < r.right + 4;
      return (inX(e.clientX) && e.clientY > r.top - 24 && e.clientY < r.bottom + 24) || (inX(x) && c.bottom > r.top + 14 && c.top < r.bottom && Math.abs(e.clientX - x) < c.width);
    }) || null;
  card.classList.add("is-grab");
  card.addEventListener("pointerdown", (e) => {
    if (done || e.button) return;
    start = { x: e.clientX, y: e.clientY };
    card.setPointerCapture(e.pointerId);
    card.classList.add("is-drag");
    card.style.transition = "none";
  });
  card.addEventListener("pointermove", (e) => {
    if (!start || done) return;
    const x = e.clientX - start.x;
    card.style.transform = `translate(${x}px, ${e.clientY - start.y}px) rotate(${Math.max(-7, Math.min(7, x / 22))}deg)`;
    heat(near(e));
  });
  const up = (e) => {
    if (!start || done) return;
    start = null;
    const t = e.type === "pointerup" ? hot : null;
    heat(null);
    card.style.transition = "";
    if (t) return end(t);
    card.classList.remove("is-drag");
    card.style.transform = "";
  };
  card.addEventListener("pointerup", up);
  card.addEventListener("pointercancel", up);
}

/** Карточка улетает в цель. */
export function sink(card, target) {
  card.style.transition = "";
  if (calm()) return void (card.style.opacity = 0);
  const a = card.getBoundingClientRect();
  const b = target.getBoundingClientRect();
  const now = card.style.transform || "translate(0,0)";
  const m = now.match(/translate\((-?[\d.]+)(?:px)?, ?(-?[\d.]+)/) || [0, 0, 0];
  const x = Number(m[1]) + b.left + b.width / 2 - a.left - a.width / 2;
  const y = Number(m[2]) + b.top + b.height / 2 - a.top - a.height / 2;
  card.animate([{ transform: now, opacity: 1 }, { transform: `translate(${x}px, ${y}px) scale(.2)`, opacity: 0 }], { duration: 340, easing: "cubic-bezier(.5,0,.8,.5)" });
  Object.assign(card.style, { opacity: 0, transform: "" }); // на своём месте, но невидима: не растягивает экран
}
