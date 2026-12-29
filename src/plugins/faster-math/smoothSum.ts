/**
 * Adding up many smooth terms from a few of them.
 *
 * Over m whole numbers in a row, there are 16 places, and 16 weights, that
 * give the total of any polynomial up to degree 31 exactly (Gauss's rule for
 * equally spaced points; the polynomials are Gram's). A term such as
 * 1/(i + x²) is not a polynomial, but how far it is from one is decided by
 * where in the complex plane it breaks down, here only i = −x². With that
 * point outside an ellipse around the block, whose half-axes add to ρ half
 * lengths, the error is below ρ^-32 or so of the total. So a block is used
 * only where every such point is far enough for that to be less than the
 * rounding of the sum itself. Otherwise the block is halved, and near a break
 * the terms are added one at a time.
 *
 * This file finds those points from the formula. A term whose points cannot
 * be listed is refused, since a spike between the 16 places would be missed.
 */
import {
  type Node,
  bin,
  COMPARISONS,
  id,
  mentions,
  neg,
  num,
  print,
  replaceParts,
} from "./ast";
import { type Piece, Printer } from "./pieces";
import { mayCancel, PRECISE_HELPERS, precisely, roundingOf } from "./precise";

/** Fewer terms than this are as quick to add as they are. */
export const FEWEST = 256;
/** Powers past this would need blocks too small to be worth it. */
const MOST_ORDER = 1000;
/** The same for waves, whose places are fixed. */
const MOST_WAVE_ORDER = 8;
const MOST_DEGREE = 8;

