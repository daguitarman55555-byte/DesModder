/**
 * The subscripted families of `src/symbolic/subscriptFamilies.ts` on the GPU,
 * so an arrow or flow field can use J_ν(x), P_n(x), H_n(x), Li_s(x) and the
 * rest as the graph does.
 *
 * One method per kind of function rather than one trick per function:
 *
 * - every Bessel function, of any order, from its integral representation
 *   (DLMF 10.9.6, 10.9.7, 10.32.4, 10.32.9), by Gauss–Legendre panels sized
 *   to the oscillation; the Airy functions are Bessel functions of order
 *   ±1/3 and ±2/3 (DLMF 9.6) away from 0 and their Maclaurin series near it;
 * - every orthogonal polynomial by its three-term recurrence, as the
 *   JavaScript runs it;
 * - the polylogarithm and the inverse tangent integral from their Mellin
 *   integrals, by the trapezoid rule in log t, which converges
 *   geometrically for an integrand analytic in a strip;
 * - ζ(s, a) by Euler–Maclaurin, as the JavaScript does.
 *
 * Each is held to the JavaScript value in fieldFunctions.int.test.ts. Needs
 * vtGamma, vtUndefined, vtDigamma, vtW0, vtBesselJ and VT_PI (SPECIAL_GLSL).
 */

const R = String.raw;

