/**
 * The arrow over a vector's name, built as LaTeX builds \overrightarrow
 * (Rafael: "a latex arrow instead of a picture"): the math font's own →,
 * the same glyph Desmos's \vec uses, its shaft stretched to the name's
 * width. Desmos draws a thin border and a filled ➤ half the font's size;
 * style.less hides both and draws the glyph twice, head and shaft, set at
 * one height so the browser snaps them to the same pixel row at any size.
 * A CSS rule beside a glyph lands half a pixel off at 13.8px, which showed
 * as a step under the head in the length beneath a row.
 *
 * What CSS cannot know is measured here, from the font actually loaded:
 * the →'s stroke height and the width of its head (in em, set on the root),
 * and each arrow's stretch (--dsm-vr-k, from its name's width). Decided in
 * the mock-up, docs/mockups/expression-rows/, at 4× and 8× close-ups.
 */

let measured: { head: number; shaft: number } | undefined;

/** The → glyph of `family`, measured in its own pixels. */
function measureArrow(family: string) {
  const S = 200;
  const c = document.createElement("canvas");
  c.width = 2 * S;
  c.height = 2 * S;
  const g = c.getContext("2d");
  if (!g) return;
  g.font = `${S}px ${family}`;
  const m = g.measureText("→");
  // A 1em line box: the content area centred in it, as CSS lays it out.
  const top = S / 2 - (m.fontBoundingBoxAscent + m.fontBoundingBoxDescent) / 2;
  g.fillText("→", 0, top + m.fontBoundingBoxAscent);
  const d = g.getImageData(0, 0, 2 * S, 2 * S).data;
  const column = (x: number) => {
    const ys: number[] = [];
    for (let y = 0; y < 2 * S; y++)
      if (d[(y * 2 * S + x) * 4 + 3] > 127) ys.push(y);
    return ys;
  };
  let left = 2 * S;
  let right = 0;
  for (let x = 0; x < 2 * S; x++)
    if (column(x).length) {
      left = Math.min(left, x);
      right = x;
    }
  if (right <= left) return;
  // The shaft is the thin column near the back; the head starts where the
  // columns grow past it.
  const shaft = column(left + Math.round(S * 0.05));
  if (!shaft.length) return;
  let head = left;
  while (head < right && column(head).length <= shaft.length * 1.5) head++;
  const em = (px: number) => `${(px / S).toFixed(4)}em`;
  const root = document.documentElement.style;
  root.setProperty(
    "--dsm-vr-mid",
    em((shaft[0] + shaft[shaft.length - 1] + 1) / 2 - top)
  );
  root.setProperty("--dsm-vr-ink", em(m.width - right - 1));
  root.setProperty("--dsm-vr-head", em(right - head));
  root.setProperty("--dsm-vr-lead", em(left));
  root.setProperty("--dsm-vr-shaft", em(head - left));
  measured = { head: (right - head) / S, shaft: (head - left) / S };
  for (const el of document.querySelectorAll<HTMLElement>(".dcg-mq-overarrow"))
    delete el.dataset.dsmVrWidth;
}

/** Letters with nothing above the x-height: the arrow sits lower. */
const SHORT = /^[acemnorsuvwxz]+$/;

/** Every arrow on the page, fitted to its name. Cheap when nothing changed. */
export function fitArrows() {
  if (!measured && document.fonts.status === "loaded") {
    const any = document.querySelector(".dcg-mq-root-block");
    if (any) measureArrow(getComputedStyle(any).fontFamily);
  }
  const a = measured ?? { head: 0.35, shaft: 0.5 };
  for (const el of document.querySelectorAll<HTMLElement>(
    ".dcg-mq-overarrow"
  )) {
    if (el.dataset.dsmVrShort === undefined) {
      const letters = [...el.querySelectorAll(":scope > var")]
        .map((v) => v.textContent)
        .join("");
      el.dataset.dsmVrShort = String(SHORT.test(letters));
      el.classList.toggle("dsm-vr-short", SHORT.test(letters));
    }
    const w = el.offsetWidth;
    if (!w || el.dataset.dsmVrWidth === String(w)) continue;
    el.dataset.dsmVrWidth = String(w);
    const fs = parseFloat(getComputedStyle(el).fontSize);
    // Back 0.04em in, tip 0.02em from the right, 0.04em under the head.
    const length = w / fs - 0.04 - 0.02 - a.head + 0.04;
    el.style.setProperty("--dsm-vr-k", String(Math.max(length, 0) / a.shaft));
  }
}

const DOTLESS: Record<string, string> = { i: "ı", j: "ȷ" };

const HAT = "ˆ";
const PX = 200;

/** Ink of `text` drawn at (PX, 2PX) in `font`: its box, and where its top is. */
function ink(text: string, font: string) {
  const c = document.createElement("canvas");
  c.width = 4 * PX;
  c.height = 3 * PX;
  const g = c.getContext("2d", { willReadFrequently: true });
  if (!g) return undefined;
  g.font = font;
  g.fillText(text, PX, 2 * PX);
  const d = g.getImageData(0, 0, c.width, c.height).data;
  const filled = (x: number, y: number) => d[(y * c.width + x) * 4 + 3] > 96;
  let top = -1;
  let bottom = -1;
  for (let y = 0; y < c.height && top < 0; y++)
    for (let x = 0; x < c.width; x++)
      if (filled(x, y)) {
        top = y;
        break;
      }
  for (let y = c.height - 1; y >= 0 && bottom < 0; y--)
    for (let x = 0; x < c.width; x++)
      if (filled(x, y)) {
        bottom = y;
        break;
      }
  if (top < 0) return undefined;
  // The box of the letter's body, above the baseline: a tail below (g, p,
  // β) does not move where its hat goes.
  const base = Math.min(bottom, 2 * PX);
  let left = c.width;
  let right = -1;
  for (let y = top; y <= base; y++)
    for (let x = 0; x < c.width; x++)
      if (filled(x, y)) {
        left = Math.min(left, x);
        right = Math.max(right, x);
      }
  const em = (v: number) => v / PX;
  return {
    top: em(top - 2 * PX),
    height: em(base - top),
    centre: em((left + right) / 2 - PX),
  };
}