export const SMOOTH_HELPERS = `${PRECISE_HELPERS}
const _gr=new Map();
function _grule(m){
if(m>1099511627776){let r=_gr.get(m);if(!r){if(_gr.size>4096)_gr.clear();r=_grule(1099511627776).map((v,i)=>i%2?v*(m/1099511627776):v);_gr.set(m,r);}return r}
let r=_gr.get(m);if(r)return r;
if(_gr.size>4096)_gr.clear();
const n=16,b=[0];
for(let k=1;k<n;k++)b.push(k*k*(1-k/m*(k/m))/(4*k*k-1));
r=new Float64Array(2*n);
let total=0;
for(let i=0;i<n/2;i++){
let x=m<256?1:Math.cos(Math.PI*(i+0.75)/(n+0.5));
for(let t=0;t<200;t++){
let p=1,u=x,v=0,w=1;
for(let k=1;k<n;k++){const a=x*u-b[k]*p,c=u+x*w-b[k]*v;p=u;u=a;v=w;w=c;}
let e=0;
for(let j=0;j<i;j++)e+=1/(x-r[2*j])+1/(x+r[2*j]);
const s=u/(w-u*e);x-=s;if(Math.abs(s)<1e-15)break;}
let y=1,u=x,g=1,q=1;
for(let k=1;k<n;k++){g*=b[k];q+=u*u/g;const a=x*u-b[k]*y;y=u;u=a;}
r[2*i]=x;r[2*i+1]=1/q;r[2*(n-1-i)]=-x;r[2*(n-1-i)+1]=1/q;total+=2/q;}
for(let i=0;i<n;i++)r[2*i+1]*=m/total;
_gr.set(m,r);return r}
function _gfar(z,c,h,far){
far=Math.max(far,2+2*Math.min(Math.abs(c)/128,4096)/h);
for(let j=0;j<z.length;j+=2){
const x=(z[j]-c)/h,y=z[j+1]/h;
if(!(Math.hypot(x-1,y)+Math.hypot(x+1,y)>=far))return false;}
return true}
function _gsmall(g,c,h,most,whole){
const q=g(c),o=whole?0:q;
for(let k=-2;k<3;k++)if(!(Math.abs(g(c+h*k/2)-o)<=most))return false;
return true}
function _gclear(y,c,h){
for(let j=0;j<y.length;j+=2)if(!(Math.abs(y[j]-c)>=h||Math.abs(y[j+1])>1e-3*h))return false;
return true}
function _gsum(f,lo,hi,z,order,small,off,fine){
const far=order<=2?4.44:order<=8?5.68:Math.max(10,order/2);
const ok=m=>{const h=m/2,c=a+(m-1)/2;return _gfar(z,c,h,far)&&(small===undefined||small(c,h))};
const endless=hi===Infinity;
let s=0,e=0,a=lo,m=64,one=32,P=0,alone=0;
while(a<=hi){
const left=hi-a+1;
m=Math.min(4*m,left);
while(m>=32&&!ok(m))m=m>64?Math.ceil(m/2):0;
if(m>=32){
const r=_grule(m),h=m/2,c=a+(m-1)/2;
let A=0,F=f;
if(off){
let D=0,B=0;
for(let j=0;j<32;j+=2){const i=c+h*r[j];D+=r[j+1]*off(i);B+=r[j+1]*Math.abs(f(i));}
if(!(D*1.1e-16<=4e-16*Math.max(B,Math.abs(s)))){
if(!fine||!(D*1e-32<=2e-15*Math.max(B,Math.abs(s))))return NaN;
F=fine;}}
for(let j=0;j<32;j+=2){const t=r[j+1]*F(c+h*r[j]),T=s+t,U=T-s;e+=(s-(T-U))+(t-U);s=T;A+=Math.abs(t);}
a+=m;one=32;
if(endless){
const q=A/P;
if(q<0.9999&&A*q<=(1-q)*Math.abs(s)*1.4e-17)return s+e;
if(A===0){if(P>0)return NaN;if(a>1e9)return s+e;}
else if(a>1e300||(a>1e15&&q>0.99999))return NaN;
P=A;}
}else{
if(endless&&(alone+=one)>1e5)return NaN;
if(a>9e15){if(left<64)break;return NaN;}
const end=Math.min(a+one-1,hi);
for(;a<=end;a++){const t=f(a),T=s+t,U=T-s;e+=(s-(T-U))+(t-U);s=T;}
one=Math.min(2*one,1024);m=16;}
if(s-s!==0)return NaN;}
return s+e}
function _l1(r){return r>-1?Math.log1p(r):Math.log(-1-r)}
function _gprod(F,G,flat,lo,hi,z,small){
const ok=m=>{const h=m/2,c=a+(m-1)/2;return _gfar(z,c,h,5.68)&&(small===undefined||small(c,h))};
const endless=hi===Infinity;
let s=0,e=0,a=lo,m=64,one=32,P=0,alone=0,q=1;
const add=t=>{const T=s+t,U=T-s;e+=(s-(T-U))+(t-U);s=T};
while(a<=hi){
const left=hi-a+1;
m=Math.min(4*m,left);
while(m>=32&&!ok(m))m=m>64?Math.ceil(m/2):0;
if(m>=32){
const r=_grule(m),h=m/2,c=a+(m-1)/2;
let A=0;
for(let j=0;j<32;j+=2){const t=r[j+1]*G(c+h*r[j]);add(t);A+=Math.abs(t);}
if(m%2!==0&&F(Math.round(c))<0)q=-q;
if(flat!==0)add(flat*m);
a+=m;one=32;
if(endless){
const k=A/P;
if(k<0.9999&&A*k<=(1-k)*2.8e-17)break;
if(A===0){if(P>0)return NaN;if(a>1e9)break;}
else if(a>1e36||(a>1e15&&k>0.99999))return NaN;
P=A;}
}else{
if(endless&&(alone+=one)>1e5)return NaN;
if(a>9e15){if(left<64)break;return NaN;}
const end=Math.min(a+one-1,hi);
for(;a<=end;a++){q*=F(a);const u=Math.abs(q);if(!(u>1e-200&&u<1e200)){if(!(u>0&&u<Infinity))return q===0?0:NaN;add(Math.log(u));q=q<0?-1:1;}}
one=Math.min(2*one,1024);m=16;}
if(s-s!==0)return NaN;}
return q*Math.exp(s)*(1+e)}
function _turn(w,wl,i,c,alt){
const l=w*i,h=l+c,e=_ta(w,i,l,c,h)+wl*i,o=alt&&i%2!==0?-1:1,X=o*Math.cos(h),Y=o*Math.sin(h);
if(Math.abs(e)<1e-8)return[X-Y*e,Y+X*e];
const x=Math.cos(e),y=Math.sin(e);return[X*x-Y*y,Y*x+X*y]}
function _gwave(f,z,lo,hi,order,w,wl,c,alt,im,E,lam,small){
const T=2*Math.PI,K=Math.round(w/T+(alt?0.5:0))-(alt?0.5:0);
const t=w-K*T-_tp(K,T,K*T)-K*2.4492935982947064e-16+wl;
const all=hi;
if(lam<0){
const H=lo+Math.ceil((60+1.3*order*Math.log(1+(60+8*order)/-lam))/-lam);
if(H<hi){
hi=H;
for(let j=0;j<z.length;j+=2)if(!(z[j]<H-1||Math.abs(z[j+1])>1))return;}}
const end=hi<all?[hi+1,0]:_gend(f,z,lo,hi,order,w,wl,c,alt,im,t,E,lam,small);
const slow=Math.abs(t)+Math.abs(lam);
const near=end&&end[0]-lo>1e6&&hi===Infinity?undefined:end;
if(!(slow<0.2)||(hi===Infinity&&!end&&slow!==0))return near;
const a=lo+64,b=end?end[0]-1:hi;
if(b-a<256)return near;
let i0=0,C=0,S=0;
const at=i=>{
[C,S]=_turn(w,wl,i,c,alt);i0=i;};
at(a);
const g=im?i=>{const q=t*(i-i0);return f(i)*E(i)*(S*Math.cos(q)+C*Math.sin(q))}
:i=>{const q=t*(i-i0);return f(i)*E(i)*(C*Math.cos(q)-S*Math.sin(q))};
const mid=_gsum(g,a,b,z,Math.max(order,3),(m,h)=>{if(slow!==0&&!(slow*h<=5))return false;if(small&&!small(m,h))return false;if(slow!==0)at(Math.round(m));return true});
return mid===mid?[a,mid+(end?end[1]:0)]:near}
function _gend(f,z,lo,hi,order,w,wl,c,alt,im,t,E,lam,small){
const q0=Math.hypot(t,lam);
if(!(q0>1e-15)||(hi===Infinity&&lam>0))return;
const s=Math.max(1,Math.round(Math.PI/q0)),grow=Math.exp(lam*s);
const x=grow*Math.cos(s*t),y=grow*Math.sin(s*t),n=(1-x)*(1-x)+y*y;
const d=Math.max((order<=2?100:200)*s*grow/Math.sqrt(n),30*s);
let a=lo+1;
for(let j=0;j<z.length;j+=2){
if(z[j]!==z[j]||z[j+1]!==z[j+1])return;
const v=z[j+1]/d;
if(v*v<1){const r=d*Math.sqrt(1-v*v);if(z[j]-r<hi+15*s)a=Math.max(a,z[j]+r);}}
a=Math.ceil(a);
if(!(hi-a>=100+56*s))return;
if(small){
a=Math.max(a,2*Math.ceil(d));
while(a<hi&&!small(a,a/2))a*=2;
const most=hi===Infinity?a*a*a:hi;
if(!(hi-a>=100+56*s&&small(most,most/2)&&small(Math.sqrt(a*most),a/2)))return;}
if(hi===Infinity&&lam===0){
const k=Math.max(a,1000),u=Math.abs(f(k*k)),v=Math.abs(f(Math.pow(k,4))),g=Math.abs(f(Math.pow(k,8)));
if(!(g===0||(g<=0.7*v&&v<=0.7*u)))return;}
const p=(x*(1-x)-y*y)/n,q=y/n,g=new Float64Array(14);
const from=A=>{
let R=0,I=0;
const few=s>64?_grule(s):undefined,places=few?16:s;
const [C0,S0]=few?_turn(w,wl,A,c,alt):[0,0];
for(let r=0;r<places;r++){
const i=few?A+(s-1)/2+s/2*few[2*r]:A+r;
for(let k=0;k<14;k++)g[k]=f(i+s*k);
for(let k=1;k<14;k++)for(let j=13;j>=k;j--)g[j]-=g[j-1];
let u=g[13],v=0;
for(let k=12;k>=0;k--){const e=u*p-v*q+g[k];v=u*q+v*p;u=e;}
let C,S;
if(few){const h=t*(i-A),X=Math.cos(h),Y=Math.sin(h),m=few[2*r+1];C=m*(C0*X-S0*Y);S=m*(S0*X+C0*Y);}
else [C,S]=_turn(w,wl,i,c,alt);
const m=E(i);C*=m;S*=m;
R+=u*C-v*S;I+=u*S+v*C;}
return im?(I*(1-x)+R*y)/n:(R*(1-x)-I*y)/n};
const total=hi===Infinity?from(a):from(a)-from(hi+1);
return total===total?[a,total]:undefined}
function _grw(z,w,k){
for(let j=0;j<w.length;j+=2){
const r=Math.pow(Math.hypot(w[j],w[j+1]),k),t=k*Math.atan2(w[j+1],w[j]);
z.push(r*Math.cos(t),r*Math.sin(t));}}
function _gr1(z,a,b){if(a!==0)z.push(-b/a,0)}
function _gr2(z,a,b,c){
if(a===0)return _gr1(z,b,c);
const d=b*b-4*a*c;
if(d<0){const y=Math.sqrt(-d)/(2*a);z.push(-b/(2*a),y,-b/(2*a),-y);return;}
const q=-(b+(b<0?-1:1)*Math.sqrt(d))/2;
z.push(q/a,0);if(q!==0)z.push(c/q,0)}
function _grk(z,k,a,c){
if(a===0)return;
const q=-c/a,r=Math.pow(Math.abs(q),1/k);
for(let j=0;j<k;j++){const t=((q<0?1:0)+2*j)*Math.PI/k;z.push(r*Math.cos(t),r*Math.sin(t));}}
function _grp(z,p){
const n=p.length-1,l=p[n];
if(l===0){z.push(NaN,NaN);return;}
let R=0;
for(let k=0;k<n;k++)R=Math.max(R,Math.pow(Math.abs(p[k]/l),1/(n-k)));
const X=[],Y=[];
for(let j=0;j<n;j++){X.push(R*Math.cos(2*Math.PI*j/n+0.4));Y.push(R*Math.sin(2*Math.PI*j/n+0.4));}
let step=1;
for(let t=0;t<80&&step>1e-6;t++){
step=0;
for(let j=0;j<n;j++){
const x=X[j],y=Y[j];
let u=1,v=0,c=1,d=0;
for(let k=n-1;k>=0;k--){const w=u*x-v*y+p[k]/l;v=u*y+v*x;u=w;}
for(let k=0;k<n;k++)if(k!==j){const A=x-X[k],B=y-Y[k],w=c*A-d*B;d=c*B+d*A;c=w;}
const q=c*c+d*d;
if(q===0)continue;
const dx=(u*c+v*d)/q,dy=(v*c-u*d)/q;
X[j]-=dx;Y[j]-=dy;step=Math.max(step,Math.hypot(dx,dy)/(Math.hypot(x,y)+1e-300));}}
for(let j=0;j<n;j++)if(step<1e-3)z.push(X[j],Y[j]);else z.push(NaN,NaN)}
`;

