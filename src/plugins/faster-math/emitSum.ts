import {
  type Node,
  bin,
  call,
  CHOICES,
  mentions,
  neg,
  num,
  print,
  replaceParts,
} from "./ast";
import {
  addends,
  curvedWave,
  isFixed,
  isFixedPiece,
  type Piece,
  Printer,
  sortFactors,
} from "./pieces";
import {
  asNode,
  blockTest,
  type Breaks,
  breaksOf,
  emitSmooth,
  emitWaves,
  fraction,
  SMOOTH_HELPERS,
} from "./smoothSum";

/**
 * Helpers the generated code calls. Kept as text because the code is compiled
 * by Desmos, in its worker and in the page, with nothing of ours in scope.
 *
 * _tp  the rounding error of p = a·b, exactly (Dekker's product).
 * _ta  the rounding error of a·b + c, worked out as p = a·b and s = p + c.
 * _geo 1 + r + … + r^(k−1) for r = p + e, given rk = r^k. Near r = 1 both
 *      1 − r^k and 1 − r lose their digits, so the top goes through expm1.
 * _se  the rounding error of a + b.
 * _geoL the same for r = exp(L).
 * _ld  h·2^(512·k), for running products kept in range by their exponent.
 */
export const HELPERS = `
function _tp(a,b,p){const c=134217729*a,x=c-(c-a),y=a-x,d=134217729*b,u=d-(d-b),v=b-u;return((x*u-p)+x*v+y*u)+y*v}
function _ta(a,b,p,c,s){const e=_tp(a,b,p),u=s-p;return e===e?e+((p-(s-u))+(c-u)):0}
function _geo(p,e,k,rk){
if(p===0)return 1;
const d=(p-1)+e;
if(d===0)return k;
if(p<0&&k%2!==0)return(rk-1)/d;
const m=p<0?-p:p,n=p<0?(-p-1)-e:d;
const L=k*(Math.abs(n)<0.5?Math.log1p(n):Math.log(m));
return(Math.abs(L)<1?Math.expm1(L):rk-1)/d}
function _geoL(L,k){return L===0?k:Math.expm1(k*L)/Math.expm1(L)}
function _ld(h,k){if(k<-4)return 0;for(;k<0;k++)h*=${2 ** -512};for(;k>0;k--)h*=${2 ** 512};return h}
function _se(a,b){const s=a+b,u=s-a;return(a-(s-u))+(b-u)}
// Tells when the terms of an endless sum no longer matter: 1. −1 when they
// die away too slowly for that ever to come.
function _done(run,most,noise){
let n=0,M=0,L=0,R=1,z=0;
return(a,b,i)=>{
if(a!==a)return z>3&&R<=0.5?1:-1;
if(a>M)M=a;
z=a*Math.max(1,Math.abs(i))<=b?z+1:0;
if(++n%16===0){if(L>noise)R=M/L;else if(M===0)R=0;L=M;M=0;}
if(z>=run&&R<=most&&16*L*R<=Math.max(b,noise*1e-4)*(1-R))return 1;
return n>1024&&R>0.9?-1:0}}
${CHOICES}${SMOOTH_HELPERS}`;

/** Entries of a running total kept between calls: 8 MB at the most. */
const KEPT = 2 ** 20;
/** Fixed terms are kept up to here, and summed by blocks beyond. */
const KEEP_BELOW = 2 ** 16;
/** An endless sum that has not settled after this many terms is given up. */
const MOST_ALONE = 10_000;
/** Terms between fresh evaluations of a rotating sine or a real power. */
const REFRESH = 16;

const addTo = (s: string, z: string, t: string) =>
  `{const t=${t},T=${s}+t,U=T-${s};${z}+=(${s}-(T-U))+(t-U);${s}=T;}`;

/**
 * Running totals of a sum (or product) whose terms never change, kept from
 * one call to the next: s[k] is the total of the first k + 1 terms.
 */
