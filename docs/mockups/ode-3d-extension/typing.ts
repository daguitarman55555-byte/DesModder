/** Explicit commands commit on Space/Enter; ordinary words are untouched.
 * Bare aliases are a separate opt-in experiment, never silently enabled. */
export function installTyping(calc: any, report: (s: string) => void) {
  let enabled = "off",
    pending = "",
    lastMQ: any;
  const aliases: Record<string, string> = {
    nabla: "∇",
    grad: "∇",
    del: "∂",
    par: "∂",
    partial: "∂",
  };
  const key = (e: KeyboardEvent) => {
    const mq = calc.focusedMathQuill?.mq;
    if (!mq || enabled === "off") return;
    lastMQ = mq;
    if (!pending && e.key === "\\") {
      pending = "\\";
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    if (pending) {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.key === "Escape") {
        pending = "";
        return;
      }
      if (e.key === "Backspace") {
        pending = pending.slice(0, -1);
        return;
      }
      if (e.key === " " || e.key === "Enter") {
        const symbol = aliases[pending.slice(1)];
        if (symbol) {
          mq.typedText(symbol);
          report(
            `Inserted ${symbol}; browser tests must verify save/edit retention.`
          );
        } else mq.typedText(pending);
        pending = "";
        return;
      }
      if (/^[a-z]$/.test(e.key)) {
        pending += e.key;
        return;
      }
      mq.typedText(pending + e.key);
      pending = "";
    }
  };
  document.addEventListener("keydown", key, true);
  return {
    setMode(s: string) {
      enabled = s;
      pending = "";
    },
    insert(s: string) {
      const mq = calc.focusedMathQuill?.mq ?? lastMQ;
      if (!mq) {
        report("Focus a native expression first.");
        return;
      }
      mq.focus();
      mq.typedText(s);
    },
    stop() {
      document.removeEventListener("keydown", key, true);
    },
  };
}