// _grule(m)   the 16 places and weights for m terms in a row, on [−1, 1].
//             Each place is found with the earlier ones divided out, starting
//             from the far end, so none is found twice however few the terms.
// _gfar       whether every break z lies outside the ellipse around a block.
//             A place among large numbers is itself rounded, which matters
//             next to a break, so those terms are added one at a time too.
// _gsum       the total of f from lo to hi, in the largest blocks allowed. With
//             no last term it stops once what is left cannot change the last
//             digit: far from every break, each block is at most q times the
//             one before. A total that does not settle is NaN.
// _l1         ln |1 + r|.
// _gprod      e to the total of G = ln |F| less `flat`, by the same blocks.
// _turn       cos and sin of w·i + c, with what rounding took off the angle.
// _gwave      the total of f(i)·sin or cos(wi + c), and (−1)^i if alt, from
//             some a on, as [a, total]. See emitWaves. Near a multiple of
//             2π the terms swing slowly, and blocks take what is before the
//             ends: with at most 5 radians either way from its middle, a
//             wave stays below e^10 on the ellipse and is as good as smooth.
// _gend       those two ends. For a wave that needs s terms to turn half way
//             round, the s sums it splits into are smooth in where they start
//             and go through _grule themselves. E(i) is a power ρ^i in front
//             of the wave and lam is ln ρ.
// _gclear     whether a block has no change of formula inside it.
// _gsmall     whether g stays within `most` over a block: of its middle value,
//             or of 0 if `whole`.
// _gr1, 2, k  push the zeros of ax + b, ax² + bx + c and ax^k + c onto z.
// _grw        push the k-th power of each of w.
// _grp        the same for any polynomial (Durand and Kerner's method). Zeros
//             it cannot settle become NaN, which no block is far from.

