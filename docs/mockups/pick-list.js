/*
 * A list to choose from, in place of the browser's own: what stands in it can be typed for, and the
 * mouse is given back to the page once something is chosen. Loaded by every page that has lists.
 * With the keyboard alone, and on touch, a list works as the browser makes it.
 */
(() => {
  let open = null;
  const style = document.createElement("style");
  style.textContent = `
    .pick-list{position:fixed;z-index:9999;max-height:min(340px,70vh);overflow:auto;border-radius:8px;padding:4px;
      box-shadow:0 8px 26px rgb(0 0 0 / 28%);font:13px system-ui,sans-serif;box-sizing:border-box}
    .pick-list input{position:sticky;top:0;width:100%;box-sizing:border-box;padding:6px 8px;margin-bottom:4px;border-radius:6px;
      font:inherit;color:inherit;background:inherit;border:1px solid #718096}
    .pick-list input.bare{position:absolute;width:1px;height:1px;padding:0;border:0;opacity:0}
    .pick-list div{padding:5px 9px;border-radius:6px;cursor:pointer;white-space:nowrap}
    .pick-list div.on{background:#3182ce;color:#fff}
    .pick-list div.off{opacity:.45;cursor:default}
    .pick-list b{display:block;padding:7px 9px 3px;font-size:11px;opacity:.6}`;
  document.head.append(style);
  /** other words that people look for, by the start of what stands in the list */
  const ALSO = [
    ["ybco", "yttrium barium copper oxide ceramic levitation"],
    ["bscco", "bismuth strontium calcium copper oxide levitation"],
    ["magnesium diboride", "superconductor mgb2"],
    ["niobium–titanium", "superconductor nbti niobium-titanium"],
    ["neodymium magnet", "ndfeb permanent rare earth"],
    ["samarium", "smco samarium-cobalt permanent rare earth"],
    ["fridge magnet", "ceramic permanent"],
    ["carbon steel", "iron"],
    ["tempered glass", "toughened safety"],
    ["fused silica", "quartz glass"],
    ["borosilicate", "pyrex"],
  ];
  const shut = () => {
    open?.box.remove();
    open = null;
  };
  /** the colour behind an element: its own, or that of what it stands on */
  function behind(e) {
    for (; e; e = e.parentElement) {
      const c = getComputedStyle(e).backgroundColor;
      if (!/^rgba\(.*, 0(\.\d+)?\)$|^transparent$/.test(c)) return c;
    }
    return "#fff";
  }
  function show(sel) {
    shut();
    const box = document.createElement("section"),
      find = document.createElement("input"),
      all = [...sel.options].filter((o) => !o.hidden),
      look = getComputedStyle(sel);
    box.className = "pick-list";
    box.setAttribute("role", "listbox");
    box.style.background = behind(sel);
    box.style.color = look.color;
    box.style.border = `1px solid ${look.borderTopColor}`;
    find.placeholder = "Type to find";
    if (all.length < 9) find.className = "bare";
    box.append(find);
    document.body.append(box);
    let rows = [],
      at = -1;
    const mark = (i) => {
      rows[at]?.el.classList.remove("on");
      at = i;
      rows[at]?.el.classList.add("on");
      rows[at]?.el.scrollIntoView({ block: "nearest" });
    };
    const take = (o) => {
      shut();
      sel.focus({ preventScroll: true });
      if (sel.value !== o.value || sel.selectedIndex !== o.index) {
        sel.selectedIndex = o.index;
        sel.dispatchEvent(new Event("input", { bubbles: true }));
        sel.dispatchEvent(new Event("change", { bubbles: true }));
      }
      // the keys belong to the page again, whatever the choice has drawn anew
      const back = () =>
        document.activeElement?.matches("select") &&
        document.activeElement.blur();
      back();
      requestAnimationFrame(back);
    };
    const fill = () => {
      const words = find.value.toLowerCase().split(/\s+/).filter(Boolean),
        fits = (o) => {
          const t = ` ${o.text.toLowerCase()} ${o.parentElement.label?.toLowerCase() ?? ""} ${ALSO.find(([a]) => o.text.toLowerCase().startsWith(a))?.[1] ?? ""}`;
          return words.every((w) => t.includes(w));
        },
        early = (o) => (words[0] && o.text.toLowerCase().startsWith(words[0]) ? 0 : 1); // prettier-ignore
      box.querySelectorAll("div,b").forEach((e) => e.remove());
      rows = [];
      at = -1;
      let group = null;
      for (const o of all.filter(fits)) {
        const g = o.parentElement.label;
        if (g && g !== group) {
          const h = document.createElement("b");
          h.textContent = g;
          box.append(h);
        }
        group = g;
        const el = document.createElement("div");
        el.textContent = o.text || " ";
        el.setAttribute("role", "option");
        if (o.disabled) el.className = "off";
        else {
          const i = rows.push({ el, o }) - 1;
          el.onpointermove = () => at !== i && mark(i);
          el.onclick = () => take(o);
        }
        box.append(el);
      }
      if (!rows.length) {
        const el = document.createElement("div");
        el.className = "off";
        el.textContent = "Not in this list. Esc puts it away.";
        box.append(el);
      }
      const now = words.length
        ? rows.findIndex((r) => !early(r.o))
        : rows.findIndex((r) => r.o.index === sel.selectedIndex);
      mark(rows.length ? Math.max(0, now) : -1);
    };
    find.oninput = fill;
    find.onkeydown = (e) => {
      e.stopPropagation();
      if (e.key === "ArrowDown") mark(Math.min(rows.length - 1, at + 1));
      else if (e.key === "ArrowUp") mark(Math.max(0, at - 1));
      else if (e.key === "Enter") rows[at] && take(rows[at].o);
      else if (e.key === "Escape" || e.key === "Tab") shut();
      else return;
      e.preventDefault();
    };
    open = { box, sel };
    fill();
    const r = sel.getBoundingClientRect(),
      b = box.getBoundingClientRect(),
      below = innerHeight - r.bottom - 8;
    box.style.minWidth = `${r.width}px`;
    box.style.left = `${Math.max(4, Math.min(r.left, innerWidth - Math.max(b.width, r.width) - 6))}px`;
    box.style.top = `${b.height <= below || below > r.top ? r.bottom + 3 : Math.max(4, r.top - b.height - 3)}px`;
    if (b.height > below && below > r.top) box.style.maxHeight = `${below}px`;
    find.focus({ preventScroll: true });
  }
  window.addEventListener(
    "mousedown",
    (e) => {
      if (open?.box.contains(e.target)) return;
      const sel = e.target.closest?.("select"),
        was = open?.sel;
      shut();
      if (!sel || sel.disabled || sel.multiple || sel.size > 1) return;
      if (e.button || matchMedia("(pointer: coarse)").matches) return;
      e.preventDefault();
      if (sel !== was) show(sel);
    },
    true
  );
  window.addEventListener("resize", shut);
  window.addEventListener("wheel", (e) => open && !open.box.contains(e.target) && shut(), true); // prettier-ignore
})();
