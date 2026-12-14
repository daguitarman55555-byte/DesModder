# Mock-up: the function menu

Rafael asked for this on 2026-12-07: turn Physics Lab into a function menu that shows how to type each function and variable, lists every special function, and shows a graph on hover. This mock-up comes before any build, per the house rule.

Open `index.html` in a browser. If you change `engine.ts`, rebuild it with `node docs/mockups/function-menu/build.mjs`.

## What it does

The page is a real Desmos graph with the menu on its right.

- **Every special function the extension knows (69 of them)** is listed, sorted into eight families. The list is not typed out by hand. It comes from the extension's own catalogue: `SPECIAL_FUNCTIONS` in `src/symbolic/special.ts`, with the subscripted families. So the menu stays complete as functions are added.
- **Each entry shows three things:**
  - the textbook form, drawn by Desmos's own math renderer;
  - what to type, key by key, as a key cap;
  - the function's name and its domain.
- **Hover** shows a graph, drawn by the extension's own evaluator.
  - The range is found automatically from where the function is defined. Li₂ needs x ≤ 1, K needs −1 < k < 1, and W₋₁ needs −1/e ≤ x < 0.
  - A pole does not set the scale: the middle 90 % of the values does.
  - Sequences (Fₙ, Bₙ, Cₙ, …) show as dots at whole numbers.
  - sn, cn, dn and θ are plotted against u, as textbooks plot them.
- **Click** adds a row that works. The first click brings in the hidden definitions, the way the extension does.
  - In this mock-up the row is written with the evaluator's name, `BesselJ(2,x)`.
  - With the extension on, the same row reads as the textbook writes it, `J₂(x)`.
- **Search** matches names, key strings and families: "bessel", "gamma", "Li", "sequence".
- **The "Typing in a row" section** lists what the rows read: aₙ sequences, c₃ list entries, ΔT, vectors and fields, f′(x), ∫, lim, Σ, ∂ and ∇. It is a guide only. These rows need the extension, so this mock-up cannot add them.

Screenshots: `docs/assets/function-menu-mockup.png` (searching "bessel", hovering J) and `docs/assets/function-menu-mockup-sequence.png` (hovering Fₙ).

## Rafael's decisions

1. **Where the menu lives.** It could:
   - replace the Physics Lab panel, as shown here;
   - be its own button in the pillbox;
   - open from Desmos's keypad "functions" key.
2. **What a click does:**
   - add a new row (this mock-up);
   - type the function into the row being edited, at the cursor;
   - copy what to type.
3. **What the hover graph uses:**
   - one fixed example order (J₂, P₃), as here;
   - a small slider for the order inside the preview.
4. **What goes in the typing guide.** Is the list above right, and should it also cover Desmos's own syntax, such as lists, `for`, and restrictions?