/** Coefficients of `n` as a polynomial in the index, lowest power first. */
export function polynomial(n: Node, index: string): Node[] | undefined {
  if (!mentions(n, index)) return [n];
  if (n.t === "id") return [num(0), num(1)];
  if (n.t === "neg") return polynomial(n.a, index)?.map(neg);
  const raised = power(n);
  if (raised) {
    const { base, exponent } = raised;
    if (exponent.t !== "num" || !Number.isInteger(exponent.v)) return;
    if (exponent.v < 1 || exponent.v > MOST_DEGREE) return;
    const p = polynomial(base, index);
    if (!p) return;
    let out: Node[] | undefined = p;
    for (let j = 1; out && j < exponent.v; j++) out = multiply(out, p);
    return out;
  }
  if (n.t !== "bin") return;
  const a = polynomial(n.a, index);
  const b = polynomial(n.b, index);
  if (!a || !b) return;
  switch (n.op) {
    case "+":
    case "-":
      return Array.from({ length: Math.max(a.length, b.length) }, (_, k) =>
        bin(n.op as "+" | "-", a[k] ?? num(0), b[k] ?? num(0))
      );
    case "*":
      return multiply(a, b);
    case "/":
      return b.length === 1 ? a.map((c) => bin("/", c, b[0])) : undefined;
  }
}