export const FAMILY_GLSL = R`
const float VT_GLX[4] = float[4](0.18343464249564981, 0.52553240991632899, 0.79666647741362674, 0.96028985649753623);
const float VT_GLW[4] = float[4](0.36268378337836198, 0.31370664587788729, 0.22238103445337447, 0.10122853629037626);
float vtInf() { return uintBitsToFloat(0x7f800000u); }
bool vtWhole(float n) { return n == floor(n); }

// (1/pi) times the integral over [0, pi] of the Bessel integrand: kind 0
// cos(nu t - z sin t) for J, 1 sin(z sin t - nu t) for Y, 2 e^{z cos t}
// cos(nu t) for I (scaled by e^{-|z|}). Panels at most 5 radians of phase
// wide, eight Gauss points each.
float vtBesselArc(int kind, float nu, float z) {
  float panels = clamp(ceil((abs(z) + abs(nu)) * 0.65) + 2.0, 2.0, 96.0);
  float h = VT_PI / panels;
  float total = 0.0;
  for (int p = 0; p < 96; p++) {
    if (float(p) >= panels) break;
    float mid = h * (float(p) + 0.5);
    for (int i = 0; i < 4; i++)
      for (int s = 0; s < 2; s++) {
        float t = mid + (s == 0 ? -0.5 : 0.5) * h * VT_GLX[i];
        float f = kind == 0 ? cos(nu * t - z * sin(t))
          : kind == 1 ? sin(z * sin(t) - nu * t)
          : exp(z * cos(t) - abs(z)) * cos(nu * t);
        total += VT_GLW[i] * f;
      }
  }
  return total * 0.5 * h / VT_PI;
}
// The integral over [0, inf) of e^{-z sinh t - nu t} (kind 0), of
// (e^{nu t} + e^{-nu t} cos(nu pi)) e^{-z sinh t} (kind 1) or of
// e^{-z cosh t - nu t} (kind 2, scaled by e^{z}), z > 0. It stops where the
// exponent passes 45, beyond any float.
float vtBesselTail(int kind, float nu, float z) {
  float T = asinh(45.0 / z);
  for (int k = 0; k < 6; k++) T = asinh((45.0 + abs(nu) * T) / z);
  float panels = clamp(ceil(T * 4.0), 4.0, 96.0);
  float h = T / panels;
  float total = 0.0;
  for (int p = 0; p < 96; p++) {
    if (float(p) >= panels) break;
    float mid = h * (float(p) + 0.5);
    for (int i = 0; i < 4; i++)
      for (int s = 0; s < 2; s++) {
        float t = mid + (s == 0 ? -0.5 : 0.5) * h * VT_GLX[i];
        float f = kind == 0 ? exp(-z * sinh(t) - nu * t)
          : kind == 1 ? (exp(nu * t - z * sinh(t)) + exp(-nu * t - z * sinh(t)) * cos(nu * VT_PI))
          : exp(-z * (cosh(t) - 1.0) - nu * t);
        total += VT_GLW[i] * f;
      }
  }
  return total * 0.5 * h;
}
float vtBesselAny(float nu, float z) {
  if (vtWhole(nu)) return vtBesselJ(nu, z);
  if (z == 0.0) return nu > 0.0 ? 0.0 : vtUndefined();
  if (z < 0.0) return vtUndefined();
  return vtBesselArc(0, nu, z) - sin(nu * VT_PI) / VT_PI * vtBesselTail(0, nu, z);
}
float vtBesselY(float nu, float z) {
  if (z <= 0.0) return vtUndefined();
  return vtBesselArc(1, nu, z) - vtBesselTail(1, nu, z) / VT_PI;
}
float vtBesselI(float nu, float z) {
  if (z == 0.0) return nu == 0.0 ? 1.0 : (vtWhole(nu) || nu > 0.0) ? 0.0 : vtUndefined();
  if (vtWhole(nu)) {
    // I_n(-z) = (-1)^n I_n(z); the arc alone is I_n at whole n.
    float sign = z < 0.0 && mod(abs(nu), 2.0) == 1.0 ? -1.0 : 1.0;
    return sign * exp(abs(z)) * vtBesselArc(2, abs(nu), abs(z));
  }
  if (z < 0.0) return vtUndefined();
  return exp(z) * vtBesselArc(2, nu, z) - sin(nu * VT_PI) / VT_PI * exp(-z) * vtBesselTail(2, nu, z);
}
// K by the trapezoid rule: the integrand is even in t, so half the full-line
// rule converges geometrically.
float vtBesselK(float nu, float z) {
  if (z <= 0.0) return vtUndefined();
  float T = acosh(1.0 + 45.0 / z);
  for (int k = 0; k < 6; k++) T = acosh(1.0 + (45.0 + abs(nu) * T) / z);
  float h = T / 160.0;
  float total = 0.5;
  for (int i = 1; i <= 160; i++) {
    float t = h * float(i);
    total += exp(-z * (cosh(t) - 1.0)) * cosh(nu * t);
  }
  return exp(-z) * total * h;
}

// The three-term recurrences, run as subscriptFamilies.ts runs them:
// f_k = step(k, f_{k-1}, f_{k-2}) from f_0 = 1 and the family's f_1.
// 0 Legendre P, 1 Hermite He, 2 Jacobi P^(a,b), 3 Hermite H, 4 Laguerre
// L^a, 5 Gegenbauer C^(a), 6 Legendre Q (f_0 = atanh x).
float vtRecur(int family, float n, float a, float b, float x) {
  if (!vtWhole(n) || n < 0.0 || n > 256.0) return vtUndefined();
  float before = family == 6 ? atanh(x) : 1.0;
  float now = family == 0 ? x
    : family == 1 ? x
    : family == 2 ? a + 1.0 + (a + b + 2.0) * (x - 1.0) / 2.0
    : family == 3 ? 2.0 * x
    : family == 4 ? 1.0 + a - x
    : family == 5 ? 2.0 * a * x
    : x * before - 1.0;
  if (n == 0.0) return before;
  for (int i = 2; i <= 256; i++) {
    float k = float(i);
    if (k > n) break;
    float next;
    if (family == 0 || family == 6) next = ((2.0 * k - 1.0) * x * now - (k - 1.0) * before) / k;
    else if (family == 1) next = x * now - (k - 1.0) * before;
    else if (family == 2) {
      float s = 2.0 * k + a + b;
      next = ((s - 1.0) * (s * (s - 2.0) * x + a * a - b * b) * now
        - 2.0 * (k + a - 1.0) * (k + b - 1.0) * s * before)
        / (2.0 * k * (k + a + b) * (s - 2.0));
    } else if (family == 3) next = 2.0 * x * now - 2.0 * (k - 1.0) * before;
    else if (family == 4) next = ((2.0 * k - 1.0 + a - x) * now - (k - 1.0 + a) * before) / k;
    else next = (2.0 * x * (k - 1.0 + a) * now - (k + 2.0 * a - 2.0) * before) / k;
    before = now;
    now = next;
  }
  return now;
}
float vtLegendreP(float n, float x) {
  if (!vtWhole(n)) return vtUndefined();
  return vtRecur(0, n < 0.0 ? -n - 1.0 : n, 0.0, 0.0, x);
}
float vtLegendreQ(float n, float x) {
  if (n < 0.0 || abs(x) >= 1.0) return vtUndefined();
  return vtRecur(6, n, 0.0, 0.0, x);
}
float vtAssocLegendre(float n, float m, float x) {
  if (!vtWhole(n) || !vtWhole(m) || abs(x) > 1.0) return vtUndefined();
  if (n < 0.0) n = -n - 1.0;
  float k = abs(m);
  if (k > n) return 0.0;
  // P_k^k = (-1)^k (2k-1)!! (1 - x^2)^{k/2}, then up in degree.
  float pmm = 1.0;
  float root = sqrt(max(1.0 - x * x, 0.0));
  for (int i = 1; i <= 128; i++) {
    if (float(i) > k) break;
    pmm *= -(2.0 * float(i) - 1.0) * root;
  }
  float value = pmm;
  if (n > k) {
    float before = pmm;
    float now = x * (2.0 * k + 1.0) * pmm;
    for (int i = 0; i < 256; i++) {
      float l = k + 1.0 + float(i);
      if (l >= n) break;
      float next = ((2.0 * l + 1.0) * x * now - (l + k) * before) / (l - k + 1.0);
      before = now;
      now = next;
    }
    value = now;
  }
  if (m >= 0.0) return value;
  float sign = mod(k, 2.0) == 1.0 ? -1.0 : 1.0;
  return sign * vtGamma(n - k + 1.0) / vtGamma(n + k + 1.0) * value;
}
// acos as atan: GLSL leaves acos's accuracy to the driver, and T_{2.5}(-0.4)
// was off by 4e-4.
float vtAcos(float x) { return atan(sqrt(max(1.0 - x * x, 0.0)), x); }
float vtChebyshevT(float n, float x) {
  if (abs(x) <= 1.0) return cos(n * vtAcos(x));
  if (x > 1.0) return cosh(n * acosh(x));
  if (!vtWhole(n)) return vtUndefined();
  return (mod(abs(n), 2.0) == 1.0 ? -1.0 : 1.0) * cosh(n * acosh(-x));
}
float vtChebyshevU(float n, float x) {
  if (x == 1.0) return n + 1.0;
  float sign = mod(abs(n), 2.0) == 1.0 ? -1.0 : 1.0;
  if (x == -1.0) return vtWhole(n) ? sign * (n + 1.0) : vtUndefined();
  if (abs(x) < 1.0) {
    float t = vtAcos(x);
    return sin((n + 1.0) * t) / sin(t);
  }
  if (x > 1.0) {
    float t = acosh(x);
    return sinh((n + 1.0) * t) / sinh(t);
  }
  if (!vtWhole(n)) return vtUndefined();
  float t = acosh(-x);
  return sign * sinh((n + 1.0) * t) / sinh(t);
}

// Spherical Bessel functions. j: upward recurrence where it is stable
// (x past the order), the series below it; y and k: upward, always stable;
// i: the series up to n + 20, upward beyond.
float vtSphJ(float n, float x) {
  if (!vtWhole(n) || n < 0.0) return vtUndefined();
  // Between the series' reach and the order, where neither the series nor
  // the upward recurrence holds: sqrt(pi/2x) J_{n+1/2}(x).
  if (x * x > 4.0 * n + 6.0 && abs(x) <= n) {
    float sign = x < 0.0 && mod(n, 2.0) == 1.0 ? -1.0 : 1.0;
    float y = abs(x);
    return sign * sqrt(0.5 * VT_PI / y) * vtBesselAny(n + 0.5, y);
  }
  if (x * x <= 4.0 * n + 6.0) {
    float term = 1.0;
    for (int i = 1; i <= 128; i++) {
      if (float(i) > n) break;
      term *= x / (2.0 * float(i) + 1.0);
    }
    float total = term;
    for (int k = 1; k < 40; k++) {
      float fk = float(k);
      term *= -0.5 * x * x / (fk * (2.0 * n + 2.0 * fk + 1.0));
      total += term;
    }
    return total;
  }
  float before = sin(x) / x;
  if (n == 0.0) return before;
  float now = sin(x) / (x * x) - cos(x) / x;
  for (int i = 1; i < 256; i++) {
    float k = float(i);
    if (k >= n) break;
    float next = (2.0 * k + 1.0) / x * now - before;
    before = now;
    now = next;
  }
  return now;
}
float vtSphY(float n, float x) {
  if (!vtWhole(n) || n < 0.0 || x == 0.0) return vtUndefined();
  float before = -cos(x) / x;
  if (n == 0.0) return before;
  float now = -cos(x) / (x * x) - sin(x) / x;
  for (int i = 1; i < 256; i++) {
    float k = float(i);
    if (k >= n) break;
    float next = (2.0 * k + 1.0) / x * now - before;
    before = now;
    now = next;
  }
  return now;
}
float vtSphI(float n, float x) {
  if (!vtWhole(n) || n < 0.0) return vtUndefined();
  if (abs(x) <= n + 20.0) {
    float term = 1.0;
    for (int i = 1; i <= 128; i++) {
      if (float(i) > n) break;
      term *= x / (2.0 * float(i) + 1.0);
    }
    float total = term;
    for (int k = 1; k < 400; k++) {
      float fk = float(k);
      term *= 0.5 * x * x / (fk * (2.0 * n + 2.0 * fk + 1.0));
      total += term;
      if (abs(term) < 1e-9 * abs(total)) break;
    }
    return total;
  }
  float before = sinh(x) / x;
  if (n == 0.0) return before;
  float now = (x * cosh(x) - sinh(x)) / (x * x);
  for (int i = 1; i < 256; i++) {
    float k = float(i);
    if (k >= n) break;
    float next = before - (2.0 * k + 1.0) / x * now;
    before = now;
    now = next;
  }
  return now;
}
float vtSphK(float n, float x) {
  if (!vtWhole(n) || n < 0.0 || x <= 0.0) return vtUndefined();
  float before = 0.5 * VT_PI * exp(-x) / x;
  if (n == 0.0) return before;
  float now = 0.5 * VT_PI * exp(-x) * (1.0 / x + 1.0 / (x * x));
  for (int i = 1; i < 256; i++) {
    float k = float(i);
    if (k >= n) break;
    float next = before + (2.0 * k + 1.0) / x * now;
    before = now;
    now = next;
  }
  return now;
}

// Airy: the Maclaurin series near 0, the Bessel forms of DLMF 9.6 beyond.
// which: 0 Ai, 1 Bi, 2 Ai', 3 Bi'.
float vtAiry(int which, float x) {
  const float C1 = 0.35502805388781724;
  const float C2 = 0.25881940379280680;
  const float R3 = 1.7320508075688772;
  bool derivative = which >= 2;
  bool bi = which == 1 || which == 3;
  if (abs(x) <= 2.5) {
    float f = 0.0, g = 0.0, df = 0.0, dg = 0.0;
    float a = 1.0, b = 1.0;
    float x3 = x * x * x;
    float p = 1.0; // x^{3k}
    for (int i = 0; i < 30; i++) {
      float k = float(i);
      if (i > 0) {
        a /= (3.0 * k - 1.0) * (3.0 * k);
        b /= (3.0 * k) * (3.0 * k + 1.0);
        p *= x3;
      }
      f += a * p;
      g += b * p * x;
      if (i > 0) df += a * 3.0 * k * p / x;
      dg += b * (3.0 * k + 1.0) * p;
    }
    if (x == 0.0) df = 0.0;
    float u = derivative ? df : f;
    float v = derivative ? dg : g;
    return bi ? R3 * (C1 * u + C2 * v) : C1 * u - C2 * v;
  }
  float y = abs(x);
  float zeta = 2.0 / 3.0 * y * sqrt(y);
  float third = derivative ? 2.0 / 3.0 : 1.0 / 3.0;
  if (x > 0.0) {
    if (!bi) {
      float k = vtBesselK(third, zeta);
      return derivative ? -x / (VT_PI * R3) * k : sqrt(x / 3.0) / VT_PI * k;
    }
    float s = vtBesselI(-third, zeta) + vtBesselI(third, zeta);
    return derivative ? x / R3 * s : sqrt(x / 3.0) * s;
  }
  float jp = vtBesselAny(third, zeta);
  float jm = vtBesselAny(-third, zeta);
  if (which == 0) return sqrt(y) / 3.0 * (jp + jm);
  if (which == 1) return sqrt(y / 3.0) * (jm - jp);
  if (which == 2) return y / 3.0 * (jp - jm);
  return y / R3 * (jm + jp);
}

// Li_s(x) = x/Gamma(s) * integral of t^s/(e^t - x) d(ln t), whole s >= 1,
// -1 <= x <= 1: the trapezoid rule in u = ln t, geometric here since the
// poles keep at least pi/2 from the real axis.
float vtPolyLog(float s, float x) {
  if (!vtWhole(s) || s < 1.0 || abs(x) > 1.0) return vtUndefined();
  if (s == 1.0) return x == 1.0 ? vtInf() : -log(1.0 - x);
  if (x == 0.0) return 0.0;
  float lo = -min(40.0 / s, 60.0);
  float hi = log(60.0);
  float h = 0.2;
  float total = 0.0;
  for (int i = 0; i < 600; i++) {
    float u = lo + h * float(i);
    if (u > hi) break;
    float t = exp(u);
    total += exp(s * u) / (exp(t) - x);
  }
  return x * total * h / vtGamma(s);
}
float vtLegendreChi(float s, float x) {
  return abs(x) > 1.0 ? vtUndefined() : 0.5 * (vtPolyLog(s, x) - vtPolyLog(s, -x));
}
// Ti_s(x) = 1/Gamma(s) * integral of t^s x e^t/(e^{2t} + x^2) d(ln t), s > 0;
// the series itself at s <= 0.
float vtInvTanInt(float s, float x) {
  if (abs(x) > 1.0) return vtUndefined();
  if (x == 0.0) return 0.0;
  if (s <= 0.0) {
    if (abs(x) > 0.9) return vtUndefined();
    float total = 0.0;
    float p = x;
    for (int k = 0; k < 200; k++) {
      float m = 2.0 * float(k) + 1.0;
      total += (mod(float(k), 2.0) == 1.0 ? -1.0 : 1.0) * p * pow(m, -s);
      p *= x * x;
    }
    return total;
  }
  float lo = -min(40.0 / s, 80.0);
  float hi = log(60.0);
  float h = 0.2;
  float total = 0.0;
  for (int i = 0; i < 800; i++) {
    float u = lo + h * float(i);
    if (u > hi) break;
    float t = exp(u);
    total += exp(s * u) * x * exp(-t) / (1.0 + x * x * exp(-2.0 * t));
  }
  return total * h / vtGamma(s);
}

// zeta(s, a) by Euler–Maclaurin from a + N >= 15, as subscriptFamilies.ts.
float vtHurwitzZeta(float s, float a) {
  if (s == 1.0) return vtUndefined();
  float N = max(0.0, ceil(15.0 - a));
  if (N > 200.0) return vtUndefined();
  float total = 0.0;
  for (int k = 0; k < 200; k++) {
    if (float(k) >= N) break;
    float base = a + float(k);
    if (base == 0.0) return vtUndefined();
    float term = pow(abs(base), -s);
    if (base < 0.0) {
      if (!vtWhole(s)) return vtUndefined();
      if (mod(abs(s), 2.0) == 1.0) term = -term;
    }
    total += term;
  }
  float b = a + N;
  total += pow(b, 1.0 - s) / (s - 1.0) + 0.5 * pow(b, -s);
  float EM[6] = float[6](0.08333333333333333, -0.001388888888888889, 3.306878306878307e-5, -8.267195767195767e-7, 2.08767569878681e-8, -5.284190138687493e-10);
  for (int j = 1; j <= 6; j++) {
    float rising = 1.0;
    for (int i = 0; i <= 2 * j - 2; i++) rising *= s + float(i);
    total += EM[j - 1] * rising * pow(b, 1.0 - s - 2.0 * float(j));
  }
  return total;
}
float vtPolygamma(float n, float x) {
  if (!vtWhole(n) || n < 0.0) return vtUndefined();
  if (n == 0.0) return vtDigamma(x);
  float sign = mod(n, 2.0) == 1.0 ? 1.0 : -1.0;
  return sign * vtGamma(n + 1.0) * vtHurwitzZeta(n + 1.0, x);
}

// W_{-1} on [-1/e, 0) by Halley's iteration, from the branch-point series
// near -1/e and from ln(-x) - ln(-ln(-x)) near 0.
float vtWm1(float x) {
  float em = -0.36787944117144233;
  if (x < em || x >= 0.0) return vtUndefined();
  float w;
  if (x < -0.25) {
    float p = -sqrt(max(2.0 * (2.718281828459045 * x + 1.0), 0.0));
    w = -1.0 + p - p * p / 3.0 + 11.0 / 72.0 * p * p * p;
    if (p > -1e-3) return w;
  } else {
    float l = log(-x);
    w = l - log(-l);
  }
  for (int i = 0; i < 12; i++) {
    float e = exp(w);
    float f = w * e - x;
    float d = e * (w + 1.0);
    float step = f / (d - (w + 2.0) * f / (2.0 * w + 2.0));
    w -= step;
    if (abs(step) < 1e-7 * abs(w)) break;
  }
  return w;
}
float vtLambertW(float k, float x) {
  if (k == 0.0) return vtW0(x);
  if (k == -1.0) return vtWm1(x);
  return vtUndefined();
}

float vtJacobiTheta(float n, float z, float q) {
  if (abs(q) >= 1.0) return vtUndefined();
  float total = 0.0;
  if (n == 1.0 || n == 2.0) {
    if (q < 0.0) return vtUndefined();
    for (int i = 0; i <= 40; i++) {
      float k = float(i);
      float w = pow(q, (k + 0.5) * (k + 0.5));
      total += n == 1.0
        ? (mod(k, 2.0) == 1.0 ? -1.0 : 1.0) * w * sin((2.0 * k + 1.0) * z)
        : w * cos((2.0 * k + 1.0) * z);
    }
    return 2.0 * total;
  }
  if (n == 3.0 || n == 4.0) {
    for (int i = 1; i <= 40; i++) {
      float k = float(i);
      float qk = pow(abs(q), k * k) * (q < 0.0 && mod(k, 2.0) == 1.0 ? -1.0 : 1.0);
      total += (n == 4.0 && mod(k, 2.0) == 1.0 ? -1.0 : 1.0) * qk * cos(2.0 * k * z);
    }
    return 1.0 + 2.0 * total;
  }
  return vtUndefined();
}

// sn, cn, dn by the descending Landen transformation (Numerical Recipes'
// sncndn). which: 0 sn, 1 cn, 2 dn.
float vtJacobiElliptic(int which, float u, float m) {
  if (m < 0.0 || m > 1.0) return vtUndefined();
  if (m == 0.0) return which == 0 ? sin(u) : which == 1 ? cos(u) : 1.0;
  if (m == 1.0) return which == 0 ? tanh(u) : 1.0 / cosh(u);
  float em[14];
  float en[14];
  float emc = 1.0 - m;
  float a = 1.0;
  float dn = 1.0;
  float c = 1.0;
  int l = 0;
  for (int i = 0; i < 14; i++) {
    l = i;
    em[i] = a;
    emc = sqrt(emc);
    en[i] = emc;
    c = 0.5 * (a + emc);
    if (abs(a - emc) <= 3e-4 * a) break;
    emc *= a;
    a = c;
  }
  u *= c;
  float sn = sin(u);
  float cn = cos(u);
  if (sn != 0.0) {
    a = cn / sn;
    c *= a;
    for (int ii = 13; ii >= 0; ii--) {
      if (ii > l) continue;
      float b = em[ii];
      a *= c;
      c *= dn;
      dn = (en[ii] + a) / (b + a);
      a = c / b;
    }
    a = 1.0 / sqrt(c * c + 1.0);
    sn = sn >= 0.0 ? a : -a;
    cn = c * sn;
  }
  return which == 0 ? sn : which == 1 ? cn : dn;
}

const float VT_BERNOULLI[61] = float[61](1.0, -0.5, 0.16666666666666666, 0.0, -0.03333333333333333, 0.0, 0.023809523809523808, 0.0, -0.03333333333333333, 0.0, 0.07575757575757576, 0.0, -0.2531135531135531, 0.0, 1.1666666666666667, 0.0, -7.092156862745098, 0.0, 54.971177944862156, 0.0, -529.1242424242424, 0.0, 6192.123188405797, 0.0, -86580.25311355312, 0.0, 1425517.1666666667, 0.0, -27298231.067816094, 0.0, 601580873.9006424, 0.0, -15116315767.092157, 0.0, 429614643061.1667, 0.0, -13711655205088.332, 0.0, 488332318973593.2, 0.0, -1.9296579341940068e+16, 0.0, 8.416930475736826e+17, 0.0, -4.0338071854059454e+19, 0.0, 2.1150748638081993e+21, 0.0, -1.2086626522296526e+23, 0.0, 7.500866746076964e+24, 0.0, -5.038778101481069e+26, 0.0, 3.6528776484818122e+28, 0.0, -2.849876930245088e+30, 0.0, 2.3865427499683627e+32, 0.0, -2.1399949257225335e+34);
const float VT_EULER_NUMBERS[39] = float[39](1.0, 0.0, -1.0, 0.0, 5.0, 0.0, -61.0, 0.0, 1385.0, 0.0, -50521.0, 0.0, 2702765.0, 0.0, -199360981.0, 0.0, 19391512145.0, 0.0, -2404879675441.0, 0.0, 370371188237525.0, 0.0, -6.93488743931379e+16, 0.0, 1.5514534163557087e+19, 0.0, -4.087072509293124e+21, 0.0, 1.25225964140363e+24, 0.0, -4.415438932490231e+26, 0.0, 1.775193915795393e+29, 0.0, -8.07232992358879e+31, 0.0, 4.1222060339517704e+34, 0.0, -2.3489580527043107e+37);
float vtBernoulliNum(float n) {
  if (!vtWhole(n) || n < 0.0 || n > 60.0) return vtUndefined();
  return VT_BERNOULLI[int(n)];
}
float vtEulerNum(float n) {
  if (!vtWhole(n) || n < 0.0 || n > 60.0) return vtUndefined();
  if (n > 38.0) return mod(n, 2.0) == 1.0 ? 0.0 : (mod(n, 4.0) == 0.0 ? 1.0 : -1.0) * vtInf();
  return VT_EULER_NUMBERS[int(n)];
}
float vtBernoulliB(float n, float x) {
  if (!vtWhole(n) || n < 0.0 || n > 60.0) return vtUndefined();
  float total = 0.0;
  float binom = 1.0;
  for (int i = 0; i <= 60; i++) {
    float k = float(i);
    if (k > n) break;
    total += binom * VT_BERNOULLI[i] * pow(abs(x), n - k) * (x < 0.0 && mod(n - k, 2.0) == 1.0 ? -1.0 : 1.0);
    binom = binom * (n - k) / (k + 1.0);
  }
  return total;
}

const float VT_PHI = 1.6180339887498949;
float vtFib(float n) {
  float v = (pow(VT_PHI, n) - cos(VT_PI * n) * pow(VT_PHI, -n)) / sqrt(5.0);
  return vtWhole(n) ? floor(v + 0.5) : v;
}
float vtLucas(float n) {
  float v = pow(VT_PHI, n) + cos(VT_PI * n) * pow(VT_PHI, -n);
  return vtWhole(n) ? floor(v + 0.5) : v;
}
float vtCatalan(float n) {
  if (vtWhole(n) && n >= 0.0) {
    float c = 1.0;
    for (int i = 0; i < 128; i++) {
      float k = float(i);
      if (k >= n) break;
      c = c * 2.0 * (2.0 * k + 1.0) / (k + 2.0);
    }
    return floor(c + 0.5);
  }
  return vtGamma(2.0 * n + 1.0) / (vtGamma(n + 1.0) * vtGamma(n + 2.0));
}
float vtHarmonic(float n) {
  if (vtWhole(n) && n >= 0.0 && n <= 64.0) {
    float h = 0.0;
    for (int k = 1; k <= 64; k++) {
      if (float(k) > n) break;
      h += 1.0 / float(k);
    }
    return h;
  }
  return vtDigamma(n + 1.0) + 0.5772156649015329;
}
float vtPoch(float x, float n) {
  if (n == 0.0) return 1.0;
  if (vtWhole(n) && n > 0.0 && n <= 128.0) {
    float p = 1.0;
    for (int j = 0; j < 128; j++) {
      if (float(j) >= n) break;
      p *= x + float(j);
    }
    return p;
  }
  return vtGamma(x + n) / vtGamma(x);
}

// E_n(x) = integral of e^{-x e^u + (1 - n) u} du over [0, inf), x > 0, by
// Gauss–Legendre panels up to where the exponent passes 45.
float vtExpIntE(float n, float x) {
  if (!vtWhole(n) || n < 0.0 || x < 0.0) return vtUndefined();
  if (n == 0.0) return x > 0.0 ? exp(-x) / x : vtUndefined();
  if (x == 0.0) return n > 1.0 ? 1.0 / (n - 1.0) : vtUndefined();
  float U = log(1.0 + 45.0 / x);
  float panels = clamp(ceil(U * 5.0), 6.0, 96.0);
  float h = U / panels;
  float total = 0.0;
  for (int p = 0; p < 96; p++) {
    if (float(p) >= panels) break;
    float mid = h * (float(p) + 0.5);
    for (int i = 0; i < 4; i++)
      for (int s = 0; s < 2; s++) {
        float u = mid + (s == 0 ? -0.5 : 0.5) * h * VT_GLX[i];
        total += VT_GLW[i] * exp(-x * (exp(u) - 1.0) + (1.0 - n) * u);
      }
  }
  return exp(-x) * total * 0.5 * h;
}

// Struve H and L: 2(x/2)^nu/(sqrt(pi) Gamma(nu + 1/2)) times the integral
// over [0, pi/2] of sin(x sin t) (sinh for L) cos^{2 nu} t, nu > -1/2. With
// t = (pi/2)(1 - s^p) the endpoint power becomes s^{p(2nu+1) - 1}, smooth
// for Gauss–Legendre once p(2nu + 1) >= 2.
float vtStruve(float nu, float x, bool modified) {
  if (nu <= -0.5 || x < 0.0) return vtUndefined();
  if (x == 0.0) return 0.0;
  float p = clamp(2.0 / (2.0 * nu + 1.0), 1.0, 8.0);
  float panels = clamp(ceil(x * p * 0.4) + 4.0, 4.0, 96.0);
  float h = 1.0 / panels;
  float total = 0.0;
  for (int q = 0; q < 96; q++) {
    if (float(q) >= panels) break;
    float mid = h * (float(q) + 0.5);
    for (int i = 0; i < 4; i++)
      for (int s = 0; s < 2; s++) {
        float v = mid + (s == 0 ? -0.5 : 0.5) * h * VT_GLX[i];
        float sp = pow(v, p);
        // cos t and sin t of t = (pi/2)(1 - s^p), without forming t: at
        // pi/2 in float, cos t came out negative and the power NaN.
        float cosT = sin(0.5 * VT_PI * sp);
        float sinT = cos(0.5 * VT_PI * sp);
        float dt = 0.5 * VT_PI * p * sp / v;
        float w = x * sinT;
        float f = modified ? sinh(w) : sin(w);
        total += VT_GLW[i] * f * pow(cosT, 2.0 * nu) * dt;
      }
  }
  return 2.0 * pow(0.5 * x, nu) / (sqrt(VT_PI) * vtGamma(nu + 0.5)) * total * 0.5 * h;
}
`;