export function emitKept(
  name: string,
  term: Node,
  index: string,
  first: number,
  kind: "sum" | "product"
): string {
  const step =
    kind === "sum" ? addTo("s", "z", print(term)) : `s*=${print(term)};`;
  const start = kind === "sum" ? 0 : 1;
  return `
const ${name}k=[];let ${name}s=${start},${name}z=0;
function ${name}(hi){
const n=hi-(${first});
if(n<${name}k.length)return ${name}k[n];
let s=${name}s,z=${name}z,${index}=(${first})+${name}k.length;
for(;${name}k.length<${KEPT}&&${index}<=hi;${index}++){${step}${name}k.push(s+z);}
${name}s=s;${name}z=z;
for(;${index}<=hi;${index}++){${step}}
return s+z;}
`;
}

/**
 * How many negligible terms in a row it takes to believe that the rest are
 * too. Undefined for terms that can wake up later, as with a condition on i.
 */
function quietRun(n: Node, index: string): number | undefined {
  let run: number | undefined = 64;
  replaceParts(n, (part) => {
    if (run === undefined || part.t !== "call" || !mentions(part, index))
      return undefined;
    if (part.f === "BuiltIn.mod") {
      const [, by] = part.args;
      if (by.t === "num" && Math.abs(by.v) <= 256)
        run = Math.max(run, 2 * Math.ceil(Math.abs(by.v)));
      else run = undefined;
    } else if (part.f.startsWith("_") || /floor|ceil|round|sign/.test(part.f))
      run = undefined;
    return undefined;
  });
  return run;
}

/** 1, −1, 2, … when the slope is a small whole number. */
function wholeSlope(slope: Node): number | undefined {
  if (slope.t !== "num" || !Number.isInteger(slope.v)) return undefined;
  return slope.v !== 0 && Math.abs(slope.v) <= 8 ? slope.v : undefined;
}

interface Out {
  /** Goes outside every function: helpers and kept totals. */
  outside: string;
  /** Statements that add the piece's total to S, or return NaN to give up. */
  body: string;
  /** Long totals come from a few terms, which nothing else would save. */
  byBlocks?: boolean;
}

/**
 * Code for one piece. `lo` and `hi` are whole and lo ≤ hi. It may return NaN
 * wherever its reasoning does not hold, and Desmos's own loop then runs.
 */