const isZero = (n: Node) => n.t === "num" && n.v === 0;

function multiply(a: Node[], b: Node[]): Node[] | undefined {
  if (a.length + b.length - 2 > MOST_DEGREE) return;
  const out: Node[] = Array.from({ length: a.length + b.length - 1 }, () =>
    num(0)
  );
  a.forEach((x, i) =>
    b.forEach((y, j) => {
      if (!isZero(x) && !isZero(y))
        out[i + j] = bin("+", out[i + j], bin("*", x, y));
    })
  );
  return out;
}

/** A polynomial in the index, from its coefficients (Horner's scheme). */
export const asNode = (p: Node[], index: string): Node =>
  p.reduceRight((sum, c) => bin("+", bin("*", sum, id(index)), c), num(0));

/** `n` as one polynomial over another. */
export function fraction(n: Node, index: string): [Node[], Node[]] | undefined {
  const p = polynomial(n, index);
  if (p) return [p, [num(1)]];
  if (n.t === "neg") {
    const a = fraction(n.a, index);
    return a && [a[0].map(neg), a[1]];
  }
  const raised = power(n);
  if (raised) {
    const { base, exponent } = raised;
    if (exponent.t !== "num" || !Number.isInteger(exponent.v)) return;
    const k = Math.abs(exponent.v);
    if (k < 1 || k > MOST_DEGREE) return;
    const a = fraction(base, index);
    if (!a) return;
    let out: [Node[], Node[]] | undefined = a;
    for (let j = 1; out && j < k; j++) out = pair(out, a);
    return out && exponent.v < 0 ? [out[1], out[0]] : out;
  }
  if (n.t !== "bin" || n.op === "**") return;
  const a = fraction(n.a, index);
  const b = fraction(n.b, index);
  if (!a || !b) return;
  if (n.op === "*") return pair(a, b);
  if (n.op === "/") return pair(a, [b[1], b[0]]);
  const over = multiply(a[1], b[1]);
  const left = multiply(a[0], b[1]);
  const right = multiply(b[0], a[1]);
  if (!over || !left || !right) return;
  const { op } = n;
  const top = Array.from(
    { length: Math.max(left.length, right.length) },
    (_, k) => bin(op, left[k] ?? num(0), right[k] ?? num(0))
  );
  return [top, over];
}

function pair(
  a: [Node[], Node[]],
  b: [Node[], Node[]]
): [Node[], Node[]] | undefined {
  const top = multiply(a[0], b[0]);
  const over = multiply(a[1], b[1]);
  return top && over && [top, over];
}

function power(n: Node): { base: Node; exponent: Node } | undefined {
  if (n.t === "bin" && n.op === "**") return { base: n.a, exponent: n.b };
  if (n.t !== "call") return;
  if (n.f === "BuiltIn.pow" || n.f === "Math.pow")
    return { base: n.args[0], exponent: n.args[1] };
  if (n.f === "BuiltIn.square") return { base: n.args[0], exponent: num(2) };
  if (n.f === "Math.sqrt" || n.f === "BuiltIn.sqrt")
    return { base: n.args[0], exponent: num(0.5) };
}

/** Calls that never break down, so only how much they swing matters. */
const WHOLE = new Set([
  "BuiltIn.sin",
  "BuiltIn.cos",
  "Math.exp",
  "Math.expm1",
  "BuiltIn.sinh",
  "BuiltIn.cosh",
]);
/** Calls that break down no nearer to 0 than 1. */
const ROUND_ZERO = new Set([
  "BuiltIn.tan",
  "BuiltIn.tanh",
  "Math.asin",
  "Math.acos",
  // Desmos writes arctan g as atan2(g, 1).
  "Math.atan2",
]);

const LOGS = new Set(["BuiltIn.log", "Math.log", "BuiltIn.log_base"]);

