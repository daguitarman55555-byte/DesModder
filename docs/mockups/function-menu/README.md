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

## Rafael's decisions (made 2026-12-21, now in the mock-up)

1. **Where the menu lives:** it replaces the Physics Lab panel.
2. **What a click does:** a small popup asks where.
   - **Insert into graph** adds a new row.
   - **Insert into row** types the call at the cursor of the row being edited, as Desmos's keypad does. It is greyed out, with a hint, when no row is being edited.
   - Measured while building it: a press anywhere outside the calculator makes Desmos deselect its row, so the menu stops its presses from reaching Desmos. The page's own `Desmos.MathQuill` is a second instance and writing through it changes nothing; the row is written through Desmos's `focusedMathQuill`, then `notifyUserChangedLatex()`, as the extension's wolfram2desmos paste does.
3. **What the preview uses:** one sample order on a live graph. The preview is a second Desmos calculator, so dragging, scrolling to zoom and the zoom buttons are Desmos's own. Each held argument (the order n of Jₙ) is a slider under it. The preview stays open while the pointer is on it.
4. **The typing guide** also covers Desmos's own syntax: lists, ranges, `for`, restrictions, piecewise, sliders and parametric curves. These work without the extension, so they insert like a function.

Screenshots: `docs/assets/function-menu-live-preview.png` (J₃ after sliding the order; a row typed through "Insert into row") and `docs/assets/function-menu-insert-popup.png` (the popup with a row being edited).

Next: build it in the extension, in place of the Physics Lab panel.