export function emitPiece(
  p: Piece,
  index: string,
  lowerBound: Node,
  tag: string,
  endless = false
): Out {
  const printer = new Printer(index, tag);
  const scale = printer.steady(p.scale);
  const finish = (total: string) =>
    printer.before.join("") + addTo("S", "Z", `${total}*${scale}`);

  const onlyGeometric =
    p.geometrics.length > 0 &&
    p.factorials.length + p.chooses.length + p.waves.length === 0 &&
    p.powers.length + p.rest.length === 0;
  if (onlyGeometric) {
    const { check, ratio, at, whole, real } = geometricParts(p, printer);
    const past = endless ? "" : overflow(p, printer);
    // With one real exponent, every power goes through its logarithm.
    if (real.length > 0) {
      const { logs } = logParts(p, printer, true);
      const turns = whole
        .filter((g) => wholeSlope(g.slope)! % 2 !== 0)
        .map((g) => `(${printer.steady(g.base!)}<0?-1:1)`);
      // Terms that take turns in sign: the sum is (1 − rᵏ)/(1 − r), r < 0.
      const sum = `(${turns.join("*") || "1"}<0?(1${endless ? "" : "-(k%2===0?1:-1)*Math.exp(k*L)"})/(1+Math.exp(L)):_geoL(L,k))`;
      return {
        outside: "",
        body: `{${wrap(printer, check)}const L=${logs},k=hi-lo+1;${endless ? "if(!(L<0))return NaN;" : past}const v=${at("lo")}*${sum};${addTo("S", "Z", `v*${scale}`)}}`,
      };
    }
    const rk = endless
      ? "0"
      : p.geometrics
          .map(
            (g) =>
              `Math.pow(${printer.steady(g.base!)},${wholeSlope(g.slope)!}*k)`
          )
          .join("*");
    return {
      outside: "",
      body: `{${wrap(printer, check)}${ratio}${endless ? "if(!(Math.abs(g)<1))return NaN;" : past}const k=hi-lo+1,A=${at("lo")};if(A===0&&g!==0)return NaN;const v=A*_geo(g,gl,k,${rk});${addTo("S", "Z", `v*${scale}`)}}`,
    };
  }

  const settles = p.rest.length === 0 && p.factorials.every((f) => f.power < 0);
  const shrinks = p.geometrics.length + p.factorials.length > 0;
  if (
    isFixedPiece(p, index) &&
    lowerBound.t === "num" &&
    !endless &&
    !(settles && shrinks && p.waves.length === 0)
  ) {
    const blocks = emitSmooth(p, index, tag, "q", false, KEEP_BELOW);
    const kept = `_k${tag}(hi)`;
    const outside = emitKept(`_k${tag}`, p.direct, index, lowerBound.v, "sum");
    const ends = emitWaves(p, index, tag, "q", false, KEEP_BELOW);
    if (ends)
      return {
        outside,
        body: `{${printer.before.join("")}const all=hi;let q=0;${ends}${addTo("S", "Z", `${kept}*${scale}`)}${addTo("S", "Z", `q*${scale}`)}hi=all;}`,
      };
    return {
      outside,
      body: blocks
        ? `{${printer.before.join("")}let q=NaN;${blocks}if(q!==q)q=${kept};${addTo("S", "Z", `q*${scale}`)}}`
        : `{${finish(kept)}}`,
    };
  }

  // Blocks are for a slow change, which a wave in i² has only near 0.
  const curved = !endless && p.rest.some((r) => curvedWave(r, index));
  const blocks = emitSmooth(
    p,
    index,
    tag,
    "q",
    endless,
    curved ? KEEP_BELOW : undefined
  );
  const running = emitRunning(p, index, printer, scale, settles, endless);
  if (endless && blocks)
    return {
      outside: "",
      body: `{let q=NaN;${blocks}if(q!==q)${running}else${addTo("S", "Z", `q*(${print(p.scale)})`)}}`,
      byBlocks: true,
    };
  const ends = emitWaves(p, index, tag, "q", endless);
  if (ends)
    return {
      outside: "",
      body: `{const all=hi;let q=0;${ends}${running}hi=all;${addTo("S", "Z", `q*${print(p.scale)}`)}}`,
      byBlocks: true,
    };
  return {
    outside: "",
    body: blocks
      ? `{let q=NaN;${blocks}if(q===q){${addTo("S", "Z", `q*${print(p.scale)}`)}}else${running}}`
      : running,
    byBlocks: blocks !== undefined,
  };
}

/**
 * A power that has passed the largest number by the last term. Desmos adds
 * every term to find out that the total is infinite, or undefined.
 */
function overflow(p: Piece, printer: Printer): string {
  const E = p.geometrics.map((g) => {
    const e = `(${printer.steady(g.slope)}*hi+${printer.steady(g.offset)})`;
    return g.base
      ? `Math.pow(${printer.steady(g.base)},${e})`
      : `Math.exp(${e})`;
  });
  const sure = p.geometrics.length === 1;
  if (!sure) return "";
  const scale = printer.steady(p.scale);
  return `{const e=${E[0]};if((e===Infinity||e===-Infinity)&&${scale}-${scale}===0&&${scale}!==0)return ${p.geometrics[0].base ? `${printer.steady(p.geometrics[0].base)}<0?undefined:` : ""}${scale}*Infinity;}`;
}

const wrap = (printer: Printer, check: string) =>
  printer.before.join("") + check;