export interface Breaks {
  /** Statements that push each point's two coordinates onto z. */
  code: string[];
  /** How fast the term can grow, as numbers and as steady exponents. */
  order: number;
  exponents: Node[];
  /**
   * What sines and such are taken of. A smooth g at most doubles or so a few
   * times over between a block and the ellipse around it, so where it swings
   * by at most 0.3, sin g stays below 20 there, and arctan g is far from its
   * breaks at ±i where g is at most 0.08.
   */
  small: { of: Node; most: number; whole: boolean }[];
  /**
   * The same for y: places where a condition or a |…| changes over. The term
   * does not break there, but it is one formula on one side and another past
   * it, so a block must end at them.
   */
  cuts: string[];
}

const COMPLEX_ARCTAN = "Math.atan2";
/** Calls that switch where the difference of their two inputs is zero. */
const PICKS = new Set(["Math.max", "Math.min", ...COMPARISONS]);

const CHOOSERS = new Set(["_if", "_and", "_or"]);
const isOne = (n: Node) => n.t === "num" && n.v === 1;

/** Code that pushes the zeros of the polynomial `p` onto the list `into`. */
function findZeros(into: string, p: Node[], printer: Printer): string {
  while (p.length > 1 && isZero(p[p.length - 1])) p.pop();
  // Several zeros in one place are slow to find, and 0 is easy to see.
  const none = p.findIndex((q) => !isZero(q));
  if (none > 0)
    return `${into}.push(0,0);${findZeros(into, p.slice(none), printer)}`;
  const c = p.map((q) => printer.steady(q));
  const k = p.length - 1;
  if (k === 0) return "";
  if (k === 1) return `_gr1(${into},${c[1]},${c[0]});`;
  if (k === 2) return `_gr2(${into},${c[2]},${c[1]},${c[0]});`;
  if (p.slice(1, -1).every(isZero))
    return `_grk(${into},${k},${c[k]},${c[0]});`;
  return `_grp(${into},[${c.join(",")}]);`;
}

/** `n` with i = w^q, for the least q ≤ 6 that leaves no root of i; w is named as i was. */
function inRoots(n: Node, index: string): { n: Node; q: number } | undefined {
  const exponents: number[] = [];
  const isIndex = (m: Node) => m.t === "id" && m.name === index;
  replaceParts(n, (m) => {
    const raised = power(m);
    if (raised && isIndex(raised.base) && raised.exponent.t === "num")
      exponents.push(raised.exponent.v);
    return undefined;
  });
  for (let q = 2; q <= 6; q++) {
    if (!exponents.every((e) => Number.isInteger(e * q))) continue;
    return {
      q,
      n: replaceParts(n, (m) => {
        if (isIndex(m)) return bin("**", m, num(q));
        const raised = power(m);
        if (!raised || !isIndex(raised.base) || raised.exponent.t !== "num")
          return undefined;
        const k = raised.exponent.v * q;
        const w = bin("**", raised.base, num(Math.abs(k)));
        return k < 0 ? bin("/", num(1), w) : w;
      }),
    };
  }
  return undefined;
}

class Refused extends Error {}

