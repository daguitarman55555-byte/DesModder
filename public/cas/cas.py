"""
SymPy behind the extension's own engine (Rafael, 2026-12-14: "a hybrid so
that sympy covers what we don't"). The TypeScript engine answers first; a
row it gives up on is sent here, as a JSON tree in the extension's own
function names, and the answer comes back the same way, or not at all.

Trees: ["n", "3/4"] a number, ["s", "x"] a symbol, ["f", name, args...] a
call, ["+", ...], ["*", ...], ["^", a, b], ["-", a], ["!", a]. Nothing is
parsed with eval: every node is built from a table, and an answer holding
anything outside the table (an unevaluated Integral, a Piecewise, a
hyper beyond the named shapes, I) is refused rather than sent back half understood.
"""

import json
import sympy as sp

SYMBOLS = {}


def symbol(name):
    if name not in SYMBOLS:
        SYMBOLS[name] = sp.Symbol(name, real=True)
    return SYMBOLS[name]


def bernoulli_number(n):
    # The extension's B_1 is -1/2; SymPy's (since 1.12) is +1/2.
    return sp.Rational(-1, 2) if n == 1 else sp.bernoulli(n)


IN = {
    "sin": sp.sin, "cos": sp.cos, "tan": sp.tan, "cot": sp.cot,
    "sec": sp.sec, "csc": sp.csc,
    "arcsin": sp.asin, "arccos": sp.acos, "arctan": sp.atan,
    "arccot": sp.acot, "arcsec": sp.asec, "arccsc": sp.acsc,
    "sinh": sp.sinh, "cosh": sp.cosh, "tanh": sp.tanh, "coth": sp.coth,
    "sech": sp.sech, "csch": sp.csch,
    "arcsinh": sp.asinh, "arccosh": sp.acosh, "arctanh": sp.atanh,
    "arccoth": sp.acoth, "arcsech": sp.asech, "arccsch": sp.acsch,
    "exp": sp.exp, "ln": sp.log, "sqrt": sp.sqrt, "abs": sp.Abs,
    "sign": sp.sign, "floor": sp.floor, "ceil": sp.ceiling,
    "log": lambda x, b=None: sp.log(x, 10) if b is None else sp.log(x, b),
    "logbase": lambda b, x: sp.log(x, b),
    "nthroot": lambda x, n: sp.root(x, n),
    "Gamma": sp.gamma, "lnGamma": sp.loggamma, "psi": sp.digamma,
    "Polygamma": sp.polygamma, "Beta": sp.beta,
    "Gamma_inc": sp.uppergamma, "gamma_inc": sp.lowergamma,
    "zeta": sp.zeta, "HurwitzZeta": sp.zeta,
    "erf": sp.erf, "erfc": sp.erfc, "erfi": sp.erfi,
    "Si": sp.Si, "Ci": sp.Ci, "Shi": sp.Shi, "Chi": sp.Chi,
    "Ei": sp.Ei, "li": sp.li, "ExpIntE": sp.expint,
    "FresnelS": sp.fresnels, "FresnelC": sp.fresnelc,
    "Li_2": lambda z: sp.polylog(2, z), "Li_3": lambda z: sp.polylog(3, z),
    "Li_4": lambda z: sp.polylog(4, z), "PolyLog": sp.polylog,
    "W_0": sp.LambertW, "LambertW": lambda k, x: sp.LambertW(x, k),
    "EllipticK": sp.elliptic_k,
    "BesselJ": sp.besselj, "BesselY": sp.bessely,
    "BesselI": sp.besseli, "BesselK": sp.besselk,
    "SphJ": sp.jn, "SphY": sp.yn,
    "Ai": sp.airyai, "Bi": sp.airybi, "Aip": sp.airyaiprime,
    "Bip": sp.airybiprime,
    "LegendreP": sp.legendre, "AssocLegendre": sp.assoc_legendre,
    "JacobiP": sp.jacobi, "ChebyshevT": sp.chebyshevt,
    "ChebyshevU": sp.chebyshevu, "HermiteH": sp.hermite,
    "HermiteHe": sp.hermite_prob, "LaguerreL": sp.assoc_laguerre,
    "GegenbauerC": sp.gegenbauer, "BernoulliB": sp.bernoulli,
    "BernoulliNum": bernoulli_number, "EulerNum": sp.euler,
    "Catalan": sp.catalan, "Harmonic": sp.harmonic, "Lucas": sp.lucas,
    "Fib": sp.fibonacci, "Poch": sp.rf, "nCr": sp.binomial,
    "max": sp.Max, "min": sp.Min,
}

def hyper_of(p, q):
    return lambda *args: sp.hyper(args[:p], args[p:p + q], args[p + q])


# hyp_{pq}(a..., b..., z), the shapes the extension names (special.ts):
# p, q up to 3 and p <= q + 1.
HYPER_SHAPES = [(p, q) for q in range(4) for p in range(min(3, q + 1) + 1)
                if (p, q) != (0, 0)]