function geometricParts(p: Piece, printer: Printer) {
  const whole = p.geometrics.filter(
    (g) => g.base && wholeSlope(g.slope) !== undefined
  );
  const real = p.geometrics.filter((g) => !whole.includes(g));
  let check = "";
  let ratio = "let g=1,gl=0;";
  for (const g of whole) {
    const b = printer.steady(g.base!);
    const k = wholeSlope(g.slope)!;
    if (!(g.offset.t === "num" && Number.isInteger(g.offset.v)))
      check += `if(${b}<0&&!Number.isInteger(${printer.steady(g.offset)}))return NaN;`;
    for (let j = 0; j < Math.abs(k); j++) {
      if (k > 0) ratio += multiply("g", "gl", b, "0");
      else ratio += divide("g", "gl", b);
    }
  }
  for (const g of real)
    if (g.base) check += `if(!(${printer.steady(g.base)}>0))return NaN;`;
  const power = (g: Geometric, i: string) => {
    const e = `(${printer.steady(g.slope)}*${i}+${printer.steady(g.offset)})`;
    return g.base
      ? `Math.pow(${printer.steady(g.base)},${e})`
      : `Math.exp(${e})`;
  };
  const at = (i: string, of = p.geometrics) =>
    of.map((g) => power(g, i)).join("*") || "1";
  // Called now so that what they need is worked out before the loop.
  at("lo");
  return { check, ratio, at, whole, real };
}
type Geometric = Piece["geometrics"][number];

/** ln of the ratio between terms, of |the ratio| if `size` is all it is for. */
function logParts(p: Piece, printer: Printer, size = false) {
  let check = "";
  const logs = p.geometrics
    .map((g) => {
      const slope = printer.steady(g.slope);
      if (!g.base) return slope;
      const b = printer.steady(g.base);
      if (size) return `${slope}*Math.log(Math.abs(${b}))`;
      check += `if(!(${b}>0))return NaN;`;
      return `${slope}*Math.log(${b})`;
    })
    .join("+");
  return { check, logs };
}

/** (h + l)·(b + c), rounded once. */
const multiply = (h: string, l: string, b: string, c: string) =>
  `{const b=${b},p=${h}*b,e=_tp(${h},b,p)${c === "0" ? "" : `+${h}*${c}`}+${l}*b;${h}=p+e;${l}=e-(${h}-p);}`;
/** (h + l)/b, rounded once. */
const divide = (h: string, l: string, b: string) =>
  `{const b=${b},q=${h}/b,p=q*b,r=((${h}-p)-_tp(q,b,p)+${l})/b;${h}=q+r;${l}=r-(${h}-q);}`;

/**
 * Terms worked out from the one before. The product of powers, factorials and
 * binomials is carried in twice the usual precision and with its own
 * exponent, so x^i/i! neither drifts nor overflows on the way.
 */
