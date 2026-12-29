/**
 * The same term worked out with 32 digits, and how far off the ordinary 16
 * may be. In 1 − cos(1/i) or √(i² + 1) − i the leading digits cancel, more of
 * them the larger i is. Added one at a time these terms never get far enough
 * for that to show, but in a block a million of them share one rounding.
 */
import { type Node, bin, mentions, num, print } from "./ast";
import { polynomial } from "./smoothSum";

/**
 * Numbers here are pairs [h, l] that stand for h + l (Dekker's arithmetic).
 * Series are only used where their argument has been made small, and inverse
 * functions take one Newton step from the ordinary answer, which doubles its
 * digits.
 */
export const PRECISE_HELPERS = `
function _qa(a,b){const s=a[0]+b[0],u=s-a[0],e=(a[0]-(s-u))+(b[0]-u)+a[1]+b[1],h=s+e;return[h,e-(h-s)]}
function _qn(a){return[-a[0],-a[1]]}
function _qm(a,b){const p=a[0]*b[0],e=_tp(a[0],b[0],p)+a[0]*b[1]+a[1]*b[0],h=p+e;return[h,e-(h-p)]}
function _qd(a,b){const q=a[0]/b[0],r=_qa(a,_qn(_qm([q,0],b))),t=r[0]/b[0],h=q+t;return _qa([h,t-(h-q)],[_qa(r,_qn(_qm([t,0],b)))[0]/b[0],0])}
function _qs(a){if(!(a[0]>0))return[a[0]===0?0:NaN,0];const q=Math.sqrt(a[0]),r=_qa(a,_qn(_qm([q,0],[q,0])));return _qa([q,0],[r[0]/(2*q),0])}
function _qi(a,k){let r=[1,0],b=a,n=Math.abs(k);for(;n>0;n=Math.floor(n/2)){if(n%2===1)r=_qm(r,b);b=_qm(b,b);}return k<0?_qd([1,0],r):r}
const _q2=[0.6931471805599453,2.3190468138462996e-17],_qp=[1.5707963267948966,6.123233995736766e-17];
function _qe(a){
const k=Math.round(a[0]/_q2[0]),r=_qa(a,_qn(_qm([k,0],_q2))),x=[r[0]/64,r[1]/64];
let s=[0,0];
for(let j=14;j>0;j--)s=_qd(_qm(x,_qa([1,0],s)),[j,0]);
for(let j=0;j<6;j++)s=_qa(_qm(s,s),[2*s[0],2*s[1]]);
const v=_qa([1,0],s),m=Math.pow(2,k);return[v[0]*m,v[1]*m]}
function _ql(a){const y=Math.log(a[0]);if(!isFinite(y))return[y,0];return _qa([y,0],_qa(_qm(a,_qe([-y,0])),[-1,0]))}
function _qt(a){
const k=Math.round(a[0]/_qp[0]),r=_qa(_qa(a,_qn(_qm([k,0],_qp))),[k*1.4973849048591833e-33,0]),z=_qm(r,r);
let s=[0,0],c=[0,0];
for(let j=27;j>1;j-=2){s=_qn(_qd(_qm(z,_qa([1,0],s)),[j*(j-1),0]));}
for(let j=28;j>1;j-=2){c=_qn(_qd(_qm(z,_qa([1,0],c)),[j*(j-1),0]));}
s=_qa(r,_qm(r,s));c=_qa([1,0],c);
const n=((k%4)+4)%4;
return n===0?[s,c]:n===1?[c,_qn(s)]:n===2?[_qn(s),_qn(c)]:[_qn(c),s]}
function _qg(a){const y=Math.atan(a[0]),[s,c]=_qt([y,0]);return _qa([y,0],_qd(_qa(_qm(a,c),_qn(s)),_qa(c,_qm(a,s))))}
function _qh(a,k){const e=_qe(a),i=_qd([1,0],e),d=_qa(e,k?i:_qn(i));return[d[0]/2,d[1]/2]}
`;

// _qa _qn _qm _qd      a + b, −a, a·b, a/b
// _qs _qi _qe _ql     √a, a^k for a whole k, e^a, ln a
// _qt _qg _qh         [sin a, cos a], arctan a, cosh a (k = 1) or sinh a

const isOne = (n: Node) => n.t === "num" && n.v === 1;

/**
 * Whether leading digits can cancel far out: a sum that is not a polynomial,
 * or a logarithm of something near 1.
 */
export function mayCancel(n: Node, index: string): boolean {
  if (!mentions(n, index) || polynomial(n, index)) return false;
  switch (n.t) {
    case "neg":
      return mayCancel(n.a, index);
    case "bin":
      return (
        n.op === "+" ||
        n.op === "-" ||
        mayCancel(n.a, index) ||
        mayCancel(n.b, index)
      );
    case "call":
      return n.args.some((a) => mayCancel(a, index));
    default:
      return false;
  }
}

class Unknown extends Error {}

