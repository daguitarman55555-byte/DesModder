import { type Node, bin, mentions, num, print } from "./ast";
import { isFixedPiece, type Piece, Printer } from "./pieces";
import { emitSmooth, emitWaves, SMOOTH_HELPERS } from "./smoothSum";

/**
 * Helpers the generated code calls. Kept as text because the code is compiled
 * by Desmos, in its worker and in the page, with nothing of ours in scope.
 *
 * _tp  the rounding error of p = a·b, exactly (Dekker's product).
 * _ta  the rounding error of a·b + c, worked out as p = a·b and s = p + c.
 * _geo 1 + r + … + r^(k−1) for r = p + e, given rk = r^k. Near r = 1 both
 *      1 − r^k and 1 − r lose their digits, so the top goes through expm1.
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
${SMOOTH_HELPERS}`;

/** Entries of a running total kept between calls: 8 MB at the most. */
const KEPT = 2 ** 20;
/** Fixed terms are kept up to here, and summed by blocks beyond. */
const KEEP_BELOW = 2 ** 16;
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
  tag: string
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
    const { check, ratio, at, real } = geometricParts(p, printer);
    // With one real exponent, every power goes through its logarithm.
    if (real.length > 0) {
      const { check, logs } = logParts(p, printer);
      return {
        outside: "",
        body: `{${wrap(printer, check)}const v=${at("lo")}*_geoL(${logs},hi-lo+1);${addTo("S", "Z", `v*${scale}`)}}`,
      };
    }
    const rk = p.geometrics
      .map(
        (g) => `Math.pow(${printer.steady(g.base!)},${wholeSlope(g.slope)!}*k)`
      )
      .join("*");
    return {
      outside: "",
      body: `{${wrap(printer, check)}${ratio}const k=hi-lo+1,A=${at("lo")};if(A===0&&g!==0)return NaN;const v=A*_geo(g,gl,k,${rk});${addTo("S", "Z", `v*${scale}`)}}`,
    };
  }

  const settles = p.rest.length === 0 && p.factorials.every((f) => f.power < 0);
  const shrinks = p.geometrics.length + p.factorials.length > 0;
  if (
    isFixedPiece(p, index) &&
    lowerBound.t === "num" &&
    !(settles && shrinks && p.waves.length === 0)
  ) {
    const blocks = emitSmooth(p, index, tag, "q", KEEP_BELOW);
    const kept = `_k${tag}(hi)`;
    const outside = emitKept(`_k${tag}`, p.direct, index, lowerBound.v, "sum");
    const ends = emitWaves(p, index, tag, "q", KEEP_BELOW);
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

  const blocks = emitSmooth(p, index, tag, "q");
  const running = emitRunning(p, index, printer, scale, settles);
  const ends = emitWaves(p, index, tag, "q");
  if (ends)
    return {
      outside: "",
      body: `{const all=hi;let q=0;${ends}${running}hi=all;${addTo("S", "Z", `q*${print(p.scale)}`)}}`,
    };
  return {
    outside: "",
    body: blocks
      ? `{let q=NaN;${blocks}if(q===q){${addTo("S", "Z", `q*${print(p.scale)}`)}}else${running}}`
      : running,
    byBlocks: blocks !== undefined,
  };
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

function logParts(p: Piece, printer: Printer) {
  let check = "";
  const logs = p.geometrics
    .map((g) => {
      const slope = printer.steady(g.slope);
      if (!g.base) return slope;
      const b = printer.steady(g.base);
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
  settles: boolean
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
  const refresh = fresh ? `if(((${i}-lo)&${REFRESH - 1})===0){${fresh}}` : "";
  if (fresh) step += `if(((${i}-lo)&${REFRESH - 1})!==${REFRESH - 1}){${turn}}`;

  const powers = p.powers.map((q) => printer.changing(q.value));
  const size = [...factors, ...powers].join("*") || "1";
  const swing = [
    ...p.waves.map((w, j) => `${w.f === "BuiltIn.sin" ? "s" : "c"}${j}`),
    ...p.rest.map((r) => printer.changing(r)),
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

  const total = `for(let ${i}=lo;;){${refresh}${inside}const m=${size};${addTo("s", "z", swing ? `m*${swing}` : "m")}if(s-s!==0)return NaN;${below}if(${i}>=hi)break;${stop}${step}${i}++;}`;
  return `{${printer.before.join("")}${start}let s=0,z=0;${total}${addTo("S", "Z", `s*${scale}`)}${addTo("S", "Z", `z*${scale}`)}}`;
}

/** The kept total of a product whose factors never change. */
export function emitProduct(
  factor: Node,
  index: string,
  lowerBound: Node,
  tag: string
): Out | undefined {
  if (lowerBound.t !== "num" || !mentions(factor, index)) return undefined;
  return {
    outside: emitKept(`_k${tag}`, factor, index, lowerBound.v, "product"),
    body: `S=_k${tag}(hi);`,
  };
}