function emitRunning(
  p: Piece,
  index: string,
  printer: Printer,
  scale: string,
  settles: boolean,
  endless: boolean
): string {
  const i = index;
  const { check, ratio, at, whole, real } = geometricParts(p, printer);
  const carried = whole.length + p.factorials.length + p.chooses.length > 0;
  let start = check;
  let step = "";
  const factors: string[] = [];
  const line = (slope: number, offset: number) =>
    print(bin("+", bin("*", num(slope), { t: "id", name: i }), num(offset)));

  if (carried) {
    start += ratio;
    let first = at("lo", whole);
    if (whole.length > 0) step += multiply("H", "Hl", "g", "gl");
    for (const n of p.chooses) {
      const top = printer.steady(n);
      start += `if(!(Number.isInteger(${top})&&${top}>=0&&lo>=0))return NaN;`;
      first += `*BuiltIn.nCr(${top},lo)`;
      step += multiply("H", "Hl", `(${top}-${i})`, "0");
      step += divide("H", "Hl", `(${i}+1)`);
    }
    for (const f of p.factorials) {
      start += `if(${f.slope}*lo+(${f.offset})<0)return NaN;`;
      first += `${f.power > 0 ? "*" : "/"}BuiltIn.factorial(${f.slope}*lo+(${f.offset}))`;
      for (let j = 1; j <= f.slope; j++) {
        const by = `(${line(f.slope, f.offset + j)})`;
        step +=
          f.power > 0 ? multiply("H", "Hl", by, "0") : divide("H", "Hl", by);
      }
    }
    start += `let H=${first},Hl=0,X=0;if(H===0&&g!==0)return NaN;`;
    step += `{const a=Math.abs(H);if(!(a>=${2 ** -300}&&a<=${2 ** 256})){if(a>0){const m=a>1?${2 ** -512}:${2 ** 512};H*=m;Hl*=m;X+=a>1?1:-1;}else if(a===0)break;else return NaN;}}`;
    factors.push("(X===0?H:_ld(H,X))");
  }

  // Real powers and waves turn cheaply, and are set right every few terms.
  let fresh = "";
  let turn = "";
  if (real.length > 0) {
    start += `const eg=${at(
      "1",
      real.map((g) => ({ ...g, offset: num(0) }))
    )};let E=1;`;
    fresh += `E=${at(i, real)};`;
    turn += "E*=eg;";
    factors.push("E");
  }
  p.waves.forEach((w, j) => {
    const slope = printer.steady(w.slope);
    const offset = printer.steady(w.offset);
    start += `const cd${j}=Math.cos(${slope}),sd${j}=Math.sin(${slope});let c${j}=0,s${j}=0;`;
    // The digits lost in the angle would be lost again in all 16 terms that
    // turn from here. A sine that is exactly zero stays so.
    fresh += `{const p=${slope}*${i},a=p+${offset},e=_ta(${slope},${i},p,${offset},a),C=BuiltIn.cos(a),D=BuiltIn.sin(a);c${j}=C===0?0:C-D*e;s${j}=D===0?0:D+C*e;}`;
    turn += `{const q=c${j}*cd${j}-s${j}*sd${j};s${j}=s${j}*cd${j}+c${j}*sd${j};c${j}=q;}`;
  });
  // Here the step from one angle to the next is itself a wave.
  const curved: string[] = [];
  const others = p.rest.filter((r) => {
    const w = curvedWave(r, i);
    if (!w) return true;
    const k = curved.length;
    const q = printer.steady(w.curve);
    const b = printer.steady(w.slope);
    const o = printer.steady(w.offset);
    start += `const cq${k}=Math.cos(2*${q}),sq${k}=Math.sin(2*${q});let cw${k}=0,sw${k}=0,cv${k}=0,sv${k}=0;`;
    fresh += `{const n=${i}*${i},p=${q}*n,r=${b}*${i},u=p+r,a=u+${o},l=_tp(${q},n,p)+_tp(${b},${i},r)+_se(p,r)+_se(u,${o}),e=l===l?l:0,C=BuiltIn.cos(a),D=BuiltIn.sin(a);cw${k}=C===0?0:C-D*e;sw${k}=D===0?0:D+C*e;}`;
    fresh += `{const n=2*${i}+1,p=${q}*n,a=p+${b},l=_tp(${q},n,p)+_se(p,${b}),e=l===l?l:0,C=Math.cos(a),D=Math.sin(a);cv${k}=C-D*e;sv${k}=D+C*e;}`;
    turn += `{const q=cw${k}*cv${k}-sw${k}*sv${k};sw${k}=sw${k}*cv${k}+cw${k}*sv${k};cw${k}=q;const v=cv${k}*cq${k}-sv${k}*sq${k};sv${k}=sv${k}*cq${k}+cv${k}*sq${k};cv${k}=v;}`;
    curved.push(`${w.f === "BuiltIn.sin" ? "sw" : "cw"}${k}`);
    return false;
  });
  const every = (curved.length > 0 ? 2 * REFRESH : REFRESH) - 1;
  const refresh = fresh ? `if(((${i}-lo)&${every})===0){${fresh}}` : "";
  if (fresh) step += `if(((${i}-lo)&${every})!==${every}){${turn}}`;

  const powers = p.powers.map((q) => printer.changing(q.value));
  const size = [...factors, ...powers].join("*") || "1";
  const swing = [
    ...p.waves.map((w, j) => `${w.f === "BuiltIn.sin" ? "s" : "c"}${j}`),
    ...curved,
    ...others.map((r) => printer.changing(r)),
  ].join("*");
  const inside = printer.takeInside();

  // Where the term is the carried product, times one whole number at most, the
  // digits below its last are known too. Adding them is what lets a series
  // such as cos x's, whose terms cancel, keep its digits at a large x.
  let below = "";
  const [only] = p.powers;
  const exactly =
    carried && !swing && real.length === 0 && p.powers.length <= 1;
  if (exactly && !only) below = "z+=X===0?Hl:_ld(Hl,X);";
  else if (
    exactly &&
    Math.abs(only.power) === 1 &&
    Number.isInteger(only.slope) &&
    Number.isInteger(only.offset)
  ) {
    const w = line(only.slope, only.offset);
    below =
      only.power > 0
        ? `if(X===0)z+=_tp(H,${w},m)+Hl*${w};`
        : `if(X===0){const q=H/${w},p=q*${w};z+=(q-m)+((H-p)-_tp(q,${w},p)+Hl)/${w};}`;
  }

  // Every later term is at most Q times the one before it, so what is left
  // is at most m·Q/(1 − Q). Stop once that cannot change the last digit.
  let stop = "";
  const canStop =
    settles &&
    (carried || real.length > 0) &&
    p.powers.every((q) => q.slope > 0);
  if (canStop) {
    const q = [
      carried ? "g" : "1",
      ...(real.length > 0 ? ["eg"] : []),
      ...p.chooses.map((n) => `(${printer.steady(n)}-${i})/(${i}+1)`),
      ...p.factorials.flatMap((f) =>
        Array.from(
          { length: f.slope },
          (_, j) => `1/(${line(f.slope, f.offset + j + 1)})`
        )
      ),
      ...p.powers
        .filter((w) => w.power > 0)
        .map((w) => {
          const v = line(w.slope, w.offset);
          return `(${v}>0?Math.pow(1+${w.slope}/${v},${w.power}):Infinity)`;
        }),
    ].join("*");
    const positive = p.powers
      .filter((w) => w.power < 0)
      .map((w) => `&&${line(w.slope, w.offset)}>0`)
      .join("");
    stop = `{const a=Math.abs(m),b=Math.abs(s)*${2 ** -56};if(a<=b${positive}){const Q=Math.abs(${q});if(Q<1&&a*Q<=b*(1-Q))break;}}`;
  }

  // With no last term, and nothing known about the terms, `_done` watches
  // how they die away.
  let watch = "";
  let settled = "";
  /** Past the largest number, ∞/∞ stands where next to nothing should. */
  let odd = "";
  if (endless) {
    const run = quietRun(p.direct, i);
    if (run === undefined) return "return NaN;";
    watch = `const W=_done(${run},0.98,0);let N=0;`;
    const m = swing ? `m*${swing}` : "m";
    odd = `if(${m}!==${m}&&W(NaN,0,0)>0)break;`;
    settled = `{const w=W(Math.abs(${m}),Math.abs(s)*${2 ** -56},${i});if(w>0&&s!==0)break;if(w<0||++N>${MOST_ALONE})return NaN;}`;
  }

  // Terms far past 10³⁰ that cancel to next to nothing leave only noise, even
  // with twice the usual digits. Drawing that noise takes longest of all.
  const cancels = below !== "" && !endless;
  const largest = cancels ? "{const a=Math.abs(m);if(a>M)M=a;}" : "";
  const noise = cancels
    ? `if(M>${2 ** 100}&&Math.abs(s+z)<M*${2 ** -90})return NaN;`
    : "";
  if (cancels) start += "let M=0;";
  const total = `${watch}for(let ${i}=lo;;){${refresh}${inside}const m=${size};${odd}${addTo("s", "z", swing ? `m*${swing}` : "m")}if(s-s!==0)return NaN;${below}${largest}if(${i}>=hi)break;${stop}${settled}${step}${i}++;}${noise}`;
  return `{${printer.before.join("")}${start}let s=0,z=0;${total}${addTo("S", "Z", `s*${scale}`)}${addTo("S", "Z", `z*${scale}`)}}`;
}

