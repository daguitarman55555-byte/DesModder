# Symbolic solver benchmark — 40 exact problems

Version 1.0 | Mathematical specifications and worked derivations

## Scope and conventions

A01–A10: indefinite integrals; D01–D10: definite integrals; O01–O10: ODEs; P01–P10: PDEs. The constructions are authored benchmark examples built from known mathematical identities, not claims of previously unknown mathematics. No claim is made that the current DesModder implementation fails or passes any case: its source and runtime were not tested in this turn.

Real variables and principal real branches are used unless stated otherwise. `W_0` is the principal Lambert function, `G` is Catalan's constant, `gamma` is Euler's constant, `psi` and `psi_1` are the digamma and trigamma functions, `B_z` is incomplete beta, `Pi(n;theta|m)` is the incomplete elliptic integral of the third kind (parameter m, not modulus k), and `S(z)=integral_0^z sin(pi t^2/2) dt` is Fresnel S. Constants of integration are arbitrary on connected regular intervals. In a solver, never assume a variable is positive unless established by the domain. Identities and changes of variable are to be applied with their stated conditions.

Every case contains the input, exact result, derivation, alternative route or equivalent representation, and a generalized rule. Alternatives are genuinely different evaluations when available; some are recognition or verification routes, not independent closed-form algorithms. The companion verification script uses high-precision numerical checks as regression tests; it does not replace the analytical derivations. It differentiates the proposed antiderivatives, integrates the reduced definite kernels, and checks ODE/PDE residuals and prescribed data at sample points. It does not independently integrate every original disguised definite integrand.

# Part A — Ten indefinite integrals

## A01 — Polylogarithmic ladder under a composite logarithmic substitution

**Input.** For x>0, set h=asinh(x)+atan(x) and q=1/sqrt(1+x^2)+1/(1+x^2).

$$\int q h^2\ln\left(1-\frac{e^{-\arctan x}}{x+\sqrt{1+x^2}}\right)\,dx.$$

**Exact answer.**
$$h^2\operatorname{Li}_2(e^{-h})+2h\operatorname{Li}_3(e^{-h})+2\operatorname{Li}_4(e^{-h})+C.$$

**Derivation.**
1. Use asinh(x)=ln(x+sqrt(1+x^2)), so the logarithm becomes ln(1-e^{-h}).
2. Let u=h. Since du=q dx and h>0, reduce to integral u^2 ln(1-e^{-u}) du.
3. Let z=e^{-u}; du=-dz/z and u=-ln z. The equivalent integral is -integral ln^2(z) ln(1-z)/z dz.
4. Use Li_1(z)=-ln(1-z), and dLi_s(z)/dz=Li_{s-1}(z)/z. Consequently dLi_2(e^{-u})/du=ln(1-e^{-u}).
5. Integrate by parts: u^2 Li_2(e^{-u})-2 integral u Li_2(e^{-u}) du.
6. Since dLi_3(e^{-u})/du=-Li_2(e^{-u}), the last integral equals -u Li_3(e^{-u})+integral Li_3(e^{-u}) du=-u Li_3(e^{-u})-Li_4(e^{-u}). Substitute and restore h.

**Alternative — exponential series.** For u>0, ln(1-e^{-u})=-sum_{n>=1} e^{-nu}/n. Integrate termwise on compact positive intervals using
$$\int u^2 e^{-nu}du=-e^{-nu}\left(\frac{u^2}{n}+\frac{2u}{n^2}+\frac2{n^3}\right).$$
The three series sum to Li_2, Li_3, Li_4 respectively.

**Verification.** Differentiate the result in u: the terms -2u Li_2, +2u Li_2 and -2Li_3,+2Li_3 cancel, leaving u^2 ln(1-e^{-u}); multiply by q.

**Generalized rule.** For integer m>=0, real u>0,
$$\int u^m\ln(1-e^{-u})du=\sum_{k=0}^m\frac{m!}{(m-k)!}u^{m-k}\operatorname{Li}_{k+2}(e^{-u})+C.$$
The recurrence follows by integration by parts. Apply a derivative-matched substitution u=h(x) before invoking the ladder.

## A02 — Incomplete elliptic third-kind integral from an algebraic rationalization

**Input.** x>0, L=ln x.
$$\int \frac{\sqrt{1+L^2}}{x(1+L^2/4)\sqrt{1+L^2/2}}dx.$$

**Answer.**
$$\Pi\left(\frac34;\arctan(\ln x)\,\middle|\,\frac12\right)+C.$$

**Derivation.**
1. Let u=ln x, du=dx/x.
2. Let theta=atan u, u=tan theta, du=sec^2 theta dtheta, -pi/2<theta<pi/2.
3. Use 1+u^2=sec^2 theta, 1+u^2/4=(1-3sin^2 theta/4)/cos^2 theta, and 1+u^2/2=(1-sin^2 theta/2)/cos^2 theta. Because cos theta>0, no absolute-value sign is lost.
4. Cancel powers of cos theta. The integral becomes
$$\int\frac{d\theta}{(1-\tfrac34\sin^2\theta)\sqrt{1-\tfrac12\sin^2\theta}}.$$
5. Recognize the defining derivative of Pi(n;theta|m), and substitute theta=atan(ln x).

**Alternative — Lauricella FD.** Put v=sin theta=u/sqrt(1+u^2), dv=cos theta dtheta. The canonical integral is
$$\int\frac{dv}{(1-\tfrac34v^2)\sqrt{(1-v^2)(1-\tfrac12v^2)}}.$$
Expand the three factors as binomial series. A compact equivalent is the Lauricella function:
$$v F_D^{(3)}\left(\tfrac12;\tfrac12,1,\tfrac12;\tfrac32;v^2,\tfrac34v^2,\tfrac12v^2\right)+C.$$
To verify, expand each factor in v^2 and integrate the monomial v^{2N}: the coefficient multiplier is 1/(2N+1)=(1/2)_N/(3/2)_N. This route applies for |v|<1. (The full three-factor series is Lauricella, not a two-variable Appell F1.)

