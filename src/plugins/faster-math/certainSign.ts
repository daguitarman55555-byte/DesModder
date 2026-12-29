/**
 * Is f(x, y) above 0 all over a rectangle, or nowhere in it?
 *
 * Each step of the formula is worked out for a whole range of numbers instead
 * of one: x from 1 to 2 and y from 3 to 5 make x·y from 3 to 10. The range
 * found always holds every value the function takes, so when it lies on one
 * side of 0 the curve f = 0 is certain not to enter the rectangle. It can be
 * wider than the truth; then the answer is only "not known".
 *
 * Computers round + − × ÷ and √ so that a larger input never gives a smaller
 * answer. Working from the two ends is therefore right as it stands. For
 * sin, e^x and the like, which promise no such thing, the range is widened by
 * more than their rounding.
 */
import { type Node, parse, print } from "./ast";

/** 1: above 0 everywhere. −1: above 0 nowhere. 0: not known. */
export type CertainSign = (
  x0: number,
  x1: number,
  y0: number,
  y1: number
) => 1 | 0 | -1;

/**
 * The same over a box, where −1 means below 0 everywhere, or undefined
 * everywhere: a surface can touch 0 without passing it.
 */
export type CertainSign3 = (
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  z0: number,
  z1: number
) => 1 | 0 | -1;

/**
 * What the ranges are worked out with. U is set where the function may be
 * undefined. A part undefined all over is the empty range from ∞ to −∞,
 * which ends as "above 0 nowhere", as it should.
 */
const HELPERS = `let U=false,L=0,H=0;
const W=1e-15;
function set(a,b){L=a;H=b}
function whole(){U=true;L=-Infinity;H=Infinity}
function none(){U=true;L=Infinity;H=-Infinity}
function wide(a,b){L=a-Math.abs(a)*W;H=b+Math.abs(b)*W;if(a!==a||b!==b||a===Infinity||b===-Infinity)whole()}
function mul(a,b,c,d){const p=a*c,q=a*d,r=b*c,s=b*d;L=Math.min(p,q,r,s);H=Math.max(p,q,r,s)}
function div(a,b,c,d){if(!(c>0||d<0)){whole();return}
const p=a/c,q=a/d,r=b/c,s=b/d;L=Math.min(p,q,r,s);H=Math.max(p,q,r,s)}
function sq(a,b){const p=a*a,q=b*b;L=a<=0&&b>=0?0:Math.min(p,q);H=Math.max(p,q)}
function ipow(a,b,n){if(n===2){sq(a,b);return}
if(!(a>0||b<0)&&n<=0){whole();return}
const p=Math.pow(a,n),q=Math.pow(b,n);
wide(n%2===0&&a<=0&&b>=0?0:Math.min(p,q),Math.max(p,q))}
function pow(a,b,c,d){if(c===d&&Number.isInteger(c)&&Math.abs(c)<1e6){ipow(a,b,c);return}
if(!(a>=0)){whole();return}
if(a===0)U=true;
const p=Math.pow(a,c),q=Math.pow(a,d),r=Math.pow(b,c),s=Math.pow(b,d);
wide(Math.min(p,q,r,s),Math.max(p,q,r,s))}
function sqrt(a,b){if(b<0){none();return}if(!(a>=0))U=true;L=a>0?Math.sqrt(a):0;H=Math.sqrt(b)}
function log(a,b){if(b<0){none();return}if(!(a>=0))U=true;
const p=a>0?Math.log(a):-Infinity,q=Math.log(b);L=p-Math.abs(p)*W-1e-15;H=q+Math.abs(q)*W+1e-15;if(b!==b)whole()}
function abs(a,b){L=a>0?a:b<0?-b:0;H=Math.max(-a,b);if(a!==a||b!==b)whole()}
function wave(a,b,top,f){
if(!(Math.abs(a)<1e9&&Math.abs(b)<1e9)){U=true;L=-1;H=1;return}
const e=1e-15*(2+Math.abs(a)+Math.abs(b)),t=2*Math.PI,p=f(a),q=f(b);
const has=c=>c+t*Math.ceil((a-e-c)/t)<=b+e;
L=has(top+Math.PI)?-1:Math.min(p,q)-e;H=has(top)?1:Math.max(p,q)+e}
function tan(a,b){
if(!(Math.abs(a)<1e9&&Math.abs(b)<1e9)){whole();return}
const e=1e-15*(2+Math.abs(a)+Math.abs(b)),h=Math.PI/2;
if(h+Math.PI*Math.ceil((a-e-h)/Math.PI)<=b+e){whole();return}
const p=Math.tan(a),q=Math.tan(b);L=p-2*e*(1+p*p);H=q+2*e*(1+q*q)}
function up(a,b,f){wide(f(a),f(b))}
function step(a,b,f){L=f(a);H=f(b);if(L!==L||H!==H)whole()}
function fact(a,b,f){if(!(a>=1)){whole();return}const p=f(a),q=f(b);L=p*(1-1e-9);H=q*(1+1e-9)}
function mod(a,b,c,d){if(!(c===d&&c>0&&isFinite(a)&&isFinite(b))){whole();return}
const e=1e-15*(Math.abs(a)+Math.abs(b)),k=Math.floor((a-e)/c);
if(k===Math.floor((b+e)/c)){L=a-k*c-2*e;H=b-k*c+2*e}else{L=0;H=c}}
`;

