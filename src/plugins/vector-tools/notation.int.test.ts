import { testWithPage } from "../../tests/puppeteer-utils";
import type { Calc as CalcType } from "#globals";

declare let Calc: CalcType;

const RESULT = ".dsm-vector-tools-derivative";

/**
 * The notation only earns its keep if it survives a real Desmos: the trigger
 * has to become Desmos's own operator, the `d` has to be *drawn* as `∂` without
 * the LaTeX changing, the cursor has to stay where the user left it, and the
 * row must never show the error Desmos raises about it.
 */
testWithPage(
  "Vector Tools types a real partial derivative and draws it as one",
  async (driver) => {
    await driver.enablePlugin("vector-tools");

    const firstRowLatex = async () =>
      await driver.evaluate(() => {
        const { list } = Calc.getState().expressions;
        return (Calc.controller.getItemModel(list[0].id) as any)?.latex;
      });
    /**
     * Error triangles the user can actually see in the first row.
     *
     * The element stays in the DOM when it is suppressed, so counting nodes
     * would pass whether or not the triangle is drawn; only the computed style
     * answers the question that was asked.
     */
    const visibleTriangles = async () =>
      await driver.evaluate(() => {
        const { list } = Calc.getState().expressions;
        const root = (Calc.controller.getItemModel(list[0].id) as any)
          ?.rootViewNode as Element | undefined;
        if (root === undefined) return 0;
        return [...root.querySelectorAll(".dcg-icon-error")].filter(
          (el) => getComputedStyle(el).display !== "none"
        ).length;
      });

    await driver.focusIndex(0);
    await driver.keyboard.type("par/par x", { delay: 25 });
    // The swap waits for typing to pause, so this is the row mid-word.
    expect(await firstRowLatex()).toContain("\\operatorname{par}");

    await new Promise((resolve) => setTimeout(resolve, 600));

    // It happens in place, in the row the user is still sitting in — no need to
    // leave first, which is what made the notation look broken while typing.
    expect(await firstRowLatex()).toBe("\\frac{d}{dx}");

    // The cursor came through the swap still in the denominator, so writing
    // the body carries on exactly as if nothing had been replaced. Right
    // arrow leaves the denominator, the same as writing it by hand; typing
    // straight on would give `x_2` from Desmos's numeral auto-subscript.
    await driver.keyboard.press("ArrowRight");
    // From here the row is recognized notation, and a triangle must not appear
    // at any point — not only once everything has settled.
    for (const character of "2xy") {
      await driver.keyboard.type(character, { delay: 25 });
      expect(
        await visibleTriangles(),
        `error triangle appeared while typing "${character}"`
      ).toBe(0);
    }
    await new Promise((resolve) => setTimeout(resolve, 600));

    expect(await firstRowLatex()).toBe("\\frac{d}{dx}2xy");
    expect(await visibleTriangles()).toBe(0);

    const row = await driver.evaluate((selector) => {
      const { list } = Calc.getState().expressions;
      const model = Calc.controller.getItemModel(list[0].id) as any;
      return {
        // Painted as ∂ through a class, with the text still `d`.
        painted: (model?.rootViewNode as Element | undefined)?.querySelectorAll(
          ".dsm-vector-tools-partial-d"
        ).length,
        glyphText: (model?.rootViewNode as Element | undefined)?.querySelector(
          ".dcg-mq-numerator"
        )?.textContent,
        result: [...document.querySelectorAll(selector)].map(
          (box) => box.textContent
        ),
      };
    }, RESULT);
    expect(row.painted).toBe(2);
    // The LaTeX and the DOM both still say `d`; only the paint differs.
    expect(row.glyphText).toBe("d");
    expect(row.result.join(" ")).toContain("2y");

    await driver.disablePlugin("vector-tools");
    await driver.assertSelectorNot(RESULT);
    await driver.setBlank();
    await driver.waitForSync();
  },
  90000
);

/**
 * The swap writes into a MathQuill field, and `focusedMathQuill` is whichever
 * field has the caret rather than the one being rewritten. Leaving the row for
 * another one must not carry the first row's contents into the second.
 */
testWithPage(
  "Vector Tools swaps a row the user has left without touching the row they went to",
  async (driver) => {
    await driver.enablePlugin("vector-tools");

    const latexes = async () =>
      await driver.evaluate(() =>
        Calc.getState().expressions.list.map(
          (e) => (Calc.controller.getItemModel(e.id) as any)?.latex
        )
      );

    await driver.evaluate(() => {
      Calc.setState({
        version: 9,
        graph: { viewport: { xmin: -10, ymin: -10, xmax: 10, ymax: 10 } },
        expressions: {
          list: [
            { type: "expression", id: "1", latex: "f\\left(x,y\\right)=2xy" },
            { type: "expression", id: "2", latex: "" },
            { type: "expression", id: "3", latex: "y=7" },
          ],
        },
      } as any);
    });
    await driver.waitForSync();

    await driver.evaluate(() =>
      Calc.controller.dispatch({ type: "move-focus-to-item", id: "2" })
    );
    await driver.keyboard.type("par/par x", { delay: 25 });
    await driver.keyboard.press("ArrowRight");
    await driver.keyboard.type("f(x,y", { delay: 25 });
    // Move on before the swap has had its pause, so it lands while the caret
    // is already somewhere else.
    await driver.evaluate(() =>
      Calc.controller.dispatch({ type: "move-focus-to-item", id: "3" })
    );
    await new Promise((resolve) => setTimeout(resolve, 800));

    const [definition, notation, elsewhere] = await latexes();
    expect(definition).toBe("f\\left(x,y\\right)=2xy");
    expect(notation).toBe("\\frac{d}{dx}f\\left(x,y\\right)");
    // The row the user moved to is untouched.
    expect(elsewhere).toBe("y=7");

    await driver.disablePlugin("vector-tools");
    await driver.setBlank();
    await driver.waitForSync();
  },
  90000
);
