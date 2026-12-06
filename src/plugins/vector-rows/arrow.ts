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

/** Watches the page for arrows; returns the way to stop. */
export function watchArrows(): () => void {
  document.documentElement.classList.add("dsm-vector-rows");
  let frame: number | undefined;
  const schedule = () => {
    if (frame === undefined)
      frame = requestAnimationFrame(() => {
        frame = undefined;
        fitArrows();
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
    document.documentElement.classList.remove("dsm-vector-rows");
  };
}