/** Functions that never go down, worked out with some rounding. */
const RISING = new Set([
  "Math.exp",
  "Math.expm1",
  "Math.sinh",
  "Math.tanh",
  "Math.asinh",
  "Math.atan",
  "Math.cbrt",
  "BuiltIn.sinh",
  "BuiltIn.tanh",
  "BuiltIn.asinh",
]);
/** Functions that never go down, and are exact. */
const STEPS = new Set([
  "Math.floor",
  "Math.ceil",
  "Math.round",
  "BuiltIn.sign",
]);

class Refused extends Error {}

interface Range {
  lo: string;
  hi: string;
}

/** Writes the steps that find a range, line by line. */
class Writer {
  code: string[] = [];
  private count = 0;

  private keep(): Range {
    const k = this.count++;
    this.code.push(`const l${k}=L,h${k}=H;`);
    return { lo: `l${k}`, hi: `h${k}` };
  }

  private run(f: string, ...args: (Range | string)[]): Range {
    const list = args.map((a) =>
      typeof a === "string" ? a : `${a.lo},${a.hi}`
    );
    this.code.push(`${f}(${list.join(",")});`);
    return this.keep();
  }

  range(n: Node): Range {
    switch (n.t) {
      case "num":
        if (Number.isNaN(n.v)) return this.run("none");
        return { lo: print(n), hi: print(n) };
      case "id":
        if (n.name.startsWith("_C[")) return { lo: n.name, hi: n.name };
        return { lo: `${n.name}_l`, hi: `${n.name}_h` };
      case "neg": {
        const a = this.range(n.a);
        return this.run("set", `-${a.hi}`, `-${a.lo}`);
      }
      case "bin":
        return this.binary(n);
      case "call":
        return this.call(n.f, n.args);
    }
  }

  private binary(n: Node & { t: "bin" }): Range {
    const a = this.range(n.a);
    if (n.op === "*" && print(n.a) === print(n.b)) return this.run("sq", a);
    const b = this.range(n.b);
    switch (n.op) {
      case "+":
        return this.run("set", `${a.lo}+${b.lo}`, `${a.hi}+${b.hi}`);
      case "-":
        return this.run("set", `${a.lo}-${b.hi}`, `${a.hi}-${b.lo}`);
      case "*":
        return this.run("mul", a, b);
      case "/":
        return this.run("div", a, b);
      case "**":
        return this.run("pow", a, b);
    }
  }

  private call(f: string, args: Node[]): Range {
    if (f === "_if") return this.choice(args);
    if (f.startsWith("_")) throw new Refused();
    if (f === "Math.atan2" && args[1].t === "num" && args[1].v > 0)
      return this.run(
        "up",
        this.range(args[0]),
        `v=>Math.atan2(v,${args[1].v})`
      );
    const of = args.map((a) => this.range(a));
    if (RISING.has(f)) return this.run("up", of[0], f);
    if (STEPS.has(f)) return this.run("step", of[0], f);
    switch (f) {
      case "Math.pow":
      case "BuiltIn.pow":
        return this.run("pow", of[0], of[1]);
      case "Math.sqrt":
        return this.run("sqrt", of[0]);
      case "Math.log":
      case "BuiltIn.log":
        return this.run("log", of[0]);
      case "Math.abs":
        return this.run("abs", of[0]);
      case "Math.sin":
      case "BuiltIn.sin":
        return this.run("wave", of[0], "Math.PI/2", "Math.sin");
      case "Math.cos":
      case "BuiltIn.cos":
        return this.run("wave", of[0], "0", "Math.cos");
      case "Math.tan":
      case "BuiltIn.tan":
        return this.run("tan", of[0]);
      case "BuiltIn.cosh":
      case "Math.cosh":
        return this.run("up", this.run("abs", of[0]), "Math.cosh");
      case "BuiltIn.factorial":
        return this.run("fact", of[0], f);
      case "BuiltIn.mod":
        return this.run("mod", of[0], of[1]);
      case "Math.max":
      case "Math.min":
        return this.run(
          "set",
          `${f}(${of.map((r) => r.lo).join(",")})`,
          `${f}(${of.map((r) => r.hi).join(",")})`
        );
      default:
        return this.run("whole");
    }
  }