/**
 * A product, which is e to the total of its factors' logarithms where that
 * can be taken by blocks. Each factor is written 1 + r with r worked out on
 * its own, since 1 + r would lose the digits of a small r that the many
 * factors like it add back up.
 */
export function emitProduct(
  factor: Node,
  index: string,
  lowerBound: Node,
  tag: string,
  endless = false
): Out | undefined {
  if (!mentions(factor, index)) return undefined;
  const kept =
    !endless && lowerBound.t === "num" && isFixed(factor, index)
      ? emitKept(`_k${tag}`, factor, index, lowerBound.v, "product")
      : undefined;
  const blocks =
    emitVanishing(factor, index, tag, endless) ??
    emitLogs(factor, index, tag, endless, kept ? KEEP_BELOW : 1024);
  if (kept)
    return {
      outside: kept,
      body: `{let q=NaN;${blocks ?? ""}S=q===q?q:_k${tag}(hi);}`,
    };
  if (!blocks && !endless) return undefined;
  const run = quietRun(factor, index);
  if (endless && !blocks && run === undefined) return undefined;
  const none =
    endless && run !== undefined
      ? // Factors that close in on 1 at a steady rate until they are 1.
        `q=1;const W=_done(${run},0.5,1e-12);for(let ${index}=lo,N=0;;${index}++){const v=${print(factor)};if(v!==v&&W(v,0,0)>0)break;q*=v;const w=W(Math.abs(v-1),1.2e-16,0);if(w>0)break;if(w<0||q-q!==0||++N>${MOST_ALONE})return NaN;}`
      : "return NaN;";
  return {
    outside: "",
    body: `{let q=NaN;${blocks ?? ""}if(q!==q){${none}}S=q;}`,
    byBlocks: true,
  };
}