interface Spec {
  arity: number[];
  emit: (args: string[]) => string;
}
const two = (f: string): Spec => ({
  arity: [2],
  emit: ([a, b]) => `${f}(${a}, ${b})`,
});
const one = (f: string): Spec => ({ arity: [1], emit: ([a]) => `${f}(${a})` });

/** Every family by the name the variable-subscript translation gives it. */
export const FAMILY_GLSL_FUNCTIONS: Record<string, Spec> = {
  BesselJ: two("vtBesselAny"),
  BesselY: two("vtBesselY"),
  BesselI: two("vtBesselI"),
  BesselK: two("vtBesselK"),
  SphJ: two("vtSphJ"),
  SphY: two("vtSphY"),
  SphI: two("vtSphI"),
  SphK: two("vtSphK"),
  LegendreP: two("vtLegendreP"),
  LegendreQ: two("vtLegendreQ"),
  AssocLegendre: {
    arity: [3],
    emit: ([n, m, x]) => `vtAssocLegendre(${n}, ${m}, ${x})`,
  },
  JacobiP: {
    arity: [4],
    emit: ([n, a, b, x]) => `vtRecur(2, ${n}, ${a}, ${b}, ${x})`,
  },
  ChebyshevT: two("vtChebyshevT"),
  ChebyshevU: two("vtChebyshevU"),
  HermiteHe: {
    arity: [2],
    emit: ([n, x]) => `vtRecur(1, ${n}, 0.0, 0.0, ${x})`,
  },
  ParabolicD: {
    arity: [2],
    emit: ([n, x]) =>
      `(exp(-(${x}) * (${x}) / 4.0) * vtRecur(1, ${n}, 0.0, 0.0, ${x}))`,
  },
  PolyLog: two("vtPolyLog"),
  // special.ts's own Li_3, Li_4 and Ti_2, by the same integrals.
  Li_3: { arity: [1], emit: ([x]) => `vtPolyLog(3.0, ${x})` },
  Li_4: { arity: [1], emit: ([x]) => `vtPolyLog(4.0, ${x})` },
  Ti_2: { arity: [1], emit: ([x]) => `vtInvTanInt(2.0, ${x})` },
  InvTanInt: two("vtInvTanInt"),
  LegendreChi: two("vtLegendreChi"),
  HurwitzZeta: two("vtHurwitzZeta"),
  Polygamma: two("vtPolygamma"),
  LambertW: two("vtLambertW"),
  JacobiTheta: {
    arity: [3],
    emit: ([n, z, q]) => `vtJacobiTheta(${n}, ${z}, ${q})`,
  },
  sn: { arity: [2], emit: ([u, m]) => `vtJacobiElliptic(0, ${u}, ${m})` },
  cn: { arity: [2], emit: ([u, m]) => `vtJacobiElliptic(1, ${u}, ${m})` },
  dn: { arity: [2], emit: ([u, m]) => `vtJacobiElliptic(2, ${u}, ${m})` },
  Ai: { arity: [1], emit: ([x]) => `vtAiry(0, ${x})` },
  Bi: { arity: [1], emit: ([x]) => `vtAiry(1, ${x})` },
  Aip: { arity: [1], emit: ([x]) => `vtAiry(2, ${x})` },
  Bip: { arity: [1], emit: ([x]) => `vtAiry(3, ${x})` },
  Fib: one("vtFib"),
  Poch: two("vtPoch"),
  HermiteH: {
    arity: [2],
    emit: ([n, x]) => `vtRecur(3, ${n}, 0.0, 0.0, ${x})`,
  },
  LaguerreL: {
    arity: [3],
    emit: ([n, a, x]) => `vtRecur(4, ${n}, ${a}, 0.0, ${x})`,
  },
  GegenbauerC: {
    arity: [3],
    emit: ([n, a, x]) => `vtRecur(5, ${n}, ${a}, 0.0, ${x})`,
  },
  BernoulliB: two("vtBernoulliB"),
  BernoulliNum: one("vtBernoulliNum"),
  EulerNum: one("vtEulerNum"),
  Catalan: one("vtCatalan"),
  Harmonic: one("vtHarmonic"),
  Lucas: one("vtLucas"),
  ExpIntE: two("vtExpIntE"),
  StruveH: {
    arity: [2],
    emit: ([n, x]) => `vtStruve(${n}, ${x}, false)`,
  },
  StruveL: {
    arity: [2],
    emit: ([n, x]) => `vtStruve(${n}, ${x}, true)`,
  },
};