  /** 1 where the condition surely holds, 0 where it surely does not, or 2. */
  private condition(n: Node): string {
    const c = `c${this.count++}`;
    if (n.t !== "call") throw new Refused();
    if (n.f === "_and" || n.f === "_or") {
      const a = this.condition(n.args[0]);
      const b = this.condition(n.args[1]);
      const [stops, goes] = n.f === "_and" ? [0, 1] : [1, 0];
      this.code.push(
        `const ${c}=${a}===${stops}||${b}===${stops}?${stops}:${a}===${goes}&&${b}===${goes}?${goes}:2;`
      );
      return c;
    }
    // A comparison with something undefined does not hold.
    const was = `u${this.count++}`;
    this.code.push(`const ${was}=U;U=false;`);
    const a = this.range(n.args[0]);
    const b = this.range(n.args[1]);
    const apart = `${a.hi}<${b.lo}||${b.hi}<${a.lo}?`;
    const same = `${a.lo}===${a.hi}&&${b.lo}===${b.hi}&&${a.lo}===${b.lo}?`;
    const test = {
      _gt: `${a.lo}>${b.hi}?1:${a.hi}<=${b.lo}?0:2`,
      _ge: `${a.lo}>=${b.hi}?1:${a.hi}<${b.lo}?0:2`,
      _lt: `${a.hi}<${b.lo}?1:${a.lo}>=${b.hi}?0:2`,
      _le: `${a.hi}<=${b.lo}?1:${a.lo}>${b.hi}?0:2`,
      _eq: `${apart}0:${same}1:2`,
      _ne: `${apart}1:${same}0:2`,
    }[n.f];
    if (test === undefined) throw new Refused();
    this.code.push(`const ${c}=U?2:${test};U=${was};`);
    return c;
  }

  private choice([test, yes, no]: Node[]): Range {
    const c = this.condition(test);
    const k = this.count++;
    this.code.push(`let p${k}=Infinity,q${k}=-Infinity;if(${c}!==0){`);
    const a = this.range(yes);
    this.code.push(`p${k}=${a.lo};q${k}=${a.hi};}if(${c}!==1){`);
    const b = this.range(no);
    this.code.push(
      `p${k}=Math.min(p${k},${b.lo});q${k}=Math.max(q${k},${b.hi});}`
    );
    return { lo: `p${k}`, hi: `q${k}` };
  }
}

const SHAPE =
  /^var fn = \(function\(x,y(,z)?\)\{"use strict"; ?(?:var [\w,]+;)?\s*([^]*?)return ([^;]*);\}\);/;

/**
 * The text of a function of (BuiltIn, _C) that gives a CertainSign, for the
 * text of a function of x and y, or a CertainSign3 for one of x, y and z,
 * as Desmos compiles it. Undefined if it holds
 * a loop or anything else not understood.
 */
export function certainSignCode(source: string): string | undefined {
  const m = SHAPE.exec(source);
  if (!m) return undefined;
  const writer = new Writer();
  try {
    for (const line of m[2].split(";")) {
      if (line.trim() === "") continue;
      const step = /^\s*(_\d+)=([^]*)$/.exec(line);
      const value = step && parse(step[2]);
      if (!value) return undefined;
      const { lo, hi } = writer.range(value);
      writer.code.push(`const ${step[1]}_l=${lo},${step[1]}_h=${hi};`);
    }
    const value = parse(m[3]);
    if (!value) return undefined;
    const { lo, hi } = writer.range(value);
    const below = m[1] ? `${hi}<0&&(!U||${lo}>${hi})` : `${hi}<=0`;
    return `${HELPERS}return ($x_l,$x_h,$y_l,$y_h${m[1] ? ",$z_l,$z_h" : ""})=>{U=false;
${writer.code.join("\n")}
return ${below}?-1:${lo}>0&&!U?1:0}`;
  } catch (e) {
    if (e instanceof Refused) return undefined;
    throw e;
  }
}