for _p, _q in HYPER_SHAPES:
    IN["hyp_%d%d" % (_p, _q)] = hyper_of(_p, _q)


CONSTANTS = {"pi": sp.pi, "e": sp.E, "gamma": sp.EulerGamma, "infty": sp.oo}


def build(t):
    kind = t[0]
    if kind == "n":
        return sp.Rational(t[1])
    if kind == "s":
        return CONSTANTS.get(t[1]) or symbol(t[1])
    if kind == "f":
        if t[1] not in IN:
            raise ValueError("unknown function " + t[1])
        return IN[t[1]](*[build(a) for a in t[2:]])
    args = [build(a) for a in t[1:]]
    if kind == "+":
        return sp.Add(*args)
    if kind == "*":
        return sp.Mul(*args)
    if kind == "^":
        return sp.Pow(args[0], args[1])
    if kind == "-":
        return -args[0]
    if kind == "!":
        return sp.factorial(args[0])
    raise ValueError("unknown node " + kind)


# SymPy class -> the extension's name. Calls whose argument order differs
# are rewritten in emit().
OUT = {
    sp.sin: "sin", sp.cos: "cos", sp.tan: "tan", sp.cot: "cot",
    sp.sec: "sec", sp.csc: "csc",
    sp.asin: "arcsin", sp.acos: "arccos", sp.atan: "arctan",
    sp.acot: "arccot", sp.asec: "arcsec", sp.acsc: "arccsc",
    sp.sinh: "sinh", sp.cosh: "cosh", sp.tanh: "tanh", sp.coth: "coth",
    sp.sech: "sech", sp.csch: "csch",
    sp.asinh: "arcsinh", sp.acosh: "arccosh", sp.atanh: "arctanh",
    sp.acoth: "arccoth", sp.asech: "arcsech", sp.acsch: "arccsch",
    sp.exp: "exp", sp.log: "ln", sp.Abs: "abs", sp.sign: "sign",
    sp.floor: "floor", sp.ceiling: "ceil",
    sp.gamma: "Gamma", sp.loggamma: "lnGamma", sp.digamma: "psi",
    sp.polygamma: "Polygamma", sp.beta: "Beta",
    sp.uppergamma: "Gamma_inc", sp.lowergamma: "gamma_inc",
    sp.erf: "erf", sp.erfc: "erfc", sp.erfi: "erfi",
    sp.Si: "Si", sp.Ci: "Ci", sp.Shi: "Shi", sp.Chi: "Chi",
    sp.Ei: "Ei", sp.li: "li", sp.expint: "ExpIntE",
    sp.fresnels: "FresnelS", sp.fresnelc: "FresnelC",
    sp.elliptic_k: "EllipticK",
    sp.besselj: "BesselJ", sp.bessely: "BesselY",
    sp.besseli: "BesselI", sp.besselk: "BesselK",
    sp.jn: "SphJ", sp.yn: "SphY",
    sp.airyai: "Ai", sp.airybi: "Bi", sp.airyaiprime: "Aip",
    sp.airybiprime: "Bip",
    sp.legendre: "LegendreP", sp.assoc_legendre: "AssocLegendre",
    sp.jacobi: "JacobiP", sp.chebyshevt: "ChebyshevT",
    sp.chebyshevu: "ChebyshevU", sp.hermite: "HermiteH",
    sp.hermite_prob: "HermiteHe", sp.assoc_laguerre: "LaguerreL",
    sp.gegenbauer: "GegenbauerC", sp.euler: "EulerNum",
    sp.catalan: "Catalan", sp.harmonic: "Harmonic", sp.lucas: "Lucas",
    sp.fibonacci: "Fib", sp.RisingFactorial: "Poch",
    sp.binomial: "nCr", sp.Max: "max", sp.Min: "min",
}


class Refused(Exception):
    pass


def number(v):
    if v.is_Integer or v.is_Rational:
        return ["n", str(v)]
    if v.is_Float:
        return ["n", repr(float(v))]
    raise Refused("number " + str(v))