/** `n` with 32 digits, as code for a pair; undefined if a call has no such. */
export function precisely(n: Node, index: string): string | undefined {
  const go = (m: Node): string => {
    if (!mentions(m, index)) return exact(m);
    switch (m.t) {
      case "id":
        return `[${m.name},0]`;
      case "neg":
        return `_qn(${go(m.a)})`;
      case "bin":
        if (m.op === "**") return raise(m.a, m.b);
        if (m.op === "-") return `_qa(${go(m.a)},_qn(${go(m.b)}))`;
        return `${{ "+": "_qa", "*": "_qm", "/": "_qd" }[m.op]}(${go(m.a)},${go(m.b)})`;
      case "call":
        return apply(m.f, m.args);
      default:
        throw new Unknown();
    }
  };
  /** A part that does not change is taken as the 16 digits Desmos has. */
  const exact = (m: Node): string => {
    if (m.t === "bin" && m.op !== "**") return goSteady(m);
    return `[${print(m)},0]`;
  };
  const goSteady = (m: Extract<Node, { t: "bin" }>): string => {
    const [a, b] = [exact(m.a), exact(m.b)];
    if (m.op === "-") return `_qa(${a},_qn(${b}))`;
    return `${m.op === "+" ? "_qa" : m.op === "*" ? "_qm" : "_qd"}(${a},${b})`;
  };
  const raise = (a: Node, b: Node) => {
    if (b.t === "num" && Number.isInteger(b.v)) return `_qi(${go(a)},${b.v})`;
    return `_qe(_qm(${go(b)},_ql(${go(a)})))`;
  };
  const apply = (f: string, args: Node[]): string => {
    const [a, b] = args;
    switch (f) {
      case "BuiltIn.pow":
      case "Math.pow":
        return raise(a, b);
      case "Math.sqrt":
      case "BuiltIn.sqrt":
        return `_qs(${go(a)})`;
      case "Math.exp":
      case "BuiltIn.exp":
        return `_qe(${go(a)})`;
      case "Math.log":
      case "BuiltIn.log":
        return `_ql(${go(a)})`;
      case "BuiltIn.log_base":
        return `_qd(_ql(${go(a)}),_ql(${go(b)}))`;
      case "BuiltIn.sin":
        return `_qt(${go(a)})[0]`;
      case "BuiltIn.cos":
        return `_qt(${go(a)})[1]`;
      case "BuiltIn.tan":
        return `_qd(..._qt(${go(a)}))`;
      case "BuiltIn.sinh":
        return `_qh(${go(a)},0)`;
      case "BuiltIn.cosh":
        return `_qh(${go(a)},1)`;
      case "BuiltIn.tanh":
        return `_qd(_qh(${go(a)},0),_qh(${go(a)},1))`;
      case "Math.atan2":
        if (!isOne(b)) throw new Unknown();
        return `_qg(${go(a)})`;
      default:
        throw new Unknown();
    }
  };
  try {
    return go(n);
  } catch (e) {
    if (e instanceof Unknown) return undefined;
    throw e;
  }
}

/**
 * How far off `n` may be when worked out as usual, in units of 2^−53: each
 * step adds one rounding of its own to what its inputs bring along.
 */
export function roundingOf(n: Node, index: string): Node | undefined {
  const size = (m: Node): Node => ({ t: "call", f: "Math.abs", args: [m] });
  const plus = (a: Node, b: Node) => bin("+", a, b);
  const times = (a: Node, b: Node) =>
    isNone(a) || isNone(b) ? num(0) : bin("*", a, b);
  const isNone = (m: Node) => m.t === "num" && m.v === 0;
  const go = (m: Node): Node => {
    if (m.t === "num" || m.t === "id") return num(0);
    if (!mentions(m, index)) return size(m);
    if (m.t === "neg") return go(m.a);
    if (m.t === "bin" && m.op !== "**") {
      const { a, b } = m;
      const [ea, eb] = [go(a), go(b)];
      if (m.op === "+" || m.op === "-") return plus(plus(ea, eb), size(m));
      if (m.op === "*")
        return plus(size(m), plus(times(size(b), ea), times(size(a), eb)));
      const over = plus(ea, times(size(m), eb));
      return plus(size(m), isNone(over) ? over : bin("/", over, size(b)));
    }
    const args = m.t === "call" ? m.args : [m.a, m.b];
    const [a, b] = args;
    const ea = go(a);
    const f = m.t === "call" ? m.f : "Math.pow";
    const near = (k: Node) => plus(size(m), times(k, ea));
    switch (f) {
      case "BuiltIn.pow":
      case "Math.pow":
        if (mentions(b, index)) throw new Unknown();
        return near(times(size(b), bin("/", size(m), size(a))));
      case "Math.sqrt":
      case "BuiltIn.sqrt":
        return near(bin("/", num(0.5), size(m)));
      case "Math.log":
      case "BuiltIn.log":
        return near(bin("/", num(1), size(a)));
      case "Math.exp":
      case "BuiltIn.exp":
      case "BuiltIn.sinh":
      case "BuiltIn.cosh":
        return near(plus(size(m), num(1)));
      case "BuiltIn.sin":
      case "BuiltIn.cos":
      case "BuiltIn.tanh":
        return near(num(1));
      case "BuiltIn.tan":
        return near(plus(num(1), bin("*", m, m)));
      case "Math.atan2":
        if (!isOne(b)) throw new Unknown();
        return near(num(1));
      default:
        throw new Unknown();
    }
  };
  try {
    return go(n);
  } catch (e) {
    if (e instanceof Unknown) return undefined;
    throw e;
  }
}
