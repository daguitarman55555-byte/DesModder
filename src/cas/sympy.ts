/**
 * The page's side of the SymPy fallback (Rafael, 2026-12-14: "a hybrid so
 * that sympy covers what we don't"). The extension's own engine answers
 * first; a row it gives up on is asked of SymPy here, once, and the answer
 * is kept. Each answer is checked numerically by the caller before it is
 * shown, as the engine's own are.
 *
 * Requests go page → content script → background → (Chrome) offscreen
 * document → worker (public/cas/worker.js), and back.
 */
import { listenToMessageDown, postMessageUp } from "#utils/messages.ts";
import {
  binop,
  call,
  functionCall,
  id,
  negative,
  number,
  type Node,
} from "../symbolic/tree";
import type { SympyAnswer, SympyRequest, SympyTree } from "./protocol";

let enabled = true;
/** The Vector Rows setting "Ask SymPy when the built-in engine gives up". */
export function setSympyEnabled(on: boolean) {
  enabled = on;
}
export function sympyEnabled() {
  return enabled;
}

// ---- trees -----------------------------------------------------------------

/** A name SymPy can take as a symbol: x, t, x_{1} as x_1. */
function symbolName(symbol: string): string | undefined {
  const plain = symbol.replace(/[{}\\]/g, "");
  return /^[A-Za-z][A-Za-z0-9_]*$/.test(plain) ? plain : undefined;
}

/** `node` as a SymPy tree, or undefined where it holds what SymPy is not sent. */
export function toSympyTree(node: Node): SympyTree | undefined {
  const all = (nodes: Node[]) => {
    const out: SympyTree[] = [];
    for (const n of nodes) {
      const t = toSympyTree(n);
      if (!t) return undefined;
      out.push(t);
    }
    return out;
  };
  switch (node.type) {
    case "Constant": {
      if (!Number.isFinite(node.value)) return undefined;
      // Exactly as written: 0.1 is 1/10 to SymPy, not a double.
      const text = String(node.value);
      return /e/i.test(text) ? undefined : ["n", text];
    }
    case "Identifier": {
      if (node.symbol === "tau") return ["*", ["n", "2"], ["s", "pi"]];
      const name = symbolName(node.symbol);
      return name ? ["s", name] : undefined;
    }
    case "Negative": {
      const t = toSympyTree(node.arg);
      return t && ["-", t];
    }
    case "Positive":
      return toSympyTree(node.arg);
    case "Factorial": {
      const t = toSympyTree(node.arg);
      return t && ["!", t];
    }
    case "Norm": {
      const t = toSympyTree(node.arg);
      return t && ["f", "abs", t];
    }
    case "FunctionCall": {
      const args = all(node.args);
      return args && ["f", node.callee.symbol, ...args];
    }
    case "BinaryOperator": {
      const pair = all([node.left, node.right]);
      if (!pair) return undefined;
      const [a, b] = pair;
      switch (node.name) {
        case "Add":
          return ["+", a, b];
        case "Subtract":
          return ["+", a, ["-", b]];
        case "Multiply":
          return ["*", a, b];
        case "Divide":
          return ["*", a, ["^", b, ["n", "-1"]]];
        case "Exponent":
          return ["^", a, b];
        default:
          return undefined;
      }
    }
    default:
      return undefined;
  }
}

function numberNode(text: string): Node {
  const [p, q] = text.split("/");
  const value = Number(p);
  const top = value < 0 ? negative(number(-value)) : number(value);
  return q === undefined ? top : binop("Divide", top, number(Number(q)));
}

/** A SymPy answer as a tree the engine prints, evaluates and checks. */
export function fromSympyTree(t: SympyTree): Node {
  switch (t[0]) {
    case "n":
      return numberNode(t[1]);
    case "s":
      return id(t[1]);
    case "f": {
      const [, name, ...args] = t;
      const nodes = args.map(fromSympyTree);
      return nodes.length === 1
        ? call(name, nodes[0])
        : functionCall(id(name), ...nodes);
    }
    case "-":
      return negative(fromSympyTree(t[1]));
    case "!":
      return { type: "Factorial", arg: fromSympyTree(t[1]) };
    case "^": {
      const [, a, b] = t;
      // x^(-1) as 1/x, x^(-n) as 1/x^n: what a course writes.
      if (b[0] === "n" && b[1].startsWith("-")) {
        const positive = b[1].slice(1);
        const base = fromSympyTree(a);
        return binop(
          "Divide",
          number(1),
          positive === "1"
            ? base
            : binop("Exponent", base, numberNode(positive))
        );
      }
      return binop("Exponent", fromSympyTree(a), fromSympyTree(b));
    }
    case "+": {
      const [, first, ...rest] = t;
      let out = fromSympyTree(first);
      for (const term of rest) {
        if (term[0] === "-")
          out = binop("Subtract", out, fromSympyTree(term[1]));
        else if (
          term[0] === "*" &&
          term[1][0] === "n" &&
          term[1][1].startsWith("-")
        ) {
          const flipped: SympyTree = [
            "*",
            ["n", term[1][1].slice(1)],
            ...term.slice(2),
          ] as SympyTree;
          out = binop("Subtract", out, fromSympyTree(flipped));
        } else out = binop("Add", out, fromSympyTree(term));
      }
      return out;
    }
    case "*": {
      const [, first, ...rest] = t;
      // -1 * a as −a.
      if (first[0] === "n" && first[1] === "-1" && rest.length) {
        return negative(fromSympyTree(["*", ...rest] as SympyTree));
      }
      if (rest.length === 0) return fromSympyTree(first);
      let out = fromSympyTree(first);
      for (const factor of rest)
        out = binop("Multiply", out, fromSympyTree(factor));
      return out;
    }
  }
}

// ---- asking ----------------------------------------------------------------

const waiting = new Map<string, (answer: SympyAnswer) => void>();
let listening = false;
let counter = 0;

async function send(request: SympyRequest): Promise<SympyAnswer> {
  if (!listening) {
    listening = true;
    listenToMessageDown((message) => {
      if (message.type !== "cas-sympy-response") return false;
      const resolve = waiting.get(message.requestId);
      if (resolve) {
        waiting.delete(message.requestId);
        resolve(message.answer);
      }
      return false;
    });
  }
  const requestId = `sympy-${counter++}`;
  return await new Promise((resolve) => {
    waiting.set(requestId, resolve);
    postMessageUp({ type: "cas-sympy", requestId, request });
    // The worker has its own limit (30 s) and a cold boot (up to ~6 s);
    // past both, the answer is "no".
    setTimeout(() => {
      if (!waiting.has(requestId)) return;
      waiting.delete(requestId);
      resolve({ ok: false, error: "no reply" });
    }, 60_000);
  });
}

export type Asked =
  | { state: "pending" }
  | { state: "answered"; answer: Node }
  | { state: "refused"; error: string };

const asked = new Map<string, Asked>();

/**
 * What SymPy said about `request`: asked once, the answer kept by the
 * request itself. `onAnswer` runs when an answer arrives later, so the
 * caller can redraw.
 */
export function askSympy(
  request: SympyRequest,
  onAnswer: () => void
): Asked | undefined {
  if (!enabled) return undefined;
  const key = JSON.stringify(request);
  const known = asked.get(key);
  if (known) return known;
  asked.set(key, { state: "pending" });
  void send(request).then((reply) => {
    asked.set(
      key,
      reply.ok
        ? { state: "answered", answer: fromSympyTree(reply.answer) }
        : { state: "refused", error: reply.error }
    );
    onAnswer();
  });
  return { state: "pending" };
}