**Generalized rule.** For real m,n<1, detect
$$\frac{u'\sqrt{1+u^2}}{[1+(1-n)u^2]\sqrt{1+(1-m)u^2}}\longrightarrow\Pi(n;\arctan u|m).$$
Verify by differentiating the defining elliptic integral. Require consistent elliptic conventions and branch tracking.

## A03 — Lambert W, Gaussian reduction and incomplete gamma

**Input.** x>0.
$$\int\frac{W_0(x)\ln^2(x/W_0(x))}{x(1+W_0(x))}\exp[-\ln^2(x/W_0(x))]dx.$$

**Answer.**
$$\frac{\sqrt\pi}{4}\operatorname{erf}(W_0(x))-\frac{W_0(x)}2e^{-W_0^2(x)}+C.$$

**Derivation.**
1. Set w=W_0(x)>0. From x=w e^w, ln(x/w)=w.
2. Implicit differentiation gives 1=e^w(1+w)w', hence dw=w dx/[x(1+w)].
3. The integral becomes integral w^2 e^{-w^2} dw.
4. Since d(e^{-w^2})=-2w e^{-w^2}dw, integrate by parts: -w e^{-w^2}/2+1/2 integral e^{-w^2}dw.
5. Use integral e^{-w^2}dw=(sqrt(pi)/2) erf(w). Restore w.

**Alternative — incomplete gamma.** Let v=w^2, dw=dv/(2sqrt v). The integral becomes (1/2) integral v^{1/2}e^{-v}dv=(1/2)gamma(3/2,v)+C, with gamma here the lower incomplete gamma function. Integration by parts gives gamma(3/2,v)=(1/2)gamma(1/2,v)-sqrt(v)e^{-v}, and gamma(1/2,v)=sqrt(pi)erf(sqrt v).

**Generalized rule.** For a>0, real p, w>0,
$$\int w^p e^{-aw^2}dw=\frac{\gamma((p+1)/2,aw^2)}{2a^{(p+1)/2}}+C$$
when p>-1 for the lower-gamma integral definition; for arbitrary real p use the upper incomplete gamma with a minus sign on w>0. The solver should canonicalize x/W(x)=e^{W(x)} before matching W'. Verify by the incomplete-gamma derivative.

## A04 — Hermite reduction hidden inside a hyperbolic substitution

**Input.** x>0, z=(x-x^{-1})/2.
$$\int\frac{1+x^{-2}}{2(1+z^2)^2(4+z^2)}dx.$$

**Answer.**
$$\frac{z}{6(1+z^2)}+\frac1{18}\arctan z+\frac1{18}\arctan(z/2)+C.$$

**Derivation.**
1. Recognize z=sinh(ln x), and dz=(1+x^{-2})dx/2.
2. Reduce to integral dz/[(1+z^2)^2(4+z^2)].
3. Write 1/[(1+z^2)^2(4+z^2)] = A/(1+z^2)+B/(1+z^2)^2+C_0/(4+z^2).
4. With r=z^2, compare 1=A(r+1)(r+4)+B(r+4)+C_0(r+1)^2. Set r=-1: B=1/3. Set r=-4: C_0=1/9. Leading coefficient: A=-1/9.
5. From d[z/(1+z^2)]/dz=(1-z^2)/(1+z^2)^2, infer
$$\int\frac{dz}{(1+z^2)^2}=\frac{z}{2(1+z^2)}+\frac12\arctan z.$$
6. Also integral dz/(z^2+4)=atan(z/2)/2. Assemble coefficients and restore z.

**Alternative — direct Hermite decomposition.** Seek rational derivative d[kz/(1+z^2)]/dz plus a/(1+z^2)+b/(4+z^2). Matching coefficients gives k=1/6, a=1/18, b=1/9. Integration of the square-free remainder yields the same result.

**Generalized rule.** Rational integration: square-free factorization, reduce repeated factors by rational derivatives, then integrate simple factors by logarithm/arctangent or algebraic extensions. For complex roots pair conjugates to preserve real outputs. Verify by multiplying the differentiated rational identity by the common denominator.

## A05 — Hypergeometric binomial differential and incomplete beta

**Input.** x real, T=x+sqrt(1+x^2)>0.
$$\int\frac{T^{5/3}}{\sqrt{1+x^2}\sqrt{1+T^5}}dx.$$

**Answer.**
$$\frac35T^{5/3}{}_2F_1\left(\frac12,\frac13;\frac43;-T^5\right)+C.$$

**Derivation.**
1. T=e^{asinh x}; dT=T dx/sqrt(1+x^2).
2. Reduce to integral T^{2/3}(1+T^5)^{-1/2}dT.
3. Let r=T^5, dr=5T^4dT, giving (1/5) integral r^{-2/3}(1+r)^{-1/2}dr.
4. For 0<r<1 use the binomial expansion (1+r)^(-1/2)=sum (-1)^n(1/2)_n r^n/n!.
5. Integrate monomials r^{n-2/3}, and use (1/3)_n/(4/3)_n=(1/3)/(n+1/3). This gives (3/5) r^{1/3} 2F1(1/2,1/3;4/3;-r).
6. Continue analytically along r>0 (argument -r lies off the standard hypergeometric cut [1,infinity)); restore T.

**Alternative — incomplete beta.** Set v=r/(1+r); r=v/(1-v), dr=dv/(1-v)^2. Then r^{-2/3}(1+r)^(-1/2)dr=v^{-2/3}(1-v)^(-5/6)dv. Thus the answer is also
$$\frac15 B_{T^5/(1+T^5)}(1/3,1/6)+C.$$

**Generalized rule.** For T>0, b>0, a>0, m>0,
$$\int T^{a-1}(1+bT^m)^{-p}dT=\frac{T^a}{a}{}_2F_1(p,a/m;1+a/m;-bT^m)+C.$$
The incomplete-beta form is b^{-a/m}B_v(a/m,p-a/m)/m, v=bT^m/(1+bT^m), with analytic continuation as needed. For rational exponents a,m,p with m nonzero, Chebyshev's binomial differential criterion says the primitive is elementary if and only if at least one of -p, a/m, or a/m-p is an integer (for nonzero binomial coefficients). Apply this test before selecting the special-function fallback.

## A06 — Shifted exponential integral after rational decomposition

**Input.** x>0.
$$\int\frac{2x(1+x^2)}{\ln(1+x^2)[1+\ln(1+x^2)]}dx.$$

**Answer.** With t=ln(1+x^2),
$$\operatorname{Ei}(2t)-e^{-2}\operatorname{Ei}(2t+2)+C.$$

**Derivation.**
1. t=ln(1+x^2)>0; dt=2x dx/(1+x^2).
2. Since (1+x^2)^2=e^{2t}, reduce to integral e^{2t}/[t(t+1)]dt.
3. Decompose 1/[t(t+1)]=1/t-1/(t+1).
4. In the first term let v=2t, giving integral e^v/v dv=Ei(v).
5. In the second let w=2(t+1), e^{2t}=e^{-2}e^w, dt/(t+1)=dw/w; obtain e^{-2}Ei(w).
6. Subtract and restore t.

**Alternative — differential-field recognition.** Differentiate Ei(2t) and e^{-2}Ei(2t+2) directly. Their derivatives are e^{2t}/t and e^{2t}/(t+1). Matching the two rational residues constructs the answer without explicitly substituting twice.

**Generalized rule.** For real a!=0 and t+b!=0, integral e^{at}/(t+b)dt=e^{-ab}Ei(a(t+b))+C. Extend to rational factors by partial fractions; repeated poles require recurrence via integration by parts. Preserve singular intervals and avoid Ei branch jumps.

## A07 — Bessel product integral disguised as a hypergeometric square

**Input.** t=atan(e^x), x real.
$$\int\frac{e^x t}{1+e^{2x}}\left[{}_0F_1\left(;1;-\frac{t^2}{4}\right)\right]^2dx.$$

**Answer.**
$$\frac{t^2}{2}[J_0^2(t)+J_1^2(t)]+C.$$

**Derivation.**
1. dt=e^x dx/(1+e^{2x}), 0<t<pi/2.
2. The Bessel series J_0(t)=sum (-1)^n(t^2/4)^n/(n!)^2 equals 0F1(;1;-t^2/4).
3. Reduce to integral t J_0(t)^2 dt.
4. Use J_0'=-J_1 and J_1'=J_0-J_1/t.
5. Differentiate F=t^2(J_0^2+J_1^2)/2:
$$F'=t(J_0^2+J_1^2)+t^2[-J_0J_1+J_1(J_0-J_1/t)]=tJ_0^2.$$
6. Restore t.

**Alternative — differential equation/energy identity.** Let f=J_0, so f''+f'/t+f=0. Then d[t^2(f^2+f'^2)/2]/dt=t(f^2+f'^2)+t^2 f'(f+f'')=t f^2. Since f'=-J_1 this reproduces F.

**Generalized rule.** For Bessel solutions Z_nu=J_nu or Y_nu on a regular positive interval,
$$\int t Z_\nu^2(t)dt=\frac{t^2}{2}[Z_\nu^2(t)-Z_{\nu-1}(t)Z_{\nu+1}(t)]+C.$$
Use derivative and three-term recurrence identities, or the differential equation. The same product machinery supports Lommel-type integrals.

## A08 — Inverse tangent integral via a complex polylogarithm

**Input.** x>0, L=ln(1+x)>0.
$$\int\frac{\ln L}{4(1+x)\sqrt L(1+L)}dx.$$

**Answer.** With t=sqrt L,
$$\ln t\arctan t-\operatorname{Im}\operatorname{Li}_2(it)+C.$$

**Derivation.**
1. t=sqrt(ln(1+x)), dt=dx/[2(1+x)t], ln L=2ln t.
2. The integral becomes integral ln t/(1+t^2)dt.
3. Integrate by parts with f=ln t and dg=dt/(1+t^2): ln t atan t-integral atan t/t dt.
4. The inverse tangent integral Ti_2(t) has derivative atan(t)/t and Ti_2(0)=0.
5. To express it with standard polylogarithms, use dLi_2(it)/dt=-ln(1-it)/t and Im ln(1-it)=-atan t for real positive t. Hence Im Li_2(it)=Ti_2(t).

**Alternative — paired complex logarithms.** Decompose 1/(1+t^2)=[1/(t-i)-1/(t+i)]/(2i). For a=+i or -i, d[ln t ln(1-t/a)+Li_2(t/a)]/dt=ln t/(t-a). Substitute a=i and -i into the difference, combine conjugate terms, and recover the real answer. Principal logarithms are continuous for t>0.

**Generalized rule.** For real t>0 and complex nonzero a with t/a off the polylogarithm cut, integrate ln(t)/(t-a) using the above log–dilogarithm primitive. Higher log powers produce higher polylogarithms by repeated parts. Use conjugate pairing to avoid spurious imaginary constants.

## A09 — Gamma duplication and differential-polynomial recognition

**Input.** t=2+atan x, q=1/(1+x^2), a=t/2, b=(t+1)/2. Define
$$A=\ln2+\tfrac12[\psi(a)+\psi(b)],\qquad B=\tfrac14[\psi_1(a)+\psi_1(b)].$$
$$\int q\frac{2^{t-1}\Gamma(a)\Gamma(b)}{\sqrt\pi}(A^2+B)dx.$$

**Answer.**
$$\Gamma(t)\psi(t)+C.$$

**Derivation.**
1. t=2+atan x>2-pi/2>0, dt=q dx.
2. Legendre duplication: Gamma(a)Gamma(a+1/2)=2^{1-2a}sqrt(pi)Gamma(2a). Thus the prefactor is Gamma(t).
3. Logarithmically differentiate with respect to t: psi(t)=ln2+[psi(a)+psi(b)]/2=A.
4. Differentiate again: psi_1(t)=[psi_1(a)+psi_1(b)]/4=B.
5. Therefore the reduced integral is integral Gamma(t)[psi(t)^2+psi_1(t)]dt.
6. Since Gamma'=Gamma psi, the integrand is Gamma''(t). Integrate once.

**Alternative — parameter integral.** Gamma(t)=integral_0^infty s^{t-1}e^{-s}ds. On compact positive t intervals differentiate twice: Gamma''(t)=integral s^{t-1}e^{-s}ln^2 s ds. Integrate in t to get integral s^{t-1}e^{-s}ln s ds=Gamma'(t), up to an additive constant. The integrable domination follows from t bounded away from zero.

**Generalized rule.** If g is differentiable and g'=g p, higher derivatives are g times complete Bell polynomials in p,p',...: g''=g(p^2+p'), g'''=g(p^3+3pp'+p''). Match these structures after duplication, reflection or recurrence identities. Verification by differentiation is exact.

## A10 — Fresnel integral through two equivalent inverse hyperbolic/trigonometric maps

**Input.** x real.
$$\int\operatorname{sech}x\,\arctan^2(\sinh x)\cos\bigl(\arcsin^2(\tanh x)\bigr)dx.$$

**Answer.** With t=atan(sinh x),
$$\frac{t\sin(t^2)}2-\frac12\sqrt{\frac\pi2}S\left(\sqrt{\frac2\pi}t\right)+C.$$

**Derivation.**
1. Let t=atan(sinh x). Then sin t=sinh x/sqrt(1+sinh^2 x)=tanh x and t lies in (-pi/2,pi/2), so t=arcsin(tanh x).
2. dt/dx=cosh x/(1+sinh^2 x)=sech x.
3. The integral becomes integral t^2 cos(t^2)dt.
4. Since d[sin(t^2)]=2t cos(t^2)dt, parts yields (t/2)sin(t^2)-(1/2) integral sin(t^2)dt.
5. Put z=sqrt(2/pi)t, dt=sqrt(pi/2)dz; use S(z)=integral_0^z sin(pi s^2/2)ds.

**Alternative — entire series.** Expand cos(t^2)=sum (-1)^n t^{4n}/(2n)!. The integrated result is
$$\sum_{n\ge0}\frac{(-1)^n t^{4n+3}}{(2n)!(4n+3)}=\frac{t^3}{3}{}_1F_2\left(\frac34;\frac12,\frac74;-\frac{t^4}{4}\right).$$
Here (2n)!=4^n n!(1/2)_n and (3/4)_n/(7/4)_n=3/(4n+3). The series is entire, so differentiating verifies it everywhere.

**Generalized rule.** For integer p>=1, integrate t^p cos(t^2) by parts to reduce to t^{p-2}sin(t^2); similarly interchange sine/cosine. Base cases are Fresnel S,C for p=0 and elementary for p=1. For noninteger powers, hypergeometric or complex incomplete-gamma representations are useful.

# Part D — Ten definite integrals

## D01 — Multiple zeta value hidden in inverse hyperbolic and trigonometric functions

**Input.**
$$I=16\int_0^{\pi/2}\frac{\tan x\sec^2x}{\sqrt{1+\tan^4x}}\ln^2(\tan^2x+\sqrt{1+\tan^4x})\ln^2\left(\frac{2\tan^2x}{\tan^2x+\sqrt{1+\tan^4x}}\right)dx.$$

**Answer.**
$$I=8\zeta(5)-4\zeta(2)\zeta(3)=8\zeta(5)-\frac{2\pi^2}{3}\zeta(3).$$

**Derivation.**
1. Set u=tan^2 x, du=2tan x sec^2 x dx. Bounds: 0 to infinity.
2. Set v=asinh u, dv=du/sqrt(1+u^2). Then ln(u+sqrt(1+u^2))=v and 2u/(u+sqrt(1+u^2))=2sinh(v)e^{-v}=1-e^{-2v}.
3. The integral becomes 8 integral_0^infty v^2 ln^2(1-e^{-2v}) dv.
4. Set t=e^{-2v}; v=-ln(t)/2 and dv=-dt/(2t). Reverse the bounds, obtaining
$$I=\int_0^1\frac{\ln^2t\ln^2(1-t)}t dt.$$
5. Square the series -ln(1-t)=sum_{n>=1} t^n/n. For n>=2 the coefficient is sum_{k=1}^{n-1}1/[k(n-k)]=2H_{n-1}/n. Since all terms are nonnegative, interchange sum and integral by Tonelli.
6. Differentiate integral_0^1 t^{n-1}dt=1/n twice in n, obtaining integral_0^1 t^{n-1}ln^2t dt=2/n^3. Thus I=4 sum H_{n-1}/n^4=4 zeta(4,1), where zeta(4,1)=sum_{n>k>=1}1/(n^4 k).
7. Evaluate this sum by the beta-function coefficient calculation below; it proves zeta(4,1)=2zeta(5)-zeta(2)zeta(3).

**Alternative — mixed differentiation of beta.** For a,b near zero with a>0, B(a,1+b)=integral_0^1 t^{a-1}(1-t)^b dt. Hence I=lim_{a->0+} partial_a^2 partial_b^2 B(a,1+b)|_{b=0}. The differentiated integrand is integrable at a=0: it behaves like t ln^2t near zero and like (1-t)^2ln^2(1-t) near one. Let Q=a B(a,1+b)=Gamma(1+a)Gamma(1+b)/Gamma(1+a+b). Using log Gamma(1+z)=-gamma z+sum_{n>=2}(-1)^n zeta(n)z^n/n, write
$$\ln Q=\sum_{n\ge2}\frac{(-1)^n\zeta(n)}n[a^n+b^n-(a+b)^n].$$
The coefficient of a^3b^2 in ln Q is 2zeta(5). The only other contribution to this coefficient in Q=exp(ln Q) is the product of degree-two and degree-three terms, namely (-zeta(2)ab)*[zeta(3)(a^2b+ab^2)], giving -zeta(2)zeta(3). Dividing Q by a and differentiating gives 2!2! times the coefficient, as claimed. No boundary term is introduced by the pole 1/a because two b derivatives annihilate it.

**Generalized rule.** For integers p>=0,q>=1, integral_0^1 ln^p(t)ln^q(1-t)dt/t can be obtained from the coefficient [a^{p+1}b^q]Q multiplied by p!q!. Expand to total degree p+q+1 using exact zeta symbols. Alternative: multiple-zeta/harmonic sum reduction. Explicitly record convergence and signs.

## D02 — Lambert W substitution, beta derivatives and Catalan's constant

**Input.**
$$I=\frac{\sqrt2}8\int_0^\infty\frac{W_0(x)}{x(1+W_0(x))\sqrt{\sinh(2W_0(x))}}\ln^2\left(\frac{e^{2W_0(x)}-1}{e^{2W_0(x)}+1}\right)dx.$$

**Answer.**
$$I=\frac{\Gamma^2(1/4)}{64\sqrt{2\pi}}(\pi^2+16G).$$

**Derivation.**
1. u=W_0(x); x=u e^u, du=W_0(x)dx/[x(1+W_0(x))]. The positive axis maps onto itself.
2. v=tanh u; du=dv/(1-v^2); sinh(2u)=2v/(1-v^2); the logarithm is ln v. The integral becomes (1/8) integral_0^1 ln^2(v)dv/[sqrt(v)sqrt(1-v^2)].
3. t=sqrt(v); dv=2t dt and ln v=2ln t. Therefore I=integral_0^1 ln^2t/sqrt(1-t^4) dt.
4. Introduce F(s)=integral_0^1 t^{s-1}/sqrt(1-t^4)dt, s>0. Setting z=t^4 gives F(s)=B(s/4,1/2)/4. Differentiate twice at s=1; dominated convergence applies for s in any compact positive interval.
5. Logarithmic differentiation yields F'/F=[psi(s/4)-psi(s/4+1/2)]/4 and (ln F)''=[psi_1(s/4)-psi_1(s/4+1/2)]/16.
6. Reflection gives psi(1/4)-psi(3/4)=-pi. From psi_1(z)=sum_{n>=0}(n+z)^(-2), the difference is 16 sum_{n>=0}[(4n+1)^(-2)-(4n+3)^(-2)]=16G.
7. Gamma reflection yields F(1)=Gamma(1/4)^2/[4sqrt(2pi)]. Combine F''=F[(ln F)'^2+(ln F)''].

**Alternative — hypergeometric representation.** Expand (1-t^4)^(-1/2)=sum binom(2n,n)t^{4n}/4^n and integrate nonnegative terms:
$$I=2\sum_{n\ge0}\frac{\binom{2n}{n}}{4^n(4n+1)^3}=2{}_4F_3\left(\begin{matrix}1/2,1/4,1/4,1/4\\5/4,5/4,5/4\end{matrix};1\right).$$
To evaluate this series, first define F(s)=sum binom(2n,n)/[4^n(4n+s)]=(1/s)2F1(1/2,s/4;1+s/4;1). Gauss summation gives the same beta quotient, and two differentiations recover I. This is a series-first derivation of the same parameter identity.

**Equivalent elliptic form.** t=sin(theta)/sqrt(1+cos^2(theta)), dt/sqrt(1-t^4)=dtheta/sqrt(1+cos^2(theta)) on 0<theta<pi/2; this yields the corresponding logarithmic elliptic integral.

**Generalized rule.** F(s;m,p)=integral_0^1 t^{s-1}(1-t^m)^(-p)dt=B(s/m,1-p)/m for s,m>0, p<1. Log moments follow by derivatives in s; log(1-t^m) moments by derivatives in p (with sign (-1)^k). Gamma, polygamma and Bell-polynomial simplification follow automatically.

## D03 — Polylogarithm at one half

**Input.** h(x)=asinh x+atan x, q=h'(x).
$$I=\int_0^\infty q(1+\tanh h)[\ln(2\cosh h)+h]^2[\ln(2\cosh h)-h]dx.$$

**Answer.**
$$I=2\operatorname{Li}_4(1/2)+\frac74\zeta(3)\ln2-\frac{\pi^2\ln^22}{12}-\frac{\ln^42}{6}.$$

**Derivation.**
1. u=h(x) increases from zero to infinity; du=q dx.
2. ln(2cosh u)+u=ln(1+e^{2u}); ln(2cosh u)-u=ln(1+e^{-2u}).
3. Set t=1/(1+e^{2u}), so dt/du=-2t(1-t), 1+tanh u=2(1-t), and the two logarithms are -ln t and -ln(1-t).
4. Reverse bounds 1/2 to 0, obtaining I=-integral_0^{1/2} ln^2t ln(1-t)dt/t.
5. Since dLi_2(t)/dt=-ln(1-t)/t, integration by parts gives primitive ln^2t Li_2(t)-2 ln t Li_3(t)+2Li_4(t). At zero every term vanishes because Li_s(t)=O(t).
6. Put L=ln 2, evaluate at t=1/2: I=L^2Li_2(1/2)+2L Li_3(1/2)+2Li_4(1/2).
7. Use Li_2(1/2)=pi^2/12-L^2/2 and Li_3(1/2)=7zeta(3)/8-pi^2 L/12+L^3/6. These are standard polylogarithm functional values; the first follows from reflection, the second from the trilogarithm identity proved below. Combining gives the answer.

**Derivation of trilogarithm value.** For 0<t<1, use the reflection and Landen identities for Li_2, obtained by differentiating both sides and matching at zero:
$$\operatorname{Li}_2(t)+\operatorname{Li}_2(1-t)=\zeta(2)-\ln t\ln(1-t),\qquad \operatorname{Li}_2(-t/(1-t))=-\operatorname{Li}_2(t)-\tfrac12\ln^2(1-t).$$
Differentiate the following identity using dLi_3(z)/dz=Li_2(z)/z and the two identities above, and match the constant at t->0:
$$\operatorname{Li}_3(t)+\operatorname{Li}_3(1-t)+\operatorname{Li}_3(-t/(1-t))=\zeta(3)+\zeta(2)\ln(1-t)-\tfrac12\ln t\ln^2(1-t)+\tfrac16\ln^3(1-t).$$
At t=1/2, Li_3(-1)=-(1-2^{-2})zeta(3)=-3zeta(3)/4 from the alternating series. Solve for Li_3(1/2).

**Alternative — exponential/series.** Expand -ln(1-t)=sum t^n/n. Direct integration of t^{n-1}ln^2t at t=1/2 gives
$$I=\sum_{n\ge1}2^{-n}\left(\frac{L^2}{n^2}+\frac{2L}{n^3}+\frac2{n^4}\right).$$
Equivalently, t=e^{-v} gives -integral_L^infty v^2 ln(1-e^{-v})dv and A01 evaluates it.

**Generalized rule.** For 0<a<1, integer m>=0, -integral_0^a ln^m(t)ln(1-t)dt/t=sum_{k=0}^m(-1)^k m!/(m-k)! ln^{m-k}(a)Li_{k+2}(a). Prefer exact special values at algebraic arguments, but do not force a reduction without a valid identity.

## D04 — Tricomi U, Bessel K, Mellin transforms and Schwinger parameters

**Input.**
$$I=\pi\int_{-\infty}^\infty\cosh x\sinh^2x\,e^{\sinh x-2e^{\sinh x}}U^2(1/2,1,2e^{\sinh x})dx.$$

**Answer.**
$$I=\frac{\pi^2}{4}\left[(\gamma+3\ln2)^2+\frac{\pi^2}3\right].$$

**Derivation.**
1. u=sinh x, du=cosh x dx; then t=e^u, dt=e^u du, u=ln t, bounds 0 to infinity.
2. Recognize K_0(t)=sqrt(pi)e^{-t}U(1/2,1,2t), reducing the integral to integral_0^infty K_0(t)^2 ln^2t dt.
3. Introduce M(s)=integral_0^infty t^{s-1}K_0(t)^2dt for s>0. K_0(t)=O(1+|ln t|) near zero and O(e^{-t}/sqrt t) at infinity; these bounds justify differentiation in s on compact positive intervals.
4. Product identity K_0(t)^2=2 integral_0^infty K_0(2t cosh v)dv. This follows by multiplying K_0(t)=(1/2)integral_R exp(-t cosh a) da and changing coordinates (a,b)=(p+v,p-v), Jacobian 2; cosh a+cosh b=2cosh p cosh v.
5. Use integral_0^infty t^{s-1}K_0(ct)dt=2^{s-2}c^{-s}Gamma(s/2)^2; derive it by inserting K_0(ct)=(1/2)integral_0^infty z^{-1}exp(-z-c^2t^2/(4z))dz, integrating t via the gamma integral, then integrating z. By positivity Tonelli applies.
6. Substitute c=2cosh v. Then M(s)=(1/2)Gamma(s/2)^2 integral_0^infty sech^s(v)dv. Setting w=tanh v and z=w^2 gives integral sech^s(v)dv=(1/2)B(1/2,s/2). Gamma duplication now yields
$$M(s)=2^{s-3}\Gamma^4(s/2)/\Gamma(s).$$
7. Differentiate: (ln M)'=ln2+2psi(s/2)-psi(s), (ln M)''=psi_1(s/2)-psi_1(s). At s=1, M(1)=pi^2/4, psi(1)=-gamma, psi(1/2)=-gamma-2ln2, psi_1(1)=pi^2/6, psi_1(1/2)=pi^2/2. The psi values follow by gamma duplication; trigamma values by its series. Thus I=M''(1) is as stated.

**Alternative — two Schwinger parameters.** Insert K_0(t)=(1/2)integral z^{-1}exp(-z-t^2/(4z))dz twice. Integrating t first gives
$$M(s)=2^{s-3}\Gamma(s/2)\int_0^\infty\int_0^\infty e^{-u-v}\frac{(uv)^{s/2-1}}{(u+v)^{s/2}}du\,dv.$$
Set r=u+v, z=u/r, Jacobian r. The double integral factors as Gamma(s/2)B(s/2,s/2), proving the same quotient by an independent route. Differentiate twice.

**Generalized rule.** Product Mellin kernels for K_nu should be recognized via their parameter representations. For equal orders, real s>2|nu|,
$$\int_0^\infty t^{s-1}K_\nu^2(t)dt=\frac{2^{s-3}\Gamma(s/2)^2\Gamma(s/2+\nu)\Gamma(s/2-\nu)}{\Gamma(s)}.$$
Derive with the same two-parameter method using K_nu(t)=(1/2)(t/2)^nu integral z^{-nu-1}exp(-z-t^2/(4z))dz. Mellin differentiation generates arbitrary integer logarithmic moments. Avoid using this convergence condition for complex nu without replacing |nu| by |Re nu|.

## D05 — Error function, inverse trigonometric difference and Binet's formula

**Input.** L(x)=-ln(erfc x).
$$I=\frac1{\pi^{3/2}}\int_0^\infty\frac{e^{-x^2}}{\operatorname{erf}x}\arcsin\left(\frac{6\pi L(x)}{\sqrt{(4\pi^2+9L^2(x))(16\pi^2+9L^2(x))}}\right)dx.$$

**Answer.**
$$I=\tfrac12\ln\frac{\Gamma(1/3)}{\Gamma(2/3)}+\tfrac1{12}\ln(2/9)-\tfrac16.$$

**Derivation.**
1. u=erf x, du=2e^{-x^2}dx/sqrt(pi), with 0<u<1. The prefactor times dx becomes du/(2pi u).
2. v=-ln(1-u)=L; u=1-e^{-v}, du/u=dv/(e^v-1).
3. t=v/(2pi); the arcsine argument simplifies to 3t/sqrt[(1+9t^2)(4+9t^2)].
4. Let A=atan(3t), B=atan(3t/2). Then sin(A-B)=(3t-3t/2)/sqrt[(1+9t^2)(1+9t^2/4)], exactly the arcsine argument. Since 0<=A-B<pi/2, arcsin(sin(A-B))=A-B.
5. Hence I=integral_0^infty [atan(3t)-atan(3t/2)]dt/(e^{2pi t}-1). Near zero the numerator is O(t); at infinity the exponential dominates.
6. Apply Binet's second formula, valid for positive z:
$$\ln\Gamma(z)=(z-\tfrac12)\ln z-z+\tfrac12\ln(2\pi)+2\int_0^\infty\frac{\arctan(t/z)}{e^{2\pi t}-1}dt.$$
7. Subtract the formula for z=2/3 from z=1/3. The difference of elementary parts is -(1/6)ln(2/9)+1/3. Divide by two.

**Alternative — sine-Laplace and digamma.** For a,b>0, atan(t/a)-atan(t/b)=integral_0^infty (e^{-ay}-e^{-by})sin(ty)dy/y; prove by differentiating with respect to t and integrating back from zero. Expand 1/(e^{2pi t}-1)=sum_{n>=1}e^{-2pi nt}. Interchange integrations using absolute integrability (near t=0 use |sin ty|<=ty, and y has exponential decay). Integrate sin(ty) against the exponential and sum using the partial fraction expansion of coth:
$$\sum_{n\ge1}\frac{y}{4\pi^2n^2+y^2}=\tfrac14\coth(y/2)-\tfrac1{2y}.$$
Thus I(a,b)=1/4 integral_0^infty (e^{-ay}-e^{-by})[coth(y/2)-2/y]dy/y. Define R(a)=ln Gamma(a)-(a-1/2)ln a+a-(1/2)ln(2pi). From the standard integral psi(a)=integral_0^infty [e^{-y}/y-e^{-ay}/(1-e^{-y})]dy (combined integrand), and Frullani ln a=integral_0^infty (e^{-y}-e^{-ay})dy/y, subtract to obtain
$$R'(a)=\psi(a)-\ln a+\frac1{2a}=-\frac12\int_0^\infty e^{-ay}[\coth(y/2)-2/y]dy.$$
Integrate R' from a to b: I(a,b)=[R(a)-R(b)]/2. Set a=1/3,b=2/3. This does not require taking Binet's second formula as a starting point.

**Generalized rule.** For a,b>0, use the Binet difference kernel above to reduce paired arctangents over a Bose-Einstein denominator to log-gamma differences. Detect sine-difference identities before invoking inverse trigonometric rewrites; restrict principal branches.

## D06 — Logarithmic Frullani integral via gamma regularization

**Input.**
$$I=\int_0^\infty\frac{2x[(1+x^2)^{-3}-(1+x^2)^{-4}]\ln\ln(1+x^2)}{\ln(1+x^2)}dx.$$

**Answer.**
$$I=\frac{\ln^22-\ln^23}{2}-\gamma\ln(3/2).$$

**Derivation.**
1. t=ln(1+x^2), dt=2x dx/(1+x^2). Then (1+x^2)^{-2}=e^{-2t}, (1+x^2)^{-3}=e^{-3t}, and bounds 0 to infinity. Reduce to integral (e^{-2t}-e^{-3t})ln t dt/t.
2. For a,b>0 define F(s)=integral_0^infty t^{s-1}(e^{-at}-e^{-bt})dt. Because the difference is O(t) at zero, F is analytic in Re s>-1; at infinity it decays exponentially. For Re s>0 use the gamma integral to obtain F(s)=Gamma(s)(a^{-s}-b^{-s}). Extend across s=0 by cancellation of the removable pole.
3. F'(0) is the reduced log-moment integral. Expand Gamma(s)=1/s-gamma+O(s), and a^{-s}-b^{-s}=s ln(b/a)+s^2(ln^2 a-ln^2 b)/2+O(s^3).
4. Multiply, extract the coefficient of s, and set a=2,b=3.

**Alternative — remove the singularity before integrating.** (e^{-at}-e^{-bt})/t=integral_a^b e^{-ut}du for 0<a<b. Interchange the u,t integrations; absolute integrability follows from a>0 and integrability of |ln t| near zero. For each u, v=ut gives integral_0^infty e^{-ut}ln t dt=(-gamma-ln u)/u, since Gamma'(1)=-gamma. Integrate in u to recover the result.

**Generalized rule.** For integer n>=0, the nth log moment of a difference of exponentials divided by t equals n! times [s^n]Gamma(s)(a^{-s}-b^{-s}). The cancellation must occur before evaluation at s=0. Multiple exponentials with coefficients summing to zero admit the same technique; higher-order zero conditions extend the domain in s.

## D07 — Dirichlet beta and a trigonometric Fourier sum

**Input.**
$$I=\frac12\int_0^\infty\frac{\ln^4(x+\sqrt{1+x^2})}{1+x^2}dx.$$

**Answer.**
$$I=\frac{5\pi^5}{64}.$$

**Derivation.**
1. h=asinh x, dh=dx/sqrt(1+x^2), sqrt(1+x^2)=cosh h. Thus I=(1/2)integral_0^infty h^4 sech h dh.
2. t=e^{-h}, dh=-dt/t, sech h=2t/(1+t^2), h=-ln t. Hence I=integral_0^1 ln^4t/(1+t^2)dt.
3. Geometric expansion gives 1/(1+t^2)=sum_{n>=0}(-1)^n t^{2n}. Interchange by absolute integrability of integrated terms: sum 4!/(2n+1)^5 converges.
4. Integrate monomials with the fourth log moment to obtain I=24 beta_D(5), beta_D(s)=sum_{n>=0}(-1)^n/(2n+1)^s.
5. Evaluate beta_D(5) using the fifth-order sine Fourier sum below, obtaining 5pi^5/1536. Multiply by 24.

**Alternative — Mellin reflection and derivative.** Let F(s)=integral_0^infty t^{s-1}/(1+t^2)dt for 0<s<2. Substitution v=t^2 followed by beta reflection gives F(s)=pi/[2 sin(pi s/2)]. Differentiating four times at s=1 yields F^{(4)}(1)= (pi/2)*(pi/2)^4*5=5pi^5/32, because sec z=1+z^2/2+5z^4/24+O(z^6). Inversion t=1/v shows the contributions below and above 1 are equal at s=1 for an even logarithm power. Thus I=F^{(4)}(1)/2=5pi^5/64.

**Fourier evaluation (independent).** For 0<x<2pi, S_1(x)=sum sin(nx)/n=(pi-x)/2, from Im[-ln(1-r e^{ix})] as r->1-. Let S_{2k+1}(x)=sum sin(nx)/n^{2k+1}. Since S_3''=-S_1 and S_5''=-S_3, integrate twice at each stage with zero endpoint values at 0,2pi. One gets S_3=x^3/12-pi x^2/4+pi^2 x/6 and S_5=-x^5/240+pi x^4/48-pi^2 x^3/36+pi^4 x/90. Evaluating at x=pi/2 gives beta_D(5)=5pi^5/1536. Termwise differentiation can be justified first with Abel factors r^n, or using uniform convergence after integration.

**Generalized rule.** For integer k>=0, integral_0^1 ln^{2k}t/(1+t^2)dt=(2k)! beta_D(2k+1)=|E_{2k}| pi^{2k+1}/2^{2k+2}, where E_{2k} are Euler numbers from sech z. Derive via Mellin reflection and even symmetry rather than hardcoding beta constants.

## D08 — Gaussian logarithmic moments and polygamma reduction

**Input.**
$$I=\frac18\int_0^\infty\frac{e^{x+1-e^x}\ln^2(e^x-1)}{\sqrt{e^x-1}}dx.$$

**Answer.**
$$I=\frac{\sqrt\pi}{8}\left[(\gamma+2\ln2)^2+\frac{\pi^2}{2}\right].$$

**Derivation.**
1. v=e^x-1, dv=e^x dx; e^{1-e^x}=e^{-v}. Then I=(1/8)integral_0^infty v^{-1/2}e^{-v}ln^2v dv.
2. t=sqrt v gives dv=2t dt, ln v=2ln t; I=integral_0^infty e^{-t^2}ln^2t dt.
3. F(s)=integral_0^infty t^{s-1}e^{-t^2}dt=Gamma(s/2)/2 for s>0. Differentiation twice under the integral is valid on compact positive s intervals.
4. F''(1)=Gamma(1/2)[psi(1/2)^2+psi_1(1/2)]/8. Use the duplication/reflection and trigamma-series values from D04.

**Alternative — Gaussian moments from duplication.** From step 1, I=Gamma''(1/2)/8. Differentiate the duplication formula Gamma(s)Gamma(s+1/2)=2^{1-2s}sqrt(pi)Gamma(2s) at s=1/2. Log differentiation gives psi(1/2)+psi(1)=-2ln2+2psi(1); differentiate again to get psi_1(1/2)+psi_1(1)=4psi_1(1). The same answer follows without introducing F(s).

**Generalized rule.** For a,b,s>0 and integer n>=0,
$$\int_0^\infty t^{s-1}e^{-at^b}\ln^n t\,dt=\frac{\partial^n}{\partial s^n}\left[\frac{a^{-s/b}}b\Gamma(s/b)\right].$$
The derivatives can be built as Bell polynomials; for n=2 the multiplier is [(psi(s/b)-ln a)^2+psi_1(s/b)]/b^2.

## D09 — A coupled double integral reduced by a geometric/logarithmic series

**Input.**
$$I=\int_0^\infty\int_0^\infty\frac{\operatorname{sech}^2u\,e^{-v}\ln(\tanh u)\ln(1-e^{-v})\ln(1-\tanh u+e^{-v}\tanh u)}{\tanh u\,(1-e^{-v})}\,dv\,du.$$

**Answer.**
$$I=-\zeta(5).$$

**Derivation.**
1. x=tanh u and y=1-e^{-v}. Then dx=sech^2u du, dy=e^{-v}dv; each variable maps (0,infinity) to (0,1).
2. The final log argument is 1-xy. The reduced integral is integral_0^1 integral_0^1 ln x ln y ln(1-xy)/(xy)dy dx.
3. Expand ln(1-xy)=-sum_{n>=1}(xy)^n/n. The negative of the integrand is nonnegative, so Tonelli justifies termwise integration, with finite resulting sum.
4. Each term factors: -1/n *[integral_0^1 x^{n-1}ln x dx]^2=-1/n^5, since that integral is -1/n^2. Sum to get -zeta(5).

**Alternative — product-variable reduction.** Set z=xy, keep x; dy=dz/x, integration region 0<z<x<1. Since ln y=ln z-ln x,
$$I=\int_0^1\frac{\ln(1-z)}z\left[\int_z^1\frac{\ln x(\ln z-\ln x)}x dx\right]dz.$$
Set w=ln x, integrate w(ln z-w) from ln z to 0; the bracket equals -ln^3 z/6. Then I=-(1/6)integral_0^1 ln^3z ln(1-z)dz/z. Expand -ln(1-z), or use A01's higher-order polylog ladder at its endpoint, to evaluate the moment as -zeta(5).

**Generalized rule.** For integers p,q>=0,
$$\int_0^1\int_0^1\frac{\ln^p x\ln^q y\ln(1-xy)}{xy}dxdy=(-1)^{p+q+1}p!q!\zeta(p+q+3).$$
More generally the kernel depends on the product; product variables reduce dimension by a convolution of logarithmic powers. For a d-dimensional version, powers p_j produce a zeta value of order 1+sum(p_j+1) with sign (-1)^{1+sum p_j} and factor product p_j!.

## D10 — Quadratic Mellin kernel and roots of unity

**Input.**
$$I=\int_{-1}^1\frac{\operatorname{arctanh}^2x}{(1-x^2)(1+2/\sqrt{1-x^2})}dx.$$

**Answer.**
$$I=\frac{16\pi^3}{81\sqrt3}.$$

**Derivation.**
1. h=atanh x, dh=dx/(1-x^2), cosh h=1/sqrt(1-x^2). Reduce to integral_R h^2/(1+2cosh h) dh.
2. t=e^h, dh=dt/t, cosh h=(t+t^{-1})/2. Then I=integral_0^infty ln^2t/(1+t+t^2) dt.
3. For 0<s<2 introduce F(s)=integral_0^infty t^{s-1}/(1+2t cos theta+t^2)dt, theta=pi/3. Factor the denominator as (t+e^{i theta})(t+e^{-i theta}).
4. Partial fractions give [1/(t+e^{-i theta})-1/(t+e^{i theta})]/(2i sin theta). For 0<s<1, integral_0^infty t^{s-1}/(t+a)dt=a^{s-1}pi/sin(pi s) for a off the negative real axis (extend from positive a by analyticity). Thus
$$F(s)=\frac{\pi\sin((1-s)\theta)}{\sin\theta\sin(\pi s)}.$$
Analytically extend to 0<s<2, removing the apparent pole at s=1; domination also permits differentiation there.
5. Write s=1+z. The quotient becomes pi sin(theta z)/[sin theta sin(pi z)]=theta/sin theta*[1+(pi^2-theta^2)z^2/6+O(z^4)].
6. Therefore F''(1)=theta(pi^2-theta^2)/(3sin theta). Substitute theta=pi/3.

**Alternative — Dirichlet series and cotangent.** Inversion t=1/v shows I=2 integral_0^1 ln^2t/(1+t+t^2)dt. On 0<t<1, 1/(1+t+t^2)=(1-t)/(1-t^3)=sum_{n>=0}(t^{3n}-t^{3n+1}). Each difference is nonnegative, so I=4 sum_{n>=0}[(3n+1)^(-3)-(3n+2)^(-3)]. Write this as (4/27)sum_{n in Z}(n+1/3)^(-3). Differentiating the standard cotangent partial fractions twice gives sum_{n in Z}(n+a)^(-3)=pi^3 csc^2(pi a)cot(pi a). At a=1/3 this is 4pi^3/(3sqrt3), yielding the result.

**Generalized rule.** For theta in (0,pi), 0<Re s<2, the Mellin formula above covers a two-conjugate-root denominator. Differentiate at interior s for logarithmic moments; at s=1 expand the removable ratio before differentiation. Rational angles can be evaluated by periodic Dirichlet sums. Complex partial fractions require branch-safe conjugate pairing.

# Part O — Ten ordinary differential equations

The ODE examples span separable, linear, Bernoulli, Riccati, exact, homogeneous, Euler, Airy, Bessel and coupled nonlinear systems. Each solver must retain singular solutions lost through division and delimit the maximal regular interval containing the initial point.

## O01 — Separable equation leading to Lambert W

**Input.** h=asinh x+atan x, q=1/sqrt(1+x^2)+1/(1+x^2).
$$y'=q\frac{y}{1+y},\qquad y(0)=1.$$

**Answer.**
$$y(x)=W_0(e^{1+h(x)}),\qquad x\in\mathbb R.$$

**Derivation.**
1. On the initial positive branch divide by y/(1+y); (1+1/y)dy=q dx.
2. Integrate: y+ln y=h+C. At x=0, h=0, y=1, so C=1.
3. Exponentiate: y e^y=e^{1+h}.
4. The argument is positive, so the unique real solution is the principal Lambert W branch. This also guarantees y>0 everywhere.

**Alternative — inverse-function recognition.** Define F(y)=y e^y. Its derivative is e^y(1+y), and along the equation dF(y)/dx=qF(y). Solve this linear equation directly: F(y)=e^{1+h}. Invert F.

**Verification.** Differentiating y e^y=e^{1+h} gives e^y(1+y)y'=q y e^y; cancel e^y. At x=0 W_0(e)=1. The excluded equilibrium y=0 also solves the ODE but not the IVP; y=-1 is undefined in the input.

**Generalized rule.** Separate y' = g(x) f(y); maintain zero solutions of f, integrate 1/f; recognize inverse of y+ln y via W. For branches with y<0, integrate ln|y| and use appropriate real W branches only where they exist. Do not divide by f at its zeros.

## O02 — Linear ODE with a Fresnel forcing

**Input.** h=asinh x, q=(1+x^2)^(-1/2).
$$y'+2hqy=q e^{-h^2}\cos(h^2),\qquad y(0)=0.$$

**Answer.**
$$y=e^{-h^2}\sqrt{\frac\pi2}C_F\left(\sqrt{\frac2\pi}h\right),$$
where C_F(z)=integral_0^z cos(pi t^2/2)dt is Fresnel C.

**Derivation.**
1. Let t=h(x), Y(t)=y(x), y'=qY_t. Divide by q>0: Y_t+2tY=e^{-t^2}cos(t^2).
2. Integrating factor mu=e^{integral 2t dt}=e^{t^2}.
3. Multiply through: (e^{t^2}Y)'=cos(t^2).
4. Integrate from 0 to t: e^{t^2}Y=integral_0^t cos(s^2)ds. Change variables z=s sqrt(2/pi) to get the answer.

**Alternative — variation of constants.** The homogeneous solution is Y_h=ce^{-t^2}. Replace c with c(t): Y_t+2tY=e^{-t^2}c'(t), so c'=cos(t^2). Solve with c(0)=0. An equivalent entire series is e^{-t^2} sum_{n>=0}(-1)^n t^{4n+1}/[(2n)!(4n+1)].

**Verification.** If F(t)=sqrt(pi/2)C_F(sqrt(2/pi)t), then F'=cos(t^2). Differentiate e^{-t^2}F(t), and multiply by q; the 2hqy term cancels. Initial value is zero.

**Generalized rule.** y'+p(x)y=f(x) -> y=mu^{-1}[C+integral mu f dx], mu=e^{integral p dx}. When both p and f contain a shared derivative q, first transform x to t=h(x). Invoke symbolic integration on the transformed forcing, not before simplifying the integrating factor.

## O03 — Bernoulli equation and a hidden separable scaling

**Input.**
$$y'+\frac yx=x^2e^{-x}y^3,\qquad y(1)=1,\quad x>0.$$

**Answer.**
$$y(x)=\frac1{x\sqrt{1-2/e+2e^{-x}}}.$$

**Derivation.**
1. y stays positive locally near 1; set v=y^{-2}. Then v'=-2y^{-3}y'. Multiply ODE by -2y^{-3} to obtain v'-(2/x)v=-2x^2 e^{-x}.
2. Integrating factor x^{-2}; (x^{-2}v)'=-2e^{-x}.
3. Integrate x^{-2}v=2e^{-x}+C. At x=1, v=1, giving C=1-2/e>0.
4. Invert v=y^{-2}; choose the positive sign from the initial value. The radicand is positive for all x>0.

**Alternative — scaling.** Put w=xy; y'=w'/x-w/x^2, so y'+y/x=w'/x. Substitute y=w/x on the right: w'=e^{-x}w^3. Separating gives -1/(2w^2)=-e^{-x}+C_0. Restore w(1)=1 and solve.

**Verification.** For D=1-2/e+2e^{-x}, y=x^{-1}D^{-1/2}. Then y'+y/x=e^{-x}/(xD^{3/2})=x^2 e^{-x}y^3. At x=1, D=1. y=0 is an additional solution of the original ODE.

**Generalized rule.** For y'+py=qy^n, n!=0,1, on nonzero branches v=y^{1-n} gives v'+(1-n)pv=(1-n)q. Alternatively factor out the homogeneous solution. Track real powers and restore zero solutions where valid.

## O04 — Riccati equation reducible to erfi and a linear second-order ODE

**Input.**
$$y'=y^2+1-x^2,\qquad y(0)=1.$$

**Answer.**
$$y=x+\frac{e^{x^2}}{1-\frac{\sqrt\pi}{2}\operatorname{erfi}x}.$$
This holds on the maximal connected interval containing zero where the denominator is nonzero.

**Derivation.**
1. Search for a particular polynomial solution y_p=ax+b. Matching coefficients yields y_p=x (and also y_p=-x is not a solution, because its derivative is -1 while the RHS would be 1).
2. Set w=y-x. Then w'=w^2+2xw; w(0)=1.
3. Let z=1/w; z'=-w'/w^2=-1-2xz. This is linear.
4. Multiply by e^{x^2}: (ze^{x^2})'=-e^{x^2}.
5. Integrate z=e^{-x^2}[1-(sqrt(pi)/2)erfi(x)], using erfi(x)=(2/sqrt(pi))integral_0^x e^{s^2}ds.
6. Restore w=1/z and y=x+w.

**Alternative — linearization and reduction of order.** Set y=-u'/u. Then y'=-u''/u+y^2; substitution gives u''+(1-x^2)u=0. A nonzero solution is u_0=e^{-x^2/2}. Seek u=u_0 v; then u_0 v''+2u_0'v'=0, so v''-2xv'=0 and v'=C e^{x^2}. Set u(0)=1,u'(0)=-1, obtaining u=e^{-x^2/2}[1-integral_0^x e^{s^2}ds]. Then -u'/u reproduces the result.

**Verification.** Let D=1-integral_0^x e^{s^2}ds; D'=-e^{x^2}. w=e^{x^2}/D gives w'=2xw+w^2. Hence y'=1+2xw+w^2=1-x^2+y^2. D(0)=1. The particular solution y=x was lost in the division by w but is valid for other initial data.

**Generalized rule.** Riccati y'=a y^2+b y+c with known y_p: y=y_p+1/z gives z'+(2ay_p+b)z=-a. When a!=0, the alternative y=-u'/(a u) yields u''-(b+a'/a)u'+ac u=0. Search rational, polynomial and special-function logarithmic derivatives for y_p. A zero of u corresponds to a pole, not an ordinary crossing.

## O05 — Exact differential equation with an implicit exponential-logarithmic invariant

**Input.**
$$\left(ye^{xy}+2x\right)+\left(xe^{xy}+\frac{2y}{1+y^2}\right)y'=0,\qquad y(0)=1.$$

**Answer.**
$$e^{xy}+\ln(1+y^2)+x^2=1+\ln2.$$
This is a local implicit branch through (0,1); it is not a claim that a single real y(x) exists for every x.

**Derivation.**
1. Set M=ye^{xy}+2x, N=xe^{xy}+2y/(1+y^2). Then M_y=(1+xy)e^{xy}=N_x, so the differential form M dx+N dy is exact on R^2.
2. Integrate M with respect to x holding y fixed: F=e^{xy}+x^2+g(y), valid also at y=0 by direct differentiation.
3. Differentiate F with respect to y: F_y=xe^{xy}+g'(y). Match N to find g'=2y/(1+y^2); integrate g=ln(1+y^2).
4. Along a solution F_x+F_y y'=0 implies F is constant. Evaluate F(0,1)=1+ln2.
5. At the initial point F_y=1!=0; the implicit function theorem guarantees a unique local differentiable branch. Continue only while regular and compatible with the original equation.

**Alternative — path integral or total derivative.** Recover F via the path integral from (0,0) to (x,0) then (x,y): integral M(s,0)ds + integral N(x,t)dt = x^2+e^{xy}-1+ln(1+y^2). The additive -1 is immaterial. This avoids guessing the potential.

**Verification.** Implicit differentiation reproduces exactly the input; plugging in (0,1) satisfies the level set. No elementary explicit inversion is asserted.

**Generalized rule.** Test M_y=N_x; on a simply connected regular domain reconstruct F by partial integration or path integration. If no explicit inverse is recognized, return F(x,y)=C with branch and regularity information. For non-exact forms test integrating factors depending on x or y using (M_y-N_x)/N and (N_x-M_y)/M respectively.

## O06 — Homogeneous equation, logarithmic scaling and cubic hyperbolic inversion

**Input.**
$$y'=\frac yx+\frac{x^2}{x^2+y^2},\qquad y(1)=0,\quad x>0.$$

**Answer.**
$$y=2x\sinh\left[\frac13\operatorname{arsinh}\left(\frac32\ln x\right)\right].$$

**Derivation.**
1. Detect dependence on ratio v=y/x. Then y=xv and y'=v+xv'.
2. Cancel v: xv'=1/(1+v^2). Separate (1+v^2)dv=dx/x.
3. Integrate v+v^3/3=ln x+C. At x=1,v=0 -> C=0.
4. To invert v^3+3v=3ln x, put v=2sinh a. Identity sinh(3a)=3sinh a+4sinh^3 a gives v^3+3v=2sinh(3a).
5. Solve a=(1/3)asinh[(3/2)ln x], then restore y=xv. Cubic derivative 3(v^2+1)>0 guarantees the unique real branch.

**Alternative — algebraic inversion.** Cardano gives v=cbrt((3/2)ln x+sqrt(1+(9/4)ln^2 x))+cbrt((3/2)ln x-sqrt(1+(9/4)ln^2 x)). Real cube roots give the same sinh expression, using asinh z=ln(z+sqrt(1+z^2)). The hyperbolic form is numerically less cancellation-prone near ln x=0.

**Verification.** Differentiate v+v^3/3=ln x to get (1+v^2)v'=1/x, so y'=v+1/(1+v^2). At x=1, v=0.

**Generalized rule.** For y'=F(y/x), set v=y/x and t=ln|x| on x!=0, yielding dv/dt=F(v)-v. Retain equilibrium slopes F(v)=v. Invert monotone algebraic relations with exact real root selection rather than unqualified fractional powers.

## O07 — Resonant Cauchy–Euler equation

**Input.**
$$x^2y''-3xy'+4y=x^2\ln x,\quad y(1)=y'(1)=0,\quad x>0.$$

**Answer.**
$$y=\frac{x^2\ln^3 x}{6}.$$

**Derivation.**
1. Set t=ln x and Y(t)=y(x). Chain rule gives xy'=Y_t, x^2y''=Y_{tt}-Y_t.
2. Substitute: Y_{tt}-4Y_t+4Y=e^{2t}t, or (D_t-2)^2Y=e^{2t}t.
3. Factor the repeated characteristic root: let Y=e^{2t}V; (D_t-2)Y=e^{2t}V_t and (D_t-2)^2Y=e^{2t}V_{tt}.
4. Reduce to V_{tt}=t. Integrate twice: V=t^3/6+C_1 t+C_2.
5. Y(0)=0 -> C_2=0. Because y'(1)=Y_t(0)=2C_2+C_1, C_1=0. Restore x.

**Alternative — indicial operator.** Define E=x d/dx. Since x^2D_x^2=E(E-1), the operator equals (E-2)^2. For a test power x^a, (E-2)^2 x^a=(a-2)^2x^a. Differentiate three times in a and set a=2: (E-2)^2[x^2 ln^3x]=6x^2 ln x. This parameter-differentiation route directly finds a particular solution. Homogeneous terms x^2 and x^2ln x are removed by the ICs.

**Verification.** The transformed second derivative V''=t is exact. At t=0, V=V'=0, confirming both initial conditions.

**Generalized rule.** Euler operators sum a_k x^kD^k=P(E), where x^kD^k=E(E-1)...(E-k+1). Substitute t=ln|x| and solve the constant-coefficient problem. Repeated roots produce logarithmic factors; resonant polynomial-exponential forcing can be solved by operator shifts or parameter derivatives.

## O08 — Hidden Airy equation under a nonlinear coordinate change

**Input.**
$$y''+\frac{x}{1+x^2}y'-\frac{\operatorname{arsinh}x}{1+x^2}y=0,\quad x\in\mathbb R.$$

**Answer (general solution).**
$$y=C_1\operatorname{Ai}(\operatorname{arsinh}x)+C_2\operatorname{Bi}(\operatorname{arsinh}x).$$

**Derivation.**
1. Set t=asinh x and q=t'=1/sqrt(1+x^2). Then q'=-x/(1+x^2)^{3/2} and q'/q=-x/(1+x^2).
2. With y=Y(t), y'=qY_t, y''=q^2Y_{tt}+q'Y_t.
3. Substitute into the ODE. The coefficient of Y_t is q'+xq/(1+x^2)=0; the remainder is q^2(Y_{tt}-tY)=0.
4. Divide by q^2>0. Recognize Airy's canonical ODE Y_{tt}-tY=0. Its fundamental solutions are Ai and Bi; their Wronskian is 1/pi, so they span the solution space.
5. Restore t=asinh x. For prescribed y(x0),y'(x0), solve the two-by-two system with basis values and q(x0) times their derivatives.

**Alternative — power series construction.** Let Y=sum a_n t^n. Equating coefficients of Y''=tY gives a_2=0 and a_{n+2}=a_{n-1}/[(n+2)(n+1)] for n>=1. Thus two arbitrary coefficients a_0,a_1 generate entire independent series. More explicitly,
$$Y=a_0{}_0F_1(;2/3;t^3/9)+a_1 t{}_0F_1(;4/3;t^3/9).$$
The ratio of successive terms verifies convergence for all t; these are equivalent basis functions to Ai and Bi.

**Verification.** Substitute y''=q^2Y''+q'Y' and y'=qY'; the residual is q^2(Y''-tY)=0. The coordinate is a global diffeomorphism, so no solutions are lost.

**Generalized rule.** For y''+P(x)y'+Q(x)y=0 and t=h(x), q=h'!=0, transformed coefficients are (q'+Pq)/q^2 and Q/q^2. To remove first derivatives choose q'/q=-P. Then compare the reduced potential with Airy, Bessel, Weber, hypergeometric, etc., rather than relying solely on syntax matching.

## O09 — Gauge transformation and fractional-order Bessel equation

**Input.** x>1, t=ln x, A=(1+1/t)/x, B=(1-1/(9t^2))/x^2.
$$y''+(A-2)y'+(1-A+B)y=0.$$

**Answer.**
$$y=e^x[C_1J_{1/3}(\ln x)+C_2Y_{1/3}(\ln x)].$$
Here Y_nu is the Bessel function of the second kind, not the dependent-variable notation used elsewhere.

**Derivation.**
1. Let y=e^x z, so y'=e^x(z'+z), y''=e^x(z''+2z'+z).
2. Divide by e^x and collect coefficients. The equation becomes z''+Az'+Bz=0.
3. Set t=ln x and z=Z(t). Then z'=Z_t/x, z''=(Z_{tt}-Z_t)/x^2.
4. Multiply by x^2: Z_{tt}+[xA-1]Z_t+x^2BZ=0.
5. Insert A,B: Z_{tt}+Z_t/t+(1-1/(9t^2))Z=0, or t^2Z''+tZ'+(t^2-1/9)Z=0.
6. Recognize Bessel equation of order nu=1/3. Since t>0 and W(J_nu,Y_nu)=2/(pi t), the basis is independent on the whole domain. Restore y=e^x Z(ln x).

**Alternative — Frobenius expansion.** Seek Z=t^r sum_{n>=0}a_n t^n. The lowest power gives r^2=1/9, so r=+/-1/3. Subsequent coefficients satisfy [(n+r)^2-1/9]a_n+a_{n-2}=0, a_{-1}=a_{-2}=0. All odd coefficients vanish; for r=nu the even coefficients reproduce J_nu(t)=sum_{k>=0}(-1)^k(t/2)^{2k+nu}/[k!Gamma(k+nu+1)]. For r=-nu obtain J_{-nu}. Since nu is noninteger, these form an alternative basis, and Y_nu=(cos(pi nu)J_nu-J_{-nu})/sin(pi nu).

**Verification.** The residual after both transformations is e^x/x^2 times [Z''+Z'/t+(1-nu^2/t^2)Z], which vanishes by the Bessel equation. x=1 is a singular endpoint and is excluded.

**Generalized rule.** Under y=g(x)z, with g!=0, transform y''+P y'+Qy=0 into z''+(P+2g'/g)z'+(Q+P g'/g+g''/g)z=0. Compose with t=h(x); use canonical coefficient fingerprints and regular singular point analysis to select the basis. Integer Bessel orders need a different independent solution than J_{-nu}.

## O10 — Coupled nonlinear system with a logistic radial variable and logarithmic phase

**Input.** a(t)=1/(1+t^2), b(t)=2t/(1+t^2).
$$\begin{aligned}x'&=a x(1-x^2-y^2)-b y,\\y'&=a y(1-x^2-y^2)+b x,\\(x(0),y(0))&=(1/2,0).\end{aligned}$$

**Answer.**
$$r(t)=[1+3e^{-2\arctan t}]^{-1/2},\quad \theta(t)=\ln(1+t^2),\quad (x,y)=r(t)(\cos\theta,\sin\theta).$$

**Derivation.**
1. Define s=x^2+y^2=r^2. Differentiate: s'=2xx'+2yy'=2as(1-s); the cross terms involving b cancel.
2. On 0<s<1, separate ds/[s(1-s)]=2a dt. Partial fractions give ln[s/(1-s)]=2atan t+C.
3. s(0)=1/4 gives C=ln(1/3). Solve s=1/(1+3e^{-2atan t}) and r=sqrt s>0.
4. Differentiate polar angle using theta'=(xy'-yx')/s=b, valid while s>0.
5. Integrate theta(t)=ln(1+t^2)+C_0, theta(0)=0 -> C_0=0. Restore x=r cos theta, y=r sin theta.

**Alternative — complex variable.** Set z=x+iy. The system becomes z'=[a(1-|z|^2)+ib]z. Factor z=w e^{i ln(1+t^2)}. Then w'=a(1-|w|^2)w, and real initial w(0)=1/2 gives a real positive logistic amplitude. Squaring w returns the scalar equation above.

**Verification.** From s'=2as(1-s), r'=ar(1-r^2); from theta'=b, x'=r'cos theta-r theta' sin theta=a x(1-s)-by; similarly y'=a y(1-s)+bx. The initial values follow immediately. For other data s=0 and s=1 are invariant sets; do not divide by s at the origin.

**Generalized rule.** For rotationally symmetric planar systems z'=[f(t,|z|^2)+i g(t,|z|^2)]z, reduce to s'=2s f(t,s), theta'=g(t,s). Solve the radial ODE first and then integrate phase. Detect conserved quantities or triangular invariant coordinates before applying general-purpose system methods.

# Part P — Ten partial differential equations

PDE problems specify their initial/boundary data and domain. A formula solving a PDE without the required conditions is not a complete answer. For nonlinear characteristic methods, the engine must track invertibility, distinguish classical from weak solutions, and not silently continue through shock formation. Here the nonlinear IVPs were selected to remain classical for the stated forward time domain.

## P01 — Variable-speed transport in two transformed coordinates

**Input.** x real, t>=0.
$$u_t+\frac{\sqrt{1+x^2}}{1+t}u_x=0,\qquad u(x,0)=e^{-\operatorname{arsinh}^2 x}.$$

**Answer.**
$$u(x,t)=\exp[-(\operatorname{arsinh}x-\ln(1+t))^2].$$

**Derivation.**
1. Set X=asinh x and T=ln(1+t), and write u(x,t)=U(X,T). Then u_x=U_X/sqrt(1+x^2), u_t=U_T/(1+t).
2. Substitution gives (U_T+U_X)/(1+t)=0, hence U_T+U_X=0.
3. Characteristics satisfy dX/dT=1; therefore X-T=xi constant and dU/dT=0.
4. The transformed initial condition is U(X,0)=e^{-X^2}, so U(X,T)=e^{-(X-T)^2}. Restore the original variables.

**Alternative — original characteristic flow.** dx/dt=sqrt(1+x^2)/(1+t). Separate and integrate asinh x-asinh xi=ln(1+t). The solution is constant on each curve, u=e^{-asinh^2 xi}. Eliminating xi yields the answer. The mapping xi->x is strictly increasing and onto R at every t>=0.

**Verification.** Let H=asinh x-ln(1+t). Then H_t=-1/(1+t), H_x=1/sqrt(1+x^2), so H_t+c H_x=0. The same equation holds for any differentiable function of H; choose e^{-H^2}. At t=0 it is the given initial profile.

**Generalized rule.** For u_t+a(t)b(x)u_x=0 with b!=0, let X=integral dx/b(x), T=integral_0^t a(s)ds. Then u=f(X-T) with f determined by the inverse coordinate map. Check ranges: a finite coordinate interval may require inflow boundary data.

## P02 — Transport with reaction and a characteristic-dependent source

**Input.** x real, t>=0.
$$u_t+xu_x+2u=x^2,\qquad u(x,0)=\sin x.$$

**Answer.**
$$u=e^{-2t}\sin(xe^{-t})+\frac{x^2}4(1-e^{-4t}).$$

**Derivation.**
1. Use characteristics dx/dt=x. With initial position xi, x(t)=xi e^t; hence xi=xe^{-t}.
2. Along a curve, U'(t)=u_t+xu_x, so U'+2U=xi^2 e^{2t}, U(0)=sin xi.
3. Multiply by e^{2t}: (e^{2t}U)'=xi^2 e^{4t}.
4. Integrate from zero: e^{2t}U=sin xi+xi^2(e^{4t}-1)/4.
5. Divide by e^{2t}, replace xi by xe^{-t}, and simplify.

**Alternative — stationary particular solution.** Seek p(x)=Ax^2. Then x p'+2p=4Ax^2, so A=1/4. Set v=u-x^2/4; v_t+xv_x+2v=0. Let w=e^{2t}v, satisfying pure transport. Hence w=sin(xe^{-t})-(xe^{-t})^2/4, giving the same answer.

**Verification.** With D=partial_t+x partial_x, D(xe^{-t})=0, D(e^{-2t})=-2e^{-2t}, and D(x^2)=2x^2. Applying D+2 to the answer kills the sinusoidal term and returns x^2. At t=0 the second term is zero.

**Generalized rule.** For u_t+c(x,t)u_x+a(x,t)u=f(x,t), solve characteristic X'=c(X,t); then U'+a(X,t)U=f(X,t) is linear and uses integrating factors. Keep the initial-to-final coordinate map and its inverse. A known particular solution can remove f before integration.

## P03 — Nonlinear transport/Burgers equation with Lambert W inversion

**Input.** x real, t>=0.
$$u_t+\frac{u}{1+3x^2}u_x=0,\qquad u(x,0)=e^{x+x^3}.$$

**Answer.** For t>0,
$$u(x,t)=\frac{W_0(te^{x+x^3})}{t},$$
with continuous extension u(x,0)=e^{x+x^3}.

**Derivation.**
1. Set X=x+x^3, a global strictly increasing diffeomorphism, and u(x,t)=U(X,t). Then u_x=(1+3x^2)U_X.
2. Reduce to U_t+UU_X=0, U(X,0)=e^X.
3. Along a characteristic from X=xi, U=e^xi is constant, and X(t)=xi+t e^xi.
4. Eliminate xi using xi=ln U: X=ln U+tU. Thus U e^{tU}=e^X and (tU)e^{tU}=t e^X.
5. Since t>0 the argument is positive, choose W_0, and divide by t.
6. The characteristic map derivative is 1+t e^xi>0 for t>=0 and its limits are +/-infinity. There is no forward shock. At t=0, W_0(z)/z->1 as z->0, yielding the initial profile.

**Alternative — implicit solution without special-function inversion.** The invariant ln U+tU-X=0 gives U_X=U/(1+tU) and U_t=-U^2/(1+tU), so U_t+UU_X=0. The implicit branch is uniquely determined by strict monotonicity for U>0. This is a legitimate exact solution even without a Lambert W backend.

**Verification.** Use the two implicit derivatives above and u_x=(1+3x^2)U_X. The denominator 1+tU is positive, and the residual vanishes for all finite x and t>0.

**Generalized rule.** For U_t+f(U)U_X=0 and initial g(xi), solve X=xi+t f(g(xi)), U=g(xi). Differentiate the characteristic map: J=1+t f'(g(xi))g'(xi). Before J=0, invert algebraically, through W, or implicitly. If J vanishes the classical solution can fail; for conservative laws do not label a multivalued solution as an entropy solution.

## P04 — Hamilton–Jacobi equation and monotone cubic inversion

**Input.** x real, t>=0.
$$u_t+\frac{1+x^2}{2}u_x^2=0,\qquad u(x,0)=\frac{\operatorname{arsinh}^4x}{4}.$$

**Answer.** Define X=asinh x. For t>0 set
$$\xi=\frac2{\sqrt{3t}}\sinh\left[\frac13\operatorname{arsinh}\left(\frac{3\sqrt{3t}}2X\right)\right].$$
Then
$$u=\frac{\xi^4}4+\frac{t\xi^6}2.$$
At t=0 use xi=X.

**Derivation.**
1. Change coordinate to X=asinh x. Then u_x=U_X/sqrt(1+x^2), so U_t+U_X^2/2=0 with U(X,0)=X^4/4.
2. Set p=U_X. Differentiate the PDE in X to obtain p_t+p p_X=0, initial p(X,0)=X^3.
3. Characteristics: p=xi^3, X=xi+t xi^3. The map derivative 1+3t xi^2>0 for t>=0, so it is invertible globally.
4. Along this curve, dU/dt=U_t+pU_X=-p^2/2+p^2=p^2/2=xi^6/2.
5. Integrate U=xi^4/4+t xi^6/2. To invert t xi^3+xi=X, set xi=2sinh a/sqrt(3t). Then xi+t xi^3=2sinh(3a)/(3sqrt(3t)). Thus a=(1/3)asinh(3sqrt(3t)X/2).

**Alternative — Hopf–Lax minimization.** For the convex Hamiltonian p^2/2, the forward solution with initial X^4/4 is the minimum over eta in R of eta^4/4+(X-eta)^2/(2t). The objective is strictly convex because its second derivative is 3eta^2+1/t>0. Its stationary equation is eta+t eta^3=X, giving eta=xi. Substitute X-xi=t xi^3 to obtain the same result. In this smooth strictly convex case the formula can also be verified directly, without relying on a general weak-solution theorem.

**Verification.** From X=xi+t xi^3, xi_X=1/(1+3t xi^2) and xi_t=-xi^3/(1+3t xi^2). Hence U_X=(xi^3+3t xi^5)xi_X=xi^3; U_t=xi^6/2+(xi^3+3t xi^5)xi_t=-xi^6/2. The transformed residual is zero and the initial limit is X^4/4.

**Generalized rule.** For U_t+H(U_X)=0, initial f(X), characteristic p=f'(xi), X=xi+tH'(p), U=f(xi)+t[pH'(p)-H(p)]. For convex H use its Legendre transform in Hopf–Lax when applicable. Track J=1+t H''(p)f''(xi); distinguish classical and viscosity solutions after degeneracy.

## P05 — Variable-coefficient heat equation with an exact Gaussian convolution

**Input.** x real, t>=0, bounded solution class.
$$u_t=(1+x^2)u_{xx}+xu_x,\qquad u(x,0)=e^{-\operatorname{arsinh}^2x}.$$

**Answer.**
$$u(x,t)=\frac1{\sqrt{1+4t}}\exp\left[-\frac{\operatorname{arsinh}^2 x}{1+4t}\right].$$

**Derivation.**
1. X=asinh x, q=X'=1/sqrt(1+x^2); u_x=qU_X, u_xx=q^2U_XX+q' U_X, q'=-x/(1+x^2)^{3/2}.
2. The drift terms cancel: (1+x^2)q'+xq=0 and (1+x^2)q^2=1. Thus U_t=U_XX, U(X,0)=e^{-X^2}.
3. Apply the heat kernel for t>0:
$$U(X,t)=\frac1{\sqrt{4\pi t}}\int_{-\infty}^\infty e^{-(X-z)^2/(4t)-z^2}dz.$$
4. Complete the square: (X-z)^2/(4t)+z^2=[(1+4t)/(4t)](z-X/(1+4t))^2+X^2/(1+4t).
5. Use the Gaussian integral integral_R exp(-a(z-b)^2)dz=sqrt(pi/a), obtaining the answer. Restore X.

**Alternative — Fourier transform.** With convention Uhat(k,t)=integral_R e^{-ikX}U(X,t)dX, the heat equation gives dUhat/dt=-k^2Uhat. The initial Gaussian has transform sqrt(pi)e^{-k^2/4} (obtain by differentiating the transform in k and integrating by parts). Therefore Uhat=sqrt(pi)e^{-(t+1/4)k^2}. The inverse Gaussian transform gives the same U.

**Verification.** Write A=1+4t. Then U_t=U(-2/A+4X^2/A^2) and U_XX=U(-2/A+4X^2/A^2). At t=0 U=e^{-X^2}. Boundedness after the global coordinate transform gives the usual uniqueness class for the heat equation.

**Generalized rule.** For u_t=a(x)u_xx+b(x)u_x with a>0, X=integral dx/sqrt(a) yields U_t=U_XX+[(b-a'/2)/sqrt(a)]U_X. If b=a'/2 the drift disappears. Constant drift can be removed by translation; nonconstant drift may require a gauge or another method. Check the transformed domain before choosing the whole-line heat kernel.

## P06 — Wave equation in logarithmic spatial coordinates with an erf forcing profile

**Input.** x>0, t>=0, c>0.
$$u_{tt}=c^2(x^2u_{xx}+xu_x),\quad u(x,0)=\sin(\ln x),\quad u_t(x,0)=e^{-(\ln x)^2}.$$

**Answer.** With X=ln x,
$$u=\sin X\cos(ct)+\frac{\sqrt\pi}{4c}[\operatorname{erf}(X+ct)-\operatorname{erf}(X-ct)].$$

**Derivation.**
1. X=ln x, u_x=U_X/x and u_xx=(U_XX-U_X)/x^2. Thus U_tt=c^2 U_XX on the entire X-line.
2. Introduce characteristic coordinates a=X+ct, b=X-ct. Then U_tt-c^2U_XX=-4c^2 U_ab. Therefore U_ab=0, so U=F(a)+G(b).
3. At t=0, F(X)+G(X)=sin X, and c(F'(X)-G'(X))=e^{-X^2}. Differentiating the first gives F'+G'=cos X.
4. Solve F'=(cos X+e^{-X^2}/c)/2, G'=(cos X-e^{-X^2}/c)/2. Integrate, using the erf primitive and constants with sum zero.
5. Add F(X+ct)+G(X-ct) and apply sin addition identities to obtain the answer.

**Alternative — d'Alembert integral.** For initial profiles f,g, U=[f(X-ct)+f(X+ct)]/2+(1/(2c))integral_{X-ct}^{X+ct}g(s)ds. Substitute f=sin, g=e^{-s^2}; the integral is sqrt(pi)/2 times the erf difference. This is the characteristic formula expressed as a reusable operator.

**Verification.** Each term F(X+ct), G(X-ct) solves the wave operator by the chain rule. At t=0 the erf difference vanishes, giving sin X; its time derivative at t=0 is sqrt(pi)/(4c)*(2c)*(2/sqrt(pi))e^{-X^2}=e^{-X^2}. The sinusoidal term has zero time derivative at zero.

**Generalized rule.** For wave equations with spatial operator a(x)partial_x^2+(a'/2)partial_x, use X=integral dx/sqrt(a), then solve the constant wave equation via characteristics or d'Alembert. On a finite X-domain, specify boundary data if characteristics reach the boundary. Invoke the integrator on the velocity profile g.

## P07 — Laplace equation on an annulus with three independent harmonic modes

**Input.** In polar coordinates 1<r<2, theta periodic with period 2pi:
$$u_{rr}+r^{-1}u_r+r^{-2}u_{\theta\theta}=0,$$
$$u(1,\theta)=\cos2\theta,\qquad u(2,\theta)=1+\sin3\theta.$$

**Answer.**
$$u=\frac{\ln r}{\ln2}+\frac{r^2-16r^{-2}}{-15}\cos2\theta+\frac{r^3-r^{-3}}{8-1/8}\sin3\theta.$$

**Derivation.**
1. Separate u=R(r)T(theta): divide the PDE by RT and multiply by r^2 to obtain [r^2R''+rR']/R=-T''/T=n^2 for nonnegative integer n (periodicity).
2. For n=0, T constant and r^2R''+rR'=0 -> R=A+B ln r. Boundary mean values 0 and 1 give A=0,B=1/ln2.
3. For n>=1, T=cos(n theta) or sin(n theta); R satisfies r^2R''+rR'-n^2R=0. Power trial R=r^lambda gives lambda=+/-n, hence R=A r^n+B r^{-n}.
4. Mode cos2theta: at r=1 its amplitude is 1, at r=2 it is 0. Solve A+B=1,4A+B/4=0 -> A=-1/15,B=16/15.
5. Mode sin3theta: amplitude zero at r=1 and one at r=2. A+B=0,8A+B/8=1 -> A=1/(8-1/8),B=-A.
6. Superpose the three independent modes. No other modes are required because the boundary data contain no others. Uniqueness follows from the maximum principle for continuous Dirichlet solutions on the closed annulus.

**Alternative — complex harmonic functions.** Let z=r e^{i theta}. Real parts of z^2 and z^{-2} produce r^2 cos2theta and r^{-2} cos2theta; imaginary parts of z^3 and -z^{-3} produce r^3 sin3theta and r^{-3} sin3theta. ln|z| is harmonic off zero, even though a global single-valued complex log need not exist on the annulus. Build a linear combination and solve the same boundary coefficient systems.

**Verification.** The polar Laplacian on r^k cos(n theta) or r^k sin(n theta) gives (k^2-n^2)r^{k-2} times the angular factor, zero for k=+/-n. It also annihilates ln r on r>0. Evaluating the coefficients at 1 and 2 returns the given boundary data.

**Generalized rule.** Annulus Dirichlet problems with Fourier boundary data use the zero mode A+B ln r and nonzero modes A_n r^n+B_n r^{-n}; solve a two-by-two boundary matrix independently for each mode. On disks require regularity at r=0 (discard negative powers and ln r). Keep Fourier series convergence and uniqueness conditions distinct.

## P08 — Poisson equation with interacting exponential and polynomial modes

**Input.** On the unit disk 0<=r<1, require regularity at r=0 and
$$\Delta u=4(1+r^2)e^{r^2}+12r^2\cos2\theta,\qquad u(1,\theta)=\cos3\theta.$$

**Answer.**
$$u=e^{r^2}-e+(r^4-r^2)\cos2\theta+r^3\cos3\theta.$$

**Derivation.**
1. Split into radial and n=2 forcing, plus harmonic correction for boundary data.
2. Radial: d(e^{r^2})/dr=2r e^{r^2}, d^2/dr^2=(2+4r^2)e^{r^2}. Thus (partial_r^2+r^{-1}partial_r)e^{r^2}=4(1+r^2)e^{r^2}. A radial particular solution is e^{r^2}; subtract e to give zero boundary value.
3. Angular: using Delta[r^k cos(n theta)]=(k^2-n^2)r^{k-2}cos(n theta), choose k=4,n=2. Then Delta[r^4 cos2theta]=12r^2 cos2theta. Subtract harmonic r^2 cos2theta to enforce zero boundary.
4. The desired remaining boundary mode cos3theta has harmonic extension r^3 cos3theta. Add it.
5. Every term is smooth at zero: r^2 cos2theta=x^2-y^2, r^4 cos2theta=(x^2+y^2)(x^2-y^2), r^3 cos3theta=x^3-3xy^2. The Dirichlet solution is unique by the maximum principle applied to the difference of two solutions.

**Alternative — Cartesian polynomial and radial integration.** With s=x^2+y^2, Delta F(s)=4(sF''+F'). For radial forcing 4(1+s)e^s, solve (sF')'=(1+s)e^s, hence sF'=s e^s+C. Regularity at s=0 forces C=0, so F=e^s+constant. For the other forcing 12(x^2-y^2), observe Delta(x^4-y^4)=12(x^2-y^2). Add harmonic polynomials -x^2+y^2 and x^3-3xy^2, and subtract e. This yields the same answer without polar separation.

**Verification.** Apply the Laplacian to each component; only e^{r^2} and r^4 cos2theta survive. The other terms cancel the first two boundary traces at r=1 and retain cos3theta.

**Generalized rule.** For a polar forcing r^m cos(n theta), try r^{m+2}cos(n theta)/[(m+2)^2-n^2]. If the denominator vanishes and m+2!=0, a resonant particular solution is r^{m+2}ln r cos(n theta)/[2(m+2)]; handle zero exponent separately and check smoothness. For radial forcing use (rR')'=r f(r). Add harmonic extensions to meet boundary conditions.

## P09 — Helmholtz equation with multiple Bessel angular modes

**Input.** On the unit disk, require smoothness at the origin and
$$\Delta u+u=0,\qquad u(1,\theta)=\cos2\theta+\sin3\theta.$$

**Answer.**
$$u=\frac{J_2(r)}{J_2(1)}\cos2\theta+\frac{J_3(r)}{J_3(1)}\sin3\theta.$$

**Derivation.**
1. Separate u=R(r)T(theta), with T''+n^2 T=0 from periodicity. Radial equation is r^2R''+rR'+(r^2-n^2)R=0.
2. Its solutions are J_n(r), Y_n(r). For integer n>=0, Y_n is singular or logarithmic at zero, while J_n is regular, so discard Y_n.
3. Expand boundary data in its two modes: n=2 cosine and n=3 sine. The boundary amplitude fixes R_n(r)=J_n(r)/J_n(1).
4. The denominators are nonzero: J_n(1)=sum_{k>=0}(-1)^k(1/2)^{2k+n}/[k!(n+k)!]. The absolute successive ratio is 1/[4(k+1)(k+n+1)]<1, so the alternating sum is strictly positive. This also proves J_n(1)>0 for all integer n>=0.
5. Any regular homogeneous-boundary solution has every angular Fourier coefficient proportional to J_n(r) and zero at r=1, forcing every coefficient to vanish. Thus uniqueness holds in the stated smooth class.

**Alternative — radial power series.** For a mode of order n, take R=r^n sum_{k>=0} a_k r^{2k}. Substitution gives 4k(k+n)a_k+a_{k-1}=0, so a_k=(-1)^k a_0/[4^k k!(n+1)_k]. Hence R=a_0 r^n 0F1(;n+1;-r^2/4). Normalize at r=1. This gives an alternative special-function representation independent of a built-in Bessel solver.

**Verification.** For each angular mode, the Laplacian plus identity reduces to R''+R'/r+(1-n^2/r^2)R, zero by the Bessel equation. At r=1 both ratios are 1. The series behavior r^n gives regularity at zero.

**Generalized rule.** On a disk of radius R, Helmholtz Delta u+k^2u=0 separates into J_n(kr) and Y_n(kr). Normalize each regular mode by J_n(kR). If this denominator vanishes, the boundary problem may be incompatible or nonunique; treat resonance rather than dividing by zero. For modified Helmholtz use I_n,K_n instead.

## P10 — Nonlinear viscous Burgers equation linearized by Cole–Hopf

**Input.** x real and 2pi-periodic, t>=0.
$$u_t+uu_x=u_{xx},\qquad u(x,0)=\frac{\sin x}{1+\tfrac12\cos x}.$$

**Answer.**
$$u(x,t)=\frac{e^{-t}\sin x}{1+\tfrac12e^{-t}\cos x}.$$

**Derivation.**
1. Set u=-2 partial_x ln phi, phi>0. Write w=ln phi. Then u=-2w_x, u_t=-2w_xt, u_x=-2w_xx, u_xx=-2w_xxx, uu_x=4w_xw_xx.
2. Therefore u_t+uu_x-u_xx=-2 partial_x(w_t-w_x^2-w_xx)=-2 partial_x[(phi_t-phi_xx)/phi]. Thus any positive solution of phi_t=phi_xx yields a Burgers solution.
3. Recover initial phi from u_0: partial_x ln phi(x,0)=-sin x/[2(1+cos x/2)]=partial_x ln(1+cos x/2). Choose multiplicative constant 1, so phi(x,0)=1+cos x/2>0.
4. Solve the heat equation by Fourier separation. Constant mode stays constant; cos x has eigenvalue -1, hence phi=1+e^{-t}cos x/2. For t>=0, phi>=1/2>0.
5. Substitute u=-2phi_x/phi to obtain the result. This is smooth, periodic, and global in forward time.

**Alternative — potential and gauge reduction.** For this zero-mean periodic initial profile define a periodic potential v with v_x=u. Integrate Burgers in x to get v_t+v_x^2/2=v_xx+C(t). Subtract a time-dependent scalar with derivative C(t), then set phi=e^{-v/2}. Direct differentiation gives phi_t=phi_xx. The same initial phi and Fourier modes yield the exact expression.

**Verification.** Because phi_t=phi_xx and phi never vanishes, the residual identity in step 2 proves the PDE exactly. At t=0 the formula returns the initial rational trigonometric profile. For a direct check, set a=e^{-t}/2 and D=1+a cos x; u=2a sin x/D. Then u_t=-2a sin x/D^2, u_x=2a(cos x+a)/D^2, and u_xx=-2a sin x/D^2+4a^2 sin x(cos x+a)/D^3. Thus u_t+u u_x=u_xx.

**Generalized rule.** For viscosity nu>0, u_t+uu_x=nu u_xx is linearized by u=-2nu partial_x ln phi with phi_t=nu phi_xx. Construct phi_0=exp[-integral u_0/(2nu) dx]. Choose heat kernel/Fourier expansion according to domain and transformed boundary conditions; periodic phi requires zero spatial mean of u_0 or a separate mean-flow/gauge treatment. Keep phi positive or track zeros and singularities.

# Implementation guide

## Canonicalization and transformation engine

1. Parse expression trees, preserving derivatives, integrals, bound variables, initial/boundary conditions, principal branches and exact rational values. Use alpha-renaming for dummy variables; do not replace free parameters.
2. Normalize elementary identities and rational factors (including inverse-function derivatives, exponent-log cancellations with assumptions, and trigonometric/hyperbolic equivalences). Never simplify sqrt(z^2) to z without proof of z>=0 in a real domain.
3. Enumerate candidate subexpressions h(x) and compute h'(x). For a univariate integral, divide by h' on regular intervals and express the quotient in h; confirm the transformed integrand symbolically, not by a few samples alone. For definite integrals also transform endpoints, orientation and singularity splits.
4. Apply kernel recognition: rational/Hermite, beta/gamma, exponential integrals, elliptic integrals, polylog ladders, Bessel products, Gaussian moments, Mellin and Frullani patterns. Add parameter derivatives only if the original convergence and differentiation conditions hold. For products of special functions, derive/recognize Mellin identities and recurrences.
5. For ODEs classify under safe transformations (separable, exact, linear, Bernoulli, Riccati, homogeneous, Euler, linear canonical special functions, invariant coordinates). Record lost branches, singular points and initial data. For second-order equations search gauge transformations and independent-variable changes before concluding the canonical equation is unsupported.
6. For PDEs detect transformations of coordinates, characteristics, separation, Fourier/heat/wave kernels, and nonlinear linearization. Check characteristics for folding; enforce data at all relevant boundaries. Distinguish solution classes and domains.
7. Verify indefinite integrals by differentiation; definite integrals by a valid analytic derivation and independent high-precision quadrature where feasible; ODEs by residual and ICs; PDEs by all residuals and data. Equivalent symbolic outputs are valid even if they differ syntactically. An unverified result is not a solved case.

## Suggested rule record

```json
{
  "id": "integral.mellin.log_moment",
  "match": "integral_0^infinity t^(s-1)*kernel(t)*ln(t)^n dt",
  "requires": ["n is a nonnegative integer", "s in an open convergence strip", "dominated parameter differentiation"],
  "transform": "differentiate(Mellin(kernel,s),s,n)",
  "verify": ["convergence", "canonical Mellin identity", "parameter derivative", "numeric regression"],
  "cases": ["D04", "D06", "D08", "D10"]
}
```

The `match` and `transform` strings above are a proposed internal specification, not executable Desmos/TypeScript syntax. The companion `benchmark_cases.json` contains the case index and original LaTeX blocks for the actual mathematical benchmark. A production implementation should store parsed ASTs and typed assumptions, with a proof trace for every applied rewrite. Prioritize transformations by structural reduction, bound expression growth, cache normalized subtrees, and avoid cycling between inverse rewrites.

## Source references for standard identities

The examples and derivations above are authored for this benchmark. These public NIST DLMF sections document standard underlying functions and identities:

- Gamma and beta: https://dlmf.nist.gov/5.5 ; https://dlmf.nist.gov/5.7 ; https://dlmf.nist.gov/5.9 ; https://dlmf.nist.gov/5.12 ; https://dlmf.nist.gov/5.15
- Polylogarithms and zeta: https://dlmf.nist.gov/25.12 ; https://dlmf.nist.gov/25.11
- Bessel functions and integrals: https://dlmf.nist.gov/10.6 ; https://dlmf.nist.gov/10.22 ; https://dlmf.nist.gov/10.39 ; https://dlmf.nist.gov/10.43
- Hypergeometric and elliptic functions: https://dlmf.nist.gov/15.4 ; https://dlmf.nist.gov/19.2
- Airy equation: https://dlmf.nist.gov/9.2
- Integral transforms: https://dlmf.nist.gov/1.14
- Error/Fresnel functions: https://dlmf.nist.gov/7.2 ; https://dlmf.nist.gov/7.7

These are reference links, not assertions that the exact disguised benchmark examples appear there.

## Executed numerical verification

All 40 primary cases passed 155 numerical checks at 50 decimal digits of working precision, with a scaled-error threshold of 10^-35. The maximum observed scaled error was approximately 5.89e-49. These are numerical regression results, not proof of identities at all arguments; the analytical derivations provide the justification. Definite quadrature was performed on the reduced kernels (including a one-dimensional reduction of D09); original substitutions were established analytically. Alternative representations and generalized families were derived but not exhaustively tested. The script and per-case report are included.