/** Where `term` breaks down, or undefined if that cannot be listed. */
export function breaksOf(
  term: Node,
  index: string,
  printer: Printer
): Breaks | undefined {
  const out: Breaks = {
    code: [],
    order: 0,
    exponents: [],
    small: [],
    cuts: [],
  };
  /** The places where `n` is zero, or breaks down itself. */
  const zeros = (n: Node) => {
    if (!mentions(n, index)) return;
    if (n.t === "neg") {
      zeros(n.a);
      return;
    }
    if (n.t === "bin" && (n.op === "*" || n.op === "/")) {
      zeros(n.a);
      zeros(n.b);
      return;
    }
    const raised = power(n);
    if (raised && !mentions(raised.exponent, index)) {
      raise(raised.exponent);
      zeros(raised.base);
      return;
    }
    const parts = fraction(n, index);
    if (parts) {
      parts.forEach(zerosOf);
      return;
    }
    // With roots of i in it, a fraction in w = i^(1/q): i breaks at w^q.
    const roots = inRoots(n, index);
    const inW = roots && fraction(roots.n, index);
    if (!inW) throw new Refused();
    out.code.push(
      "z.push(0,0);{const w=[];",
      ...inW.map((p) => findZeros("w", p, printer)),
      `_grw(z,w,${roots.q});}`
    );
    out.order += Math.ceil((inW[0].length + inW[1].length) / roots.q);
  };
  const zerosOf = (p: Node[]) => {
    while (p.length > 1 && isZero(p[p.length - 1])) p.pop();
    out.order += p.length - 1;
    out.code.push(findZeros("z", p, printer));
  };
  const cut = (u: Node) => {
    if (!mentions(u, index)) return;
    const parts = fraction(u, index);
    if (!parts) throw new Refused();
    out.cuts.push(...parts.map((p) => findZeros("y", p, printer)));
  };
  const raise = (exponent: Node) => {
    if (exponent.t === "num") out.order += Math.abs(exponent.v);
    else out.exponents.push(exponent);
  };
  const walk = (n: Node) => {
    if (!mentions(n, index)) return;
    if (n.t === "id") {
      out.order++;
      return;
    }
    if (n.t === "neg") {
      walk(n.a);
      return;
    }
    if (n.t === "bin" && n.op !== "**") {
      walk(n.a);
      if (n.op === "/") zeros(n.b);
      else walk(n.b);
      return;
    }
    const p = polynomial(n, index);
    if (p) {
      out.order += p.length - 1;
      return;
    }
    const raised = power(n);
    if (raised) {
      if (mentions(raised.exponent, index)) throw new Refused();
      raise(raised.exponent);
      zeros(raised.base);
      return;
    }
    if (n.t === "call" && LOGS.has(n.f)) {
      if (n.args.slice(1).some((a) => mentions(a, index))) throw new Refused();
      zeros(n.args[0]);
      return;
    }
    if (n.t === "call" && n.f === COMPLEX_ARCTAN && isOne(n.args[1])) {
      // arctan u breaks where u = ±i, which can be listed for a fraction.
      const [u] = n.args;
      const parts = fraction(bin("+", num(1), bin("*", u, u)), index);
      if (parts) {
        parts.forEach(zerosOf);
        return;
      }
    }
    if (n.t === "call" && (n.f === "Math.abs" || n.f === "BuiltIn.sign")) {
      cut(n.args[0]);
      walk(n.args[0]);
      return;
    }
    if (n.t === "call" && PICKS.has(n.f) && n.args.length === 2) {
      cut(bin("-", n.args[0], n.args[1]));
      if (!COMPARISONS.has(n.f)) n.args.forEach(walk);
      return;
    }
    if (n.t === "call" && CHOOSERS.has(n.f)) {
      n.args.forEach(walk);
      return;
    }
    if (n.t === "call" && (WHOLE.has(n.f) || ROUND_ZERO.has(n.f))) {
      const [of, over] = n.args;
      if (over && !isOne(over)) throw new Refused();
      const whole = !WHOLE.has(n.f);
      out.small.push({ of, most: whole ? 0.08 : 0.3, whole });
      walk(of);
      return;
    }
    throw new Refused();
  };
  try {
    walk(term);
  } catch (e) {
    if (e instanceof Refused) return undefined;
    throw e;
  }
  return out.order > MOST_ORDER ? undefined : out;
}

/** The part of a piece that is neither a wave nor (−1)^i. */
const calmPart = (p: Piece) =>
  [...p.powers.map((q) => q.value), ...p.rest].reduce(
    (a, b) => bin("*", a, b),
    num(1)
  );

/**
 * A smooth factor times one wave, a sign that alternates, or both. With
 * z = e^(iw), adding by parts turns the sum of g(i)·z^i over a whole range
 * into its two ends: Σ_k (z/(1−z))^k Δ^k g / (1−z) at the first place, less
 * the same just past the last. What is left out after 14 of these is at most
 * 14!/(d·|1−z|)^14 of the first, for d the distance to the nearest break, so
 * the terms are added one at a time until d is large enough. For a slow wave
 * |1−z| is small; every s-th term is then taken together, with s·w near π.
 *
 * The statements lower `hi` to the terms still to be added and set `into` to
 * the total of the others.
 */