/** 1 + c·ρ^i and the like: past some i, no factor changes the total. */
function emitVanishing(
  factor: Node,
  index: string,
  tag: string,
  endless: boolean
): string | undefined {
  const parts = addends(factor);
  const steady = parts.filter(([n]) => !mentions(n, index));
  const moving = parts.filter(([n]) => mentions(n, index));
  if (steady.length !== 1 || moving.length === 0) return undefined;
  const [[one, sign]] = steady;
  if (!(one.t === "num" && one.v === 1 && sign === 1)) return undefined;
  const printer = new Printer(index, `${tag}v`);
  let last = "";
  for (const [n, sign] of moving) {
    const p = sortFactors(n, sign, index);
    if (p.powers.length + p.rest.length + p.waves.length > 0) return undefined;
    if (p.factorials.length + p.chooses.length > 0) return undefined;
    const { check, logs } = logParts(p, printer, true);
    const { at } = geometricParts(p, printer);
    last += check;
    last += `{const L=${logs};if(!(L<0))e=Infinity;else e=Math.max(e,lo+Math.ceil(Math.max(0,(Math.log(Math.abs(${printer.steady(p.scale)}*${at("lo")})/-Math.expm1(L))+42)/-L)));}`;
  }
  const most = endless ? 1e6 : "hi";
  const only =
    moving.length === 1 && sortFactors(moving[0][0], moving[0][1], index);
  if (!only || only.geometrics.length !== 1 || endless) {
    const term = printer.changing(factor);
    return `{${printer.before.join("")}let e=lo;${last}if(e<=${most}){let s=1;for(let ${index}=lo;${index}<=e;${index}++){${printer.takeInside()}s*=${term};}q=s-s===0?s:NaN;}}`;
  }
  // With one power it can be carried along. Where it grows, the product goes
  // past the largest number, and from there only its sign still changes.
  const { at } = geometricParts(only, printer);
  const c = printer.steady(only.scale);
  const start = `const r=(${at("(lo+1)")})/(${at("lo")});`;
  return `{${printer.before.join("")}let e=lo;${last}e=Math.min(e,hi);${start}let s=1,E=0;for(let ${index}=lo;${index}<=e;${index}++){if(((${index}-lo)&${REFRESH - 1})===0)E=${at(index)};const v=${c}*E;s*=1+v;E*=r;if((s===Infinity||s===-Infinity)&&Math.abs(v)>2&&Math.abs(r)>1){const k=hi-${index},a=v*r<0&&Math.ceil(k/2)%2!==0,b=v<0&&Math.floor(k/2)%2!==0;return a===b?s:-s;}}q=s-s===0?s:NaN;}`;
}