const FITS = new Map<string, { x: number; y: number } | undefined>();

/**
 * Where the circumflex goes over `text`, in em from where it would stand
 * unmoved: centred over the top of the letter's own ink, which leans right
 * on an italic, and as far above that top as it stands above an x's.
 * Measured from the fonts on the page, as TeX's skew kerning would give it.
 */
function hatFit(
  text: string,
  letterFont: string,
  hatFont: string,
  slant: number
) {
  const key = `${letterFont}|${hatFont}|${slant}|${text}`;
  if (FITS.has(key)) return FITS.get(key);
  const letter = ink(text, letterFont);
  const x = ink("x", letterFont);
  const hat = ink(HAT, hatFont);
  const fit =
    letter && x && hat
      ? {
          // An italic body's middle is half its height below its top, and
          // the slant moves the top that much right of it.
          x: letter.centre + slant * (letter.height / 2) - hat.centre,
          // Taller than an x: a little more air, as TeX's accents have.
          y: letter.top - x.top - (letter.top < x.top - 0.03 ? 0.11 : 0),
        }
      : undefined;
  FITS.set(key, fit);
  return fit;
}

const fontOf = (el: Element, style?: string) => {
  const s = getComputedStyle(el);
  return `${style ?? s.fontStyle} ${s.fontWeight} ${PX}px ${s.fontFamily}`;
};

/**
 * Unit vectors as LaTeX writes them, \hat{\imath}: a small circumflex over a
 * dotless ı or ȷ (Rafael, 2026-12-08: "actual latex, just like the arrow").
 * Desmos stretches a wide ^ over the dotted letter. The letter is swapped in
 * the page only: what the row holds, and copies, is still \hat{i}. Desmos's
 * ^ is hidden by style.less, which draws the circumflex where hatFit says,
 * for every Latin and Greek letter, capital or small.
 */
export function fitHats() {
  if (document.fonts.status !== "loaded") return;
  for (const stem of document.querySelectorAll<HTMLElement>(
    ".dcg-mq-hat-stem"
  )) {
    // Typing in the hat changes its letters: looked at again then.
    if (stem.dataset.dsmVrText === stem.textContent) continue;
    const vars = stem.querySelectorAll(":scope > var");
    const letter =
      vars.length === 1 && stem.childElementCount === 1 ? vars[0] : undefined;
    const swap = letter && DOTLESS[letter.textContent ?? ""];
    if (letter && swap) {
      letter.setAttribute("data-dsm-vr-dotted", letter.textContent ?? "");
      letter.textContent = swap;
    }
    const text = stem.textContent ?? "";
    if (!text) continue;
    const first = stem.firstElementChild ?? stem;
    // Times-like italics lean about 12 degrees; upright letters not at all.
    const slant = getComputedStyle(first).fontStyle === "normal" ? 0 : 0.21;
    const fit = hatFit(text, fontOf(first), fontOf(stem, "normal"), slant);
    if (!fit) continue;
    stem.dataset.dsmVrText = text;
    stem.dataset.dsmVrHat = "";
    stem.style.setProperty("--dsm-vr-hx", `${fit.x.toFixed(3)}em`);
    stem.style.setProperty("--dsm-vr-hy", `${fit.y.toFixed(3)}em`);
  }
}

/** The page's hats as Desmos drew them, when the plugin is switched off. */
function unfitHats() {
  for (const letter of document.querySelectorAll<HTMLElement>(
    "[data-dsm-vr-dotted]"
  )) {
    letter.textContent = letter.dataset.dsmVrDotted ?? "";
    delete letter.dataset.dsmVrDotted;
  }
  for (const stem of document.querySelectorAll<HTMLElement>(
    "[data-dsm-vr-hat]"
  )) {
    delete stem.dataset.dsmVrHat;
    delete stem.dataset.dsmVrText;
    stem.style.removeProperty("--dsm-vr-hx");
    stem.style.removeProperty("--dsm-vr-hy");
  }
}

/** Watches the page for arrows; returns the way to stop. */
export function watchArrows(): () => void {
  document.documentElement.classList.add("dsm-vector-rows");
  let frame: number | undefined;
  const schedule = () => {
    if (frame === undefined)
      frame = requestAnimationFrame(() => {
        frame = undefined;
        fitArrows();
        fitHats();
      });
  };
  const observer = new MutationObserver(schedule);
  observer.observe(document.body, { childList: true, subtree: true });
  // A font arriving (Symbola, after the first rows) means measuring again.
  const fontsDone = () => {
    measured = undefined;
    schedule();
  };
  document.fonts.addEventListener("loadingdone", fontsDone);
  schedule();
  return () => {
    observer.disconnect();
    document.fonts.removeEventListener("loadingdone", fontsDone);
    if (frame !== undefined) cancelAnimationFrame(frame);
    unfitHats();
    document.documentElement.classList.remove("dsm-vector-rows");
    const root = document.documentElement;
    for (const name of ["mid", "ink", "head", "lead", "shaft"])
      root.style.removeProperty(`--dsm-vr-${name}`);
    if (!root.getAttribute("style")) root.removeAttribute("style");
    // measured again by whoever starts next
    measured = undefined;
  };
}