export function emitWaves(
  p: Piece,
  index: string,
  tag: string,
  into: string,
  endless = false,
  fewest = FEWEST
): string | undefined {
  const { geometrics, waves } = p;
  if (p.factorials.length + p.chooses.length > 0) return;
  if (waves.length > 1) return;
  if (waves.length + geometrics.length === 0) return;
  const printer = new Printer(index, `${tag}w`);
  const calm = calmPart(p);
  const breaks = breaksOf(calm, index, printer);
  if (!breaks || breaks.cuts.length > 0) return;
  const term = printer.changing(calm);
  const inside = printer.takeInside();
  const small = smallTest(breaks, index, printer);
  const [wave] = waves;
  const w = wave ? printer.steady(wave.slope) : "0";
  const low = wave?.low ? printer.steady(wave.low) : "0";
  const c = wave ? printer.steady(wave.offset) : "0";
  const order = orderOf(breaks, printer);
  const logs: string[] = [];
  const powers: string[] = [];
  let signs = "";
  for (const { base, slope, offset } of geometrics) {
    const k = printer.steady(slope);
    const o = printer.steady(offset);
    if (!base) {
      logs.push(k);
      powers.push(`Math.exp(${k}*i+${o})`);
      continue;
    }
    const b = printer.steady(base);
    signs += `if(${b}===0)ok=false;if(${b}<0){if(!(Number.isInteger(${k})&&Number.isInteger(${o})))ok=false;if(${k}%2!==0)al=!al;if(${o}%2!==0)sg=-sg;}`;
    if (base.t === "num" && base.v === -1) continue;
    logs.push(`${k}*Math.log(Math.abs(${b}))`);
    powers.push(`Math.pow(Math.abs(${b}),${k}*i+${o})`);
  }
  const E = powers.length > 0 ? `i=>${powers.join("*")}` : "i=>1";
  // Past the largest number, Desmos's own total is infinite or undefined too,
  // and its loop would find that out one term at a time.
  const over =
    powers.length > 0 && !endless
      ? `if(lam>0&&E(hi)===Infinity){const v=f(hi)*sg*(${printer.steady(p.scale)});if(v===v&&v!==0)return ${wave ? "undefined" : "al?undefined:v*Infinity"};}`
      : "";
  // A power that grows, or a wave that does not die away, has no total.
  const none = endless ? "else return NaN;" : "";
  return `if(hi-lo>=${endless ? 0 : fewest}){${printer.before.join("")}const o=${order};let ok=true,al=false,sg=1;${signs}if(ok&&o<=${MOST_WAVE_ORDER}){const z=[];${breaks.code.join("")}const f=${index}=>{${inside}return ${term}},E=${E},lam=${logs.join("+") || "0"};${over}const r=_gwave(f,z,lo,hi,o,${w},${low},${c},al,${wave?.f === "BuiltIn.sin"},E,lam,${small});if(r){hi=r[0]-1;${into}=sg*r[1];}${none}}}`;
}

export function blockTest(
  { of, most, whole }: Breaks["small"][number],
  index: string,
  printer: Printer
) {
  const value = printer.changing(of);
  return `_gsmall(${index}=>{${printer.takeInside()}return ${value}},c,h,${most},${whole})`;
}

/** The function of a block that says whether it is calm enough, if any. */
function smallTest(breaks: Breaks, index: string, printer: Printer) {
  const tests = breaks.small.map((t) => blockTest(t, index, printer));
  if (breaks.cuts.length > 0) tests.unshift("_gclear(y,c,h)");
  return tests.length > 0 ? `(c,h)=>${tests.join("&&")}` : "undefined";
}

const orderOf = (breaks: Breaks, printer: Printer) =>
  [
    `${breaks.order}`,
    ...breaks.exponents.map((e) => `Math.abs(${printer.steady(e)})`),
  ].join("+");

/**
 * Statements that set `into` to the piece's total, less its scale, when there
 * are enough terms, and leave it alone otherwise.
 */
export function emitSmooth(
  p: Piece,
  index: string,
  tag: string,
  into: string,
  endless = false,
  fewest = FEWEST
): string | undefined {
  const printer = new Printer(index, `${tag}s`);
  if (p.geometrics.length + p.factorials.length > 0) return;
  if (p.chooses.length + p.waves.length > 0) return;
  const breaks = breaksOf(p.direct, index, printer);
  if (!breaks) return;
  const term = printer.changing(p.direct);
  const inside = printer.takeInside();
  const order = orderOf(breaks, printer);
  const test = smallTest(breaks, index, printer);
  const before = printer.before.join("");
  let exact = "";
  if (mayCancel(p.direct, index)) {
    const off = roundingOf(p.direct, index);
    const fine = precisely(p.direct, index);
    // Not known how to tell, so not known to be right.
    if (!off) return;
    exact = `,${index}=>${print(off)},${fine ? `${index}=>${fine}[0]` : "undefined"}`;
  }
  const cuts =
    breaks.cuts.length > 0 ? `const y=[];${breaks.cuts.join("")}` : "";
  return `if(hi-lo>=${endless ? 0 : fewest}){${before}const o=${order};if(o<=${MOST_ORDER}){${cuts}const z=[];${breaks.code.join("")}${into}=_gsum(${index}=>{${inside}return ${term}},lo,hi,z,o,${test}${exact});}}`;
}