/** The factors of a product, each with what it is raised to. */
function factorsOf(
  n: Node,
  power: Node,
  out: [Node, Node][] = []
): [Node, Node][] {
  if (n.t === "neg") {
    out.push([num(-1), power]);
    return factorsOf(n.a, power, out);
  }
  if (n.t === "bin" && (n.op === "*" || n.op === "/")) {
    factorsOf(n.a, power, out);
    return factorsOf(n.b, n.op === "*" ? power : neg(power), out);
  }
  out.push([n, power]);
  return out;
}

function emitLogs(
  factor: Node,
  index: string,
  tag: string,
  endless: boolean,
  fewest: number
): string | undefined {
  const printer = new Printer(index, `${tag}p`);
  const logs: string[] = [];
  const breaks: Breaks = {
    code: [],
    order: 0,
    exponents: [],
    small: [],
    cuts: [],
  };
  const small: string[] = [];
  let steady: Node = num(1);
  // All of it as one fraction where it is one: 4i²/(4i² − 1) is close to 1,
  // and its factors are not.
  const all: [Node, Node][] = fraction(factor, index)
    ? [[factor, num(1)]]
    : factorsOf(factor, num(1));
  for (const [n, power] of all) {
    if (!mentions(n, index)) {
      steady = bin(power.t === "num" && power.v === 1 ? "*" : "/", steady, n);
      continue;
    }
    // Only ±1 so far, from × and ÷.
    const k = power.t === "num" ? power.v : 1;
    let r: Node;
    let found: Breaks | undefined;
    const parts = fraction(n, index);
    if (parts) {
      const [top, under] = parts;
      r = bin("/", asNode(minus(top, under), index), asNode(under, index));
      found = breaksOf(call("BuiltIn.log", n), index, printer);
    } else if (n.t === "call" && n.f === "BuiltIn.cos") {
      const half = call("BuiltIn.sin", bin("/", n.args[0], num(2)));
      r = bin("*", num(-2), bin("*", half, half));
      found = breaksOf(n.args[0], index, printer);
      found?.small.push({ of: n.args[0], most: 0.08, whole: true });
    } else return undefined;
    if (!found) return undefined;
    breaks.code.push(...found.code);
    small.push(...found.small.map((t) => blockTest(t, index, printer)));
    logs.push(`${k < 0 ? "-" : "+"}_l1(${printer.changing(r)})`);
  }
  if (logs.length === 0) return undefined;
  const inside = printer.takeInside();
  const whole = printer.changing(factor);
  const alone = printer.takeInside();
  const c = printer.steady(steady);
  if (endless && !(steady.t === "num" && steady.v === 1)) return undefined;
  const test = small.length > 0 ? `(c,h)=>${small.join("&&")}` : "undefined";
  return `if(hi-lo>=${endless ? 0 : fewest}){${printer.before.join("")}const z=[];${breaks.code.join("")}q=_gprod(${index}=>{${alone}return ${whole}},${index}=>{${inside}return ${logs.join("")}},${steady.t === "num" && steady.v === 1 ? 0 : `Math.log(Math.abs(${c}))`},lo,hi,z,${test});}`;
}

const minus = (a: Node[], b: Node[]) =>
  Array.from({ length: Math.max(a.length, b.length) }, (_, k) =>
    bin("-", a[k] ?? num(0), b[k] ?? num(0))
  );
