// Light or dark, for the builder and the levels (Rafael, 2026-12-23: "make a light and dark mode … keep
// the drawing style of the original complex cart"). Everything is drawn once, in ink on white paper. In
// the dark the page turns it over: black for white, and each colour keeps its hue. So the drawing is the
// same drawing, and no part of it can be forgotten. What would lie if turned over asks Look.dark.
window.Look = (() => {
  const root = document.documentElement,
    KEY = "mechanics-look",
    TURN = "invert(1) hue-rotate(180deg)",
    heard = [];
  let saved = null;
  try {
    saved = localStorage.getItem(KEY);
  } catch {
    // a page opened where nothing may be kept: it follows the computer
  }
  const wants = matchMedia("(prefers-color-scheme: dark)"),
    look = { dark: false };
  const put = (dark) => {
    look.dark = dark;
    root.classList.toggle("dark", dark);
    for (const f of heard) f(dark);
  };
  look.set = (dark) => {
    saved = dark ? "dark" : "light";
    try {
      localStorage.setItem(KEY, saved);
    } catch {
      // then for this visit only
    }
    put(dark);
  };
  look.onchange = (f) => heard.push(f);
  /**
   * A colour that must be seen as it is: a black hole, a screen, a flame, the light side of a ball. In
   * the dark it is turned here first, and the page turns it back.
   */
  const turned = new Map();
  let pen = null;
  look.own = (css) => {
    if (!look.dark) return css;
    let out = turned.get(css);
    if (out) return out;
    pen ??= document.createElement("canvas").getContext("2d");
    pen.fillStyle = "#000";
    pen.fillStyle = css; // the page writes any colour as #rrggbb or rgba(…)
    const s = pen.fillStyle,
      [r, g, b, a = 1] =
        s[0] === "#"
          ? [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16))
          : s.match(/[\d.]+/g).map(Number),
      [R, G, B] = [255 - r, 255 - g, 255 - b],
      // half a turn of hue, as the filter below does it
      to = (x, y, z) =>
        Math.round(Math.max(0, Math.min(255, x * R + y * G + z * B)));
    out = `rgba(${to(-0.574, 1.43, 0.144)}, ${to(0.426, 0.43, 0.144)}, ${to(0.426, 1.43, -0.856)}, ${a})`;
    if (turned.size > 4000) turned.clear();
    turned.set(css, out);
    return out;
  };
  /** the same for a whole picture that draw() lays on c */
  look.picture = (c, draw) => {
    const was = c.filter;
    if (look.dark) c.filter = TURN;
    draw();
    c.filter = was;
  };
  wants.addEventListener("change", () => saved ?? put(wants.matches));
  // the levels are a page inside the builder's: one switch for both
  addEventListener("storage", (e) => {
    if (e.key === KEY && e.newValue) put((saved = e.newValue) === "dark");
  });
  look.button = () => {
    const b = document.createElement("button"),
      say = () => {
        b.textContent = look.dark ? "☀ Light" : "☾ Dark";
        b.title = look.dark ? "Dark ink on white" : "Light ink on black";
      };
    b.id = "look";
    b.onclick = () => look.set(!look.dark);
    look.onchange(say);
    say();
    return b;
  };
  const style = document.createElement("style");
  style.textContent = `
    html.dark, html.dark body, html.dark #graph { background: #000; }
    html.dark body > :not(#app, iframe, script, style),
    html.dark #graph > :not(#scope, #backdrop),
    html.dark #side { filter: ${TURN}; }`;
  document.head.append(style);
  put(saved ? saved === "dark" : wants.matches);
  return look;
})();