def emit(e):
    if e.is_Number:
        if e is sp.oo:
            return ["s", "infty"]
        if e is sp.S.NegativeInfinity:
            return ["-", ["s", "infty"]]
        if e is sp.S.NaN or e is sp.zoo:
            raise Refused("undefined")
        return number(e)
    if e is sp.pi:
        return ["s", "pi"]
    if e is sp.E:
        return ["s", "e"]
    if e is sp.EulerGamma:
        return ["s", "gamma"]
    if e.is_Symbol:
        return ["s", e.name]
    if e.is_Add:
        return ["+"] + [emit(a) for a in e.args]
    if e.is_Mul:
        return ["*"] + [emit(a) for a in e.args]
    if e.is_Pow:
        base, exponent = e.args
        if exponent == sp.Rational(1, 2):
            return ["f", "sqrt", emit(base)]
        if exponent == sp.Rational(-1, 2):
            return ["^", ["f", "sqrt", emit(base)], ["n", "-1"]]
        if base is sp.E:
            return ["f", "exp", emit(exponent)]
        return ["^", emit(base), emit(exponent)]
    if isinstance(e, sp.factorial):
        return ["!", emit(e.args[0])]
    if isinstance(e, sp.LambertW):
        if len(e.args) == 1 or e.args[1] == 0:
            return ["f", "W_0", emit(e.args[0])]
        return ["f", "LambertW", emit(e.args[1]), emit(e.args[0])]
    if isinstance(e, sp.zeta):
        if len(e.args) == 2:
            return ["f", "HurwitzZeta", emit(e.args[0]), emit(e.args[1])]
        return ["f", "zeta", emit(e.args[0])]
    if isinstance(e, sp.polylog):
        return ["f", "PolyLog", emit(e.args[0]), emit(e.args[1])]
    if isinstance(e, sp.bernoulli):
        if len(e.args) == 2:
            return ["f", "BernoulliB", emit(e.args[0]), emit(e.args[1])]
        raise Refused("bernoulli number")
    if isinstance(e, sp.assoc_laguerre):
        return ["f", "LaguerreL"] + [emit(a) for a in e.args]
    if isinstance(e, sp.laguerre):
        return ["f", "LaguerreL", emit(e.args[0]), ["n", "0"], emit(e.args[1])]
    if isinstance(e, sp.hyper):
        ap, bq, z = list(e.ap), list(e.bq), e.argument
        if (len(ap), len(bq)) not in HYPER_SHAPES:
            raise Refused("hyper %dF%d" % (len(ap), len(bq)))
        name = "hyp_%d%d" % (len(ap), len(bq))
        return ["f", name] + [emit(a) for a in ap + bq + [z]]
    for cls, name in OUT.items():
        if isinstance(e, cls):
            return ["f", name] + [emit(a) for a in e.args]
    raise Refused(type(e).__name__)


def finished(e):
    """An answer holds nothing SymPy left undone."""
    bad = (sp.Integral, sp.Limit, sp.Sum, sp.Piecewise, sp.Derivative,
           sp.Order)
    if e.has(*bad) or e.has(sp.I) or e.has(sp.zoo) or e.has(sp.nan):
        raise Refused("unfinished")
    return e


def tidy(e):
    e = finished(e)
    simpler = sp.simplify(e)
    return simpler if sp.count_ops(simpler) <= sp.count_ops(e) else e


def run(request_json):
    try:
        r = json.loads(request_json)
        op = r["op"]
        if op == "integrate":
            f = build(r["expr"])
            x = symbol(r["var"])
            if "lower" in r:
                answer = sp.integrate(f, (x, build(r["lower"]), build(r["upper"])))
            else:
                answer = sp.integrate(f, x)
        elif op == "limit":
            f = build(r["expr"])
            x = symbol(r["var"])
            answer = sp.limit(f, x, build(r["to"]), r.get("side", "+-"))
            if isinstance(answer, sp.AccumBounds):
                raise Refused("oscillates")
        elif op == "sum":
            f = build(r["expr"])
            k = symbol(r["var"])
            answer = sp.summation(f, (k, build(r["lower"]), build(r["upper"])))
        elif op == "dsolve":
            answer = dsolve(r)
        elif op == "ping":
            return json.dumps({"ok": True, "answer": ["n", "1"]})
        else:
            raise Refused("unknown op " + op)
        return json.dumps({"ok": True, "answer": emit(tidy(answer))})
    except Refused as e:
        return json.dumps({"ok": False, "error": "refused: " + str(e)})
    except Exception as e:  # SymPy itself failed: no answer, not a crash
        return json.dumps({"ok": False, "error": type(e).__name__ + ": " + str(e)[:200]})


def dsolve(r):
    """y^(n) = f(x, y, y', …): order n, the right side a tree in x, y, y_1 …"""
    x = symbol(r["var"])
    y = sp.Function("y")
    order = int(r["order"])
    names = {"y": y(x)}
    for k in range(1, order):
        names["y_%d" % k] = sp.Derivative(y(x), x, k)
    rhs = build(r["expr"]).subs({symbol(n): v for n, v in names.items()})
    equation = sp.Eq(sp.Derivative(y(x), x, order), rhs)
    ics = {}
    for k, value in enumerate(r.get("initial", [])):
        at = build(r["at"])
        point = y(at) if k == 0 else sp.Derivative(y(x), x, k).subs(x, at)
        ics[point] = build(value)
    solution = sp.dsolve(equation, y(x), ics=ics or None)
    if isinstance(solution, list):
        raise Refused("several solutions")
    if not isinstance(solution, sp.Equality) or solution.lhs != y(x):
        raise Refused("implicit")
    answer = solution.rhs
    # Constants C1, C2 … come back as the extension's c_1, c_2 …
    constants = sorted(answer.free_symbols - {x}, key=lambda s: s.name)
    return answer.subs({c: symbol("c_%d" % (i + 1)) for i, c in enumerate(
        c for c in constants if c.name.startswith("C"))})
