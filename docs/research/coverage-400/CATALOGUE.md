# 400 generalized coverage targets

Baseline: `aabbdfc1c0bc681070b6f649ed1b2fd20f7dcf5e`. Exactly 50 entries per category.

These are parameterized problem specifications, not 400 solved examples or 400 reproduced bugs. An entry is missing when its full acceptance contract is unavailable, even if a simpler instance works. Source inspection and interface tests are distinguished below. Read AUDIT.md before treating any target as a confirmed engine failure.

## Integrals

### INT-01 — Appell two-factor integral

**Problem family:** ∫₀¹ t^(a−1)(1−t)^(c−a−1)(1−xt)^(−b)(1−yt)^(−d) dt

**Assumptions/data:** Re c>Re a>0; start with real x,y<1

**Acceptance oracle:** Return beta times Appell F₁ with branch and boundary conditions

**Expansion route:** Euler representation plus analytic continuation

**Evidence status:** source_scoped_generalization_target; see `src/calculus/integrate.ts`, `src/calculus/feynman.ts`, `src/calculus/definite.ts`, `src/calculus/specialIntegrals.ts`, `src/calculus/transforms/fourier.ts`.

### INT-02 — Multidimensional Mellin-Barnes contour integral

**Problem family:** ∫*{c₁−i∞}^{c₁+i∞}∫*{c₂−i∞}^{c₂+i∞} Γ(a+s)Γ(b+t)Γ(c−s−t)x^(−s)y^(−t) dsdt

**Assumptions/data:** Contours separate pole families; positive x,y initially

**Acceptance oracle:** Find admissible contour chamber and continue across pole pinches

**Expansion route:** Multivariate residue/contour analysis

**Evidence status:** source_scoped_generalization_target; see `src/calculus/integrate.ts`, `src/calculus/feynman.ts`, `src/calculus/definite.ts`, `src/calculus/specialIntegrals.ts`, `src/calculus/transforms/fourier.ts`.

### INT-03 — Meijer-G Mellin convolution

**Problem family:** ∫₀∞ x^(s−1)G(ax)G(bx) dx

**Assumptions/data:** Positive scales; Mellin strips overlap

**Acceptance oracle:** Produce parameter arrays and the common convergence strip

**Expansion route:** Mellin-transform convolution

**Evidence status:** source_scoped_generalization_target; see `src/calculus/integrate.ts`, `src/calculus/feynman.ts`, `src/calculus/definite.ts`, `src/calculus/specialIntegrals.ts`, `src/calculus/transforms/fourier.ts`.

### INT-04 — Fox-H fractional-scale integral

**Problem family:** ∫₀∞ x^(s−1)exp(−a x^p−b x^(−q)) dx

**Assumptions/data:** a,b,p,q>0

**Acceptance oracle:** Handle irrational p/q without calling an elementary result

**Expansion route:** Fox-H or certified Mellin-Barnes representation

**Evidence status:** source_scoped_generalization_target; see `src/calculus/integrate.ts`, `src/calculus/feynman.ts`, `src/calculus/definite.ts`, `src/calculus/specialIntegrals.ts`, `src/calculus/transforms/fourier.ts`.

### INT-05 — Genus-two hyperelliptic primitive

**Problem family:** ∫ R(x)/sqrt(P₅(x)) dx

**Assumptions/data:** Square-free quintic; specified real interval or complex sheet

**Acceptance oracle:** Differentiate the Abelian-integral answer on the selected sheet

**Expansion route:** Algebraic-curve differential reduction

**Evidence status:** source_scoped_generalization_target; see `src/calculus/integrate.ts`, `src/calculus/feynman.ts`, `src/calculus/definite.ts`, `src/calculus/specialIntegrals.ts`, `src/calculus/transforms/fourier.ts`.

### INT-06 — Higher-genus superelliptic primitive

**Problem family:** ∫ R(x)/P(x)^(1/m) dx

**Assumptions/data:** m≥3; specify zeros and sheet

**Acceptance oracle:** Separate exact differentials from independent Abelian integrals

**Expansion route:** Superelliptic Hermite reduction

**Evidence status:** source_scoped_generalization_target; see `src/calculus/integrate.ts`, `src/calculus/feynman.ts`, `src/calculus/definite.ts`, `src/calculus/specialIntegrals.ts`, `src/calculus/transforms/fourier.ts`.

### INT-07 — Elliptic third-kind pole handling

**Problem family:** ∫ dx/((x−c)sqrt(P₄(x)))

**Assumptions/data:** Square-free quartic; pole location specified

**Acceptance oracle:** Return branch-aware third-kind form and endpoint exclusions

**Expansion route:** Carlson symmetric forms plus pole classification

**Evidence status:** source_scoped_generalization_target; see `src/calculus/integrate.ts`, `src/calculus/feynman.ts`, `src/calculus/definite.ts`, `src/calculus/specialIntegrals.ts`, `src/calculus/transforms/fourier.ts`.

### INT-08 — Multiple polylogarithm primitive

**Problem family:** ∫ log(1−ax)log(1−bx)/x dx

**Assumptions/data:** a≠b; interval avoiding cuts

**Acceptance oracle:** Return iterated-integral basis with basepoint and derivative proof

**Expansion route:** Hyperlogarithm shuffle algebra

**Evidence status:** source_scoped_generalization_target; see `src/calculus/integrate.ts`, `src/calculus/feynman.ts`, `src/calculus/definite.ts`, `src/calculus/specialIntegrals.ts`, `src/calculus/transforms/fourier.ts`.

### INT-09 — Polylogarithm weight growth

**Problem family:** ∫ Li_m(ax)Li_n(bx)/x dx

**Assumptions/data:** m,n positive integers; regular basepoint

**Acceptance oracle:** Track weight and distinguish classical from multiple polylogs

**Expansion route:** Iterated-integral reduction

**Evidence status:** source_scoped_generalization_target; see `src/calculus/integrate.ts`, `src/calculus/feynman.ts`, `src/calculus/definite.ts`, `src/calculus/specialIntegrals.ts`, `src/calculus/transforms/fourier.ts`.

### INT-10 — Elliptic-polylogarithm integral

**Problem family:** ∫ log(1−cx)/sqrt(P₄(x)) dx

**Assumptions/data:** Nonsingular quartic; path specified

**Acceptance oracle:** Recognize when ordinary elliptic functions are insufficient

**Expansion route:** Elliptic iterated integrals

**Evidence status:** source_scoped_generalization_target; see `src/calculus/integrate.ts`, `src/calculus/feynman.ts`, `src/calculus/definite.ts`, `src/calculus/specialIntegrals.ts`, `src/calculus/transforms/fourier.ts`.

### INT-11 — Holonomic definite integration

**Problem family:** I(t)=∫₀¹ exp(−t x²)/(1+x⁴) dx

**Assumptions/data:** Real t on compact parameter intervals

**Acceptance oracle:** Return annihilating ODE plus initial data and certified evaluation

**Expansion route:** Creative telescoping

**Evidence status:** source_scoped_generalization_target; see `src/calculus/integrate.ts`, `src/calculus/feynman.ts`, `src/calculus/definite.ts`, `src/calculus/specialIntegrals.ts`, `src/calculus/transforms/fourier.ts`.

### INT-12 — Moving-boundary singular integral

**Problem family:** ∫₀ᵃ x^(α−1)(a−x)^(β−1)f(x,a) dx

**Assumptions/data:** a>0; α,β>0

**Acceptance oracle:** Preserve endpoint dependence and uniform parameter validity

**Expansion route:** Scaled beta-weight quadrature and symbolic moments

**Evidence status:** source_scoped_generalization_target; see `src/calculus/integrate.ts`, `src/calculus/feynman.ts`, `src/calculus/definite.ts`, `src/calculus/specialIntegrals.ts`, `src/calculus/transforms/fourier.ts`.

### INT-13 — Hadamard finite-part integral

**Problem family:** Fp∫₀¹ f(x)/x^m dx

**Assumptions/data:** Integer m≥2; sufficiently smooth f

**Acceptance oracle:** Explicitly label regularization and subtraction convention

**Expansion route:** Taylor subtraction with analytic counterterms

**Evidence status:** source_scoped_generalization_target; see `src/calculus/integrate.ts`, `src/calculus/feynman.ts`, `src/calculus/definite.ts`, `src/calculus/specialIntegrals.ts`, `src/calculus/transforms/fourier.ts`.

### INT-14 — Interior Cauchy principal value

**Problem family:** PV∫ₐᵇ f(x)/(x−c) dx

**Assumptions/data:** a<c<b; smooth f

**Acceptance oracle:** Separate principal value from ordinary divergent integral

**Expansion route:** Singularity subtraction plus exact log term

**Evidence status:** source_scoped_generalization_target; see `src/calculus/integrate.ts`, `src/calculus/feynman.ts`, `src/calculus/definite.ts`, `src/calculus/specialIntegrals.ts`, `src/calculus/transforms/fourier.ts`.

### INT-15 — Hypersingular boundary kernel

**Problem family:** Fp∫ₐᵇ f(x)/(x−c)² dx

**Assumptions/data:** c interior; twice differentiable f

**Acceptance oracle:** Return finite part and verify derivative relation to PV kernel

**Expansion route:** Distributional differentiation of PV

**Evidence status:** source_scoped_generalization_target; see `src/calculus/integrate.ts`, `src/calculus/feynman.ts`, `src/calculus/definite.ts`, `src/calculus/specialIntegrals.ts`, `src/calculus/transforms/fourier.ts`.

### INT-16 — Contour pole counting

**Problem family:** ∮γ R(z) dz

**Assumptions/data:** Closed oriented contour avoiding poles

**Acceptance oracle:** Count enclosed poles and multiplicities; certify winding numbers

**Expansion route:** Residues plus root isolation

**Evidence status:** source_scoped_generalization_target; see `src/calculus/integrate.ts`, `src/calculus/feynman.ts`, `src/calculus/definite.ts`, `src/calculus/specialIntegrals.ts`, `src/calculus/transforms/fourier.ts`.

### INT-17 — Branch-cut keyhole contour

**Problem family:** ∮γ z^(a−1)/(1+z^m) dz

**Assumptions/data:** Chosen logarithm branch; contour and exponent domain supplied

**Acceptance oracle:** State both cut contributions and arc estimates

**Expansion route:** Monodromy-aware contour deformation

**Evidence status:** source_scoped_generalization_target; see `src/calculus/integrate.ts`, `src/calculus/feynman.ts`, `src/calculus/definite.ts`, `src/calculus/specialIntegrals.ts`, `src/calculus/transforms/fourier.ts`.

### INT-18 — Real integral by residues with parameters

**Problem family:** ∫₋∞∞ cos(kx)/P(x) dx

**Assumptions/data:** Real polynomial with no real roots; k real

**Acceptance oracle:** Partition result by sign k and pole collisions

**Expansion route:** Upper/lower half-plane residue selection

**Evidence status:** source_scoped_generalization_target; see `src/calculus/integrate.ts`, `src/calculus/feynman.ts`, `src/calculus/definite.ts`, `src/calculus/specialIntegrals.ts`, `src/calculus/transforms/fourier.ts`.

### INT-19 — Steepest-descent saddle coalescence

**Problem family:** ∫γ exp(−λφ(z,μ))a(z) dz

**Assumptions/data:** Large positive λ; μ passes saddle merger

**Acceptance oracle:** Uniform error-controlled approximation across merger

**Expansion route:** Airy uniformization

**Evidence status:** source_scoped_generalization_target; see `src/calculus/integrate.ts`, `src/calculus/feynman.ts`, `src/calculus/definite.ts`, `src/calculus/specialIntegrals.ts`, `src/calculus/transforms/fourier.ts`.

### INT-20 — Highly oscillatory stationary phase

**Problem family:** ∫ₐᵇ f(x)exp(iωg(x)) dx

**Assumptions/data:** Real smooth phase; stationary points supplied or isolated

**Acceptance oracle:** Error bound uniform for large ω and classified stationary orders

**Expansion route:** Filon/Levin plus stationary-phase patches

**Evidence status:** source_scoped_generalization_target; see `src/calculus/integrate.ts`, `src/calculus/feynman.ts`, `src/calculus/definite.ts`, `src/calculus/specialIntegrals.ts`, `src/calculus/transforms/fourier.ts`.

### INT-21 — Oscillatory infinite tail

**Problem family:** ∫ₐ∞ f(x)sin(ωx^p) dx

**Assumptions/data:** Decay assumptions stated; p>0

**Acceptance oracle:** Separate ordinary convergence from Abel-regularized value

**Expansion route:** Oscillatory tail bounds and asymptotic subtraction

**Evidence status:** source_scoped_generalization_target; see `src/calculus/integrate.ts`, `src/calculus/feynman.ts`, `src/calculus/definite.ts`, `src/calculus/specialIntegrals.ts`, `src/calculus/transforms/fourier.ts`.

### INT-22 — Endpoint logarithmic quadrature

**Problem family:** ∫₀¹ x^α(1−x)^β log^m(x)log^n(1−x)f(x) dx

**Assumptions/data:** α,β>−1; m,n nonnegative integers

**Acceptance oracle:** Certified error under endpoint singularities

**Expansion route:** Gauss-Jacobi logarithmic moments

**Evidence status:** source_scoped_generalization_target; see `src/calculus/integrate.ts`, `src/calculus/feynman.ts`, `src/calculus/definite.ts`, `src/calculus/specialIntegrals.ts`, `src/calculus/transforms/fourier.ts`.

### INT-23 — Multidimensional simplex moment

**Problem family:** ∫\_{xⱼ≥0,Σxⱼ≤1}∏xⱼ^(αⱼ−1)(1−Σxⱼ)^(β−1) dx

**Assumptions/data:** Arbitrary dimension; all exponents positive

**Acceptance oracle:** Return gamma-product identity and convergence conditions

**Expansion route:** Dirichlet integral reduction

**Evidence status:** source_scoped_generalization_target; see `src/calculus/integrate.ts`, `src/calculus/feynman.ts`, `src/calculus/definite.ts`, `src/calculus/specialIntegrals.ts`, `src/calculus/transforms/fourier.ts`.

### INT-24 — Correlated Gaussian orthant

**Problem family:** ∫\_{xⱼ≥aⱼ} exp(−xᵀQx/2) dx

**Assumptions/data:** Q symmetric positive definite; dimension≥3

**Acceptance oracle:** Certified probability bounds rather than false elementary answer

**Expansion route:** Conditional integration with randomized-QMC error protocol

**Evidence status:** source_scoped_generalization_target; see `src/calculus/integrate.ts`, `src/calculus/feynman.ts`, `src/calculus/definite.ts`, `src/calculus/specialIntegrals.ts`, `src/calculus/transforms/fourier.ts`.

### INT-25 — Polynomial integral over polytope

**Problem family:** ∫_P p(x₁,…,x_d) dx

**Assumptions/data:** Bounded rational polytope; rational polynomial

**Acceptance oracle:** Exact rational result invariant under triangulation

**Expansion route:** Simplex decomposition and exact moments

**Evidence status:** source_scoped_generalization_target; see `src/calculus/integrate.ts`, `src/calculus/feynman.ts`, `src/calculus/definite.ts`, `src/calculus/specialIntegrals.ts`, `src/calculus/transforms/fourier.ts`.

### INT-26 — Implicit-domain integral

**Problem family:** ∫\_{g(x,y)≤0} f(x,y) dxdy

**Assumptions/data:** Compact regular level-set boundary

**Acceptance oracle:** Boundary topology and adaptive error verified

**Expansion route:** Certified cell subdivision and interval geometry

**Evidence status:** source_scoped_generalization_target; see `src/calculus/integrate.ts`, `src/calculus/feynman.ts`, `src/calculus/definite.ts`, `src/calculus/specialIntegrals.ts`, `src/calculus/transforms/fourier.ts`.

### INT-27 — Surface-area algebraic integral

**Problem family:** ∫∫_D sqrt(1+f_x²+f_y²) dxdy

**Assumptions/data:** D compact with specified boundary

**Acceptance oracle:** Area with certified geometric and quadrature error

**Expansion route:** Adaptive patches plus interval derivatives

**Evidence status:** source_scoped_generalization_target; see `src/calculus/integrate.ts`, `src/calculus/feynman.ts`, `src/calculus/definite.ts`, `src/calculus/specialIntegrals.ts`, `src/calculus/transforms/fourier.ts`.

### INT-28 — Coarea level-set density

**Problem family:** J(s)=∫\_{g=s} f/∥∇g∥ dS

**Assumptions/data:** s regular value; compact level set

**Acceptance oracle:** Verify ∫J(s)ds equals corresponding volume integral

**Expansion route:** Coarea reduction and critical-value splitting

**Evidence status:** source_scoped_generalization_target; see `src/calculus/integrate.ts`, `src/calculus/feynman.ts`, `src/calculus/definite.ts`, `src/calculus/specialIntegrals.ts`, `src/calculus/transforms/fourier.ts`.

### INT-29 — Singular radial volume kernel

**Problem family:** ∫_Ω f(x)/∥x−a∥^p dx

**Assumptions/data:** a inside domain; p relative to dimension supplied

**Acceptance oracle:** Classify integrability and avoid sampling singular center

**Expansion route:** Duffy transform and analytic radial subtraction

**Evidence status:** source_scoped_generalization_target; see `src/calculus/integrate.ts`, `src/calculus/feynman.ts`, `src/calculus/definite.ts`, `src/calculus/specialIntegrals.ts`, `src/calculus/transforms/fourier.ts`.

### INT-30 — Mellin logarithmic moments

**Problem family:** ∫₀∞ x^(s−1)log^m(x)f(x) dx

**Assumptions/data:** Mellin strip supplied; arbitrary m

**Acceptance oracle:** Derive parameter derivatives and their strip of validity

**Expansion route:** Symbolic Mellin differentiation

**Evidence status:** source_scoped_generalization_target; see `src/calculus/integrate.ts`, `src/calculus/feynman.ts`, `src/calculus/definite.ts`, `src/calculus/specialIntegrals.ts`, `src/calculus/transforms/fourier.ts`.

### INT-31 — Bessel-product integral

**Problem family:** ∫₀∞ x^(−λ)J*μ(ax)J*ν(bx) dx

**Assumptions/data:** a,b>0; convergence restrictions explicit

**Acceptance oracle:** Piecewise hypergeometric form including a=b transition

**Expansion route:** Weber-Schafheitlin reduction

**Evidence status:** source_scoped_generalization_target; see `src/calculus/integrate.ts`, `src/calculus/feynman.ts`, `src/calculus/definite.ts`, `src/calculus/specialIntegrals.ts`, `src/calculus/transforms/fourier.ts`.

### INT-32 — Triple-Bessel support transition

**Problem family:** ∫₀∞ x J₀(ax)J₀(bx)J₀(cx) dx

**Assumptions/data:** a,b,c>0; ordinary or regularized meaning explicit

**Acceptance oracle:** Distinguish triangle-inequality support and boundary divergence

**Expansion route:** Hankel convolution and triangle geometry

**Evidence status:** source_scoped_generalization_target; see `src/calculus/integrate.ts`, `src/calculus/feynman.ts`, `src/calculus/definite.ts`, `src/calculus/specialIntegrals.ts`, `src/calculus/transforms/fourier.ts`.

### INT-33 — Airy-product transform

**Problem family:** ∫₋∞∞ Ai(x+a)Ai(x+b)exp(tx) dx

**Assumptions/data:** t>0; a,b real

**Acceptance oracle:** Exact transform with convergence proof

**Expansion route:** Airy differential identities

**Evidence status:** source_scoped_generalization_target; see `src/calculus/integrate.ts`, `src/calculus/feynman.ts`, `src/calculus/definite.ts`, `src/calculus/specialIntegrals.ts`, `src/calculus/transforms/fourier.ts`.

### INT-34 — Orthogonal-polynomial weighted integral

**Problem family:** ∫ w(x)P_m(x)P_n(x)q(x) dx

**Assumptions/data:** Family and weight specified; m,n arbitrary

**Acceptance oracle:** Use recurrence sparsity and exact normalization

**Expansion route:** Orthogonal-basis multiplication

**Evidence status:** source_scoped_generalization_target; see `src/calculus/integrate.ts`, `src/calculus/feynman.ts`, `src/calculus/definite.ts`, `src/calculus/specialIntegrals.ts`, `src/calculus/transforms/fourier.ts`.

### INT-35 — Noncentral chi-square tail

**Problem family:** ∫ₐ∞ x^ν exp(−(x²+b²)/2)I\_{ν−1}(bx) dx

**Assumptions/data:** a,b>0; admissible ν

**Acceptance oracle:** Stable Marcum-Q representation across small b

**Expansion route:** Scaled Bessel series with bounded tails

**Evidence status:** source_scoped_generalization_target; see `src/calculus/integrate.ts`, `src/calculus/feynman.ts`, `src/calculus/definite.ts`, `src/calculus/specialIntegrals.ts`, `src/calculus/transforms/fourier.ts`.

### INT-36 — Incomplete multivariate beta

**Problem family:** ∫\_{simplex∩box}∏xⱼ^(αⱼ−1) dx

**Assumptions/data:** Positive α; clipping bounds consistent

**Acceptance oracle:** Certified probability and exact special symmetric cases

**Expansion route:** Recursive conditional beta integrals

**Evidence status:** source_scoped_generalization_target; see `src/calculus/integrate.ts`, `src/calculus/feynman.ts`, `src/calculus/definite.ts`, `src/calculus/specialIntegrals.ts`, `src/calculus/transforms/fourier.ts`.

### INT-37 — Feynman parameter integral

**Problem family:** ∫\_{simplex} U(x)^a/F(x)^b dx

**Assumptions/data:** Positive denominator in starting region; branch continuation separate

**Acceptance oracle:** Return sector conditions and singular parameter surfaces

**Expansion route:** Sector decomposition

**Evidence status:** source_scoped_generalization_target; see `src/calculus/integrate.ts`, `src/calculus/feynman.ts`, `src/calculus/definite.ts`, `src/calculus/specialIntegrals.ts`, `src/calculus/transforms/fourier.ts`.

### INT-38 — Fresnel aperture with coupling

**Problem family:** ∫∫_D exp(i(ax²+2bxy+cy²+dx+ey)) dxdy

**Assumptions/data:** Bounded aperture D; real coefficients

**Acceptance oracle:** Treat nearly singular quadratic phase without instability

**Expansion route:** Quadratic-phase diagonalization and contour quadrature

**Evidence status:** source_scoped_generalization_target; see `src/calculus/integrate.ts`, `src/calculus/feynman.ts`, `src/calculus/definite.ts`, `src/calculus/specialIntegrals.ts`, `src/calculus/transforms/fourier.ts`.

### INT-39 — Complex probability primitive

**Problem family:** ∫ exp(−t²)/(z−t) dt over real line

**Assumptions/data:** Im z≠0; specify full line or finite endpoints

**Acceptance oracle:** Correct upper/lower-half-plane jump and Faddeeva form

**Expansion route:** Plasma-dispersion/Faddeeva representation

**Evidence status:** source_scoped_generalization_target; see `src/calculus/integrate.ts`, `src/calculus/feynman.ts`, `src/calculus/definite.ts`, `src/calculus/specialIntegrals.ts`, `src/calculus/transforms/fourier.ts`.

### INT-40 — Log-determinant random-matrix integral

**Problem family:** ∫\_{SPD_d} exp(−tr(SX))det(X)^a log det X dX

**Assumptions/data:** S positive definite; a in convergence domain

**Acceptance oracle:** Matrix-gamma derivative including dimension constants

**Expansion route:** Multivariate gamma differentiation

**Evidence status:** source_scoped_generalization_target; see `src/calculus/integrate.ts`, `src/calculus/feynman.ts`, `src/calculus/definite.ts`, `src/calculus/specialIntegrals.ts`, `src/calculus/transforms/fourier.ts`.

### INT-41 — Matrix exponential integral

**Problem family:** ∫₀ᵀ exp(A t)B exp(C t) dt

**Assumptions/data:** Finite matrices; no assumption of commutation

**Acceptance oracle:** Handle singular Kronecker sum without inverse formula failure

**Expansion route:** Block exponential or Sylvester integral

**Evidence status:** source_scoped_generalization_target; see `src/calculus/integrate.ts`, `src/calculus/feynman.ts`, `src/calculus/definite.ts`, `src/calculus/specialIntegrals.ts`, `src/calculus/transforms/fourier.ts`.

### INT-42 — Noncommuting ordered integral

**Problem family:** ∫\_{0<t₂<t₁<T} A(t₁)A(t₂) dt₂dt₁

**Assumptions/data:** Continuous finite matrix-valued A

**Acceptance oracle:** Preserve factor order and exact commuting reduction

**Expansion route:** Dyson iterated integration

**Evidence status:** source_scoped_generalization_target; see `src/calculus/integrate.ts`, `src/calculus/feynman.ts`, `src/calculus/definite.ts`, `src/calculus/specialIntegrals.ts`, `src/calculus/transforms/fourier.ts`.

### INT-43 — Distribution against test function

**Problem family:** ∫ δ^(m)(g(x))φ(x) dx

**Assumptions/data:** Simple roots of g; smooth compactly supported φ

**Acceptance oracle:** Correct Jacobian and differentiated distribution signs

**Expansion route:** Pullback distribution calculus

**Evidence status:** source_scoped_generalization_target; see `src/calculus/integrate.ts`, `src/calculus/feynman.ts`, `src/calculus/definite.ts`, `src/calculus/specialIntegrals.ts`, `src/calculus/transforms/fourier.ts`.

### INT-44 — Riemann-Stieltjes integration

**Problem family:** ∫ₐᵇ f dg with g having jumps

**Assumptions/data:** Bounded variation g; convention at jumps specified

**Acceptance oracle:** Separate continuous measure and atomic contributions

**Expansion route:** Measure decomposition

**Evidence status:** source_scoped_generalization_target; see `src/calculus/integrate.ts`, `src/calculus/feynman.ts`, `src/calculus/definite.ts`, `src/calculus/specialIntegrals.ts`, `src/calculus/transforms/fourier.ts`.

### INT-45 — Itô stochastic integral

**Problem family:** ∫₀ᵀ H_t dW_t

**Assumptions/data:** Adapted square-integrable H

**Acceptance oracle:** Return random-variable law/moments or sample with strong-error label

**Expansion route:** Itô isometry and stochastic quadrature

**Evidence status:** source_scoped_generalization_target; see `src/calculus/integrate.ts`, `src/calculus/feynman.ts`, `src/calculus/definite.ts`, `src/calculus/specialIntegrals.ts`, `src/calculus/transforms/fourier.ts`.

### INT-46 — Stratonovich stochastic integral

**Problem family:** ∫₀ᵀ H_t∘dW_t

**Assumptions/data:** Semimartingale H; same path convention

**Acceptance oracle:** Include quadratic-covariation correction

**Expansion route:** Itô-Stratonovich conversion

**Evidence status:** source_scoped_generalization_target; see `src/calculus/integrate.ts`, `src/calculus/feynman.ts`, `src/calculus/definite.ts`, `src/calculus/specialIntegrals.ts`, `src/calculus/transforms/fourier.ts`.

### INT-47 — Young path integral

**Problem family:** ∫ f dg for Hölder paths

**Assumptions/data:** Regularities α+β>1

**Acceptance oracle:** Specify pathwise existence and controlled quadrature error

**Expansion route:** Young-Loeve estimates

**Evidence status:** source_scoped_generalization_target; see `src/calculus/integrate.ts`, `src/calculus/feynman.ts`, `src/calculus/definite.ts`, `src/calculus/specialIntegrals.ts`, `src/calculus/transforms/fourier.ts`.

### INT-48 — Fractional Brownian integral

**Problem family:** ∫ f(t)dB_H(t)

**Assumptions/data:** H and integral definition supplied

**Acceptance oracle:** Distinguish pathwise, divergence and rough definitions

**Expansion route:** Definition-aware covariance/rough integration

**Evidence status:** source_scoped_generalization_target; see `src/calculus/integrate.ts`, `src/calculus/feynman.ts`, `src/calculus/definite.ts`, `src/calculus/specialIntegrals.ts`, `src/calculus/transforms/fourier.ts`.

### INT-49 — Berezin Grassmann integral

**Problem family:** ∫dθ_n…dθ₁ exp(θᵀAθ/2)

**Assumptions/data:** Even n; antisymmetric A; order convention

**Acceptance oracle:** Pfaffian with sign fixed by measure order

**Expansion route:** Exterior-algebra coefficient extraction

**Evidence status:** source_scoped_generalization_target; see `src/calculus/integrate.ts`, `src/calculus/feynman.ts`, `src/calculus/definite.ts`, `src/calculus/specialIntegrals.ts`, `src/calculus/transforms/fourier.ts`.

### INT-50 — Periodic complex primitive obstruction

**Problem family:** Find global F with F′=1/z on punctured domain

**Assumptions/data:** Domain loops specified

**Acceptance oracle:** Refuse global single-valued primitive when period is nonzero

**Expansion route:** Homology periods and branch-aware local primitives

**Evidence status:** source_scoped_generalization_target; see `src/calculus/integrate.ts`, `src/calculus/feynman.ts`, `src/calculus/definite.ts`, `src/calculus/specialIntegrals.ts`, `src/calculus/transforms/fourier.ts`.

## Derivatives

### DER-01 — Weak derivative across a jump

**Problem family:** D f for piecewise C¹ f with finite jumps

**Assumptions/data:** Distributional derivative requested

**Acceptance oracle:** Include jump-weighted Dirac masses

**Expansion route:** Distributional integration by parts

**Evidence status:** source_scoped_generalization_target; see `src/symbolic/differentiate.ts`, `src/calculus/differentiate.ts`, `src/calculus/fractional.ts`.

### DER-02 — Noncanonical distribution product

**Problem family:** Differentiate H(x)δ(x) under a proposed smoothing rule

**Assumptions/data:** Regularization family supplied or answer explicitly undefined

**Acceptance oracle:** Refuse canonical product unless definition supplies one; track regularization dependence

**Expansion route:** Distribution multiplication admissibility

**Evidence status:** source_scoped_generalization_target; see `src/symbolic/differentiate.ts`, `src/calculus/differentiate.ts`, `src/calculus/fractional.ts`.

### DER-03 — Singular continuous derivative

**Problem family:** Derivative of the Cantor distribution function

**Assumptions/data:** Classical a.e. and measure meanings requested

**Acceptance oracle:** Zero a.e. yet nonzero singular measure

**Expansion route:** Lebesgue decomposition

**Evidence status:** source_scoped_generalization_target; see `src/symbolic/differentiate.ts`, `src/calculus/differentiate.ts`, `src/calculus/fractional.ts`.

### DER-04 — Clarke generalized gradient

**Problem family:** ∂_C max_j f_j(x)

**Assumptions/data:** Locally Lipschitz smooth branches

**Acceptance oracle:** Convex hull of active gradients

**Expansion route:** Nonsmooth active-set calculus

**Evidence status:** source_scoped_generalization_target; see `src/symbolic/differentiate.ts`, `src/calculus/differentiate.ts`, `src/calculus/fractional.ts`.

### DER-05 — Convex subdifferential

**Problem family:** ∂∥x∥₁ at zero and mixed supports

**Assumptions/data:** Real finite vectors

**Acceptance oracle:** Set-valued answer with interval components

**Expansion route:** Convex analysis

**Evidence status:** source_scoped_generalization_target; see `src/symbolic/differentiate.ts`, `src/calculus/differentiate.ts`, `src/calculus/fractional.ts`.

### DER-06 — Proximal derivative

**Problem family:** Jacobian of prox\_{λ∥·∥₁}(x)

**Assumptions/data:** λ>0; threshold points included

**Acceptance oracle:** State piecewise derivative and generalized Jacobian at thresholds

**Expansion route:** Semismooth calculus

**Evidence status:** source_scoped_generalization_target; see `src/symbolic/differentiate.ts`, `src/calculus/differentiate.ts`, `src/calculus/fractional.ts`.

### DER-07 — Wirtinger derivative

**Problem family:** ∂f/∂z and ∂f/∂z̄ for f(z,z̄)

**Assumptions/data:** Nonholomorphic complex expressions allowed

**Acceptance oracle:** Handle ∥z∥² and test Cauchy-Riemann conditions

**Expansion route:** Treat z and z̄ as independent

**Evidence status:** source_scoped_generalization_target; see `src/symbolic/differentiate.ts`, `src/calculus/differentiate.ts`, `src/calculus/fractional.ts`.

### DER-08 — Holomorphic derivative branch cut

**Problem family:** D_z log(z^α) on chosen branch

**Assumptions/data:** Domain and branch supplied

**Acceptance oracle:** No illegal logarithm identity across cut

**Expansion route:** Complex domain tracking

**Evidence status:** source_scoped_generalization_target; see `src/symbolic/differentiate.ts`, `src/calculus/differentiate.ts`, `src/calculus/fractional.ts`.

### DER-09 — Parameter derivative of Bessel order

**Problem family:** ∂*ν J*ν(z)

**Assumptions/data:** Order varies, not argument; z avoids cut

**Acceptance oracle:** Return order derivative with integer-order limits

**Expansion route:** Parameter-differentiated series

**Evidence status:** source_scoped_generalization_target; see `src/symbolic/differentiate.ts`, `src/calculus/differentiate.ts`, `src/calculus/fractional.ts`.

### DER-10 — Parameter derivative of hypergeometric function

**Problem family:** ∂\_{a_j} pFq(a;b;z)

**Assumptions/data:** Denominator parameters avoid poles

**Acceptance oracle:** Track digamma coefficients and continuation domain

**Expansion route:** Pochhammer differentiation

**Evidence status:** source_scoped_generalization_target; see `src/symbolic/differentiate.ts`, `src/calculus/differentiate.ts`, `src/calculus/fractional.ts`.

### DER-11 — Parameter derivative of elliptic characteristic

**Problem family:** ∂_n Π(n,m)

**Assumptions/data:** n,m off singular set

**Acceptance oracle:** Correct coupled elliptic identities and boundary limits

**Expansion route:** Differential identities for complete elliptic integrals

**Evidence status:** source_scoped_generalization_target; see `src/symbolic/differentiate.ts`, `src/calculus/differentiate.ts`, `src/calculus/fractional.ts`.

### DER-12 — Implicit multivariate derivative

**Problem family:** F(x,y(x))=0 with vector y

**Assumptions/data:** Jacobian F_y invertible

**Acceptance oracle:** Dy=−F_y⁻¹F_x with dimensions and domain

**Expansion route:** Implicit function theorem

**Evidence status:** source_scoped_generalization_target; see `src/symbolic/differentiate.ts`, `src/calculus/differentiate.ts`, `src/calculus/fractional.ts`.

### DER-13 — Implicit derivative at rank loss

**Problem family:** F(x,y)=0 where F_y singular

**Assumptions/data:** Local algebraic branches specified

**Acceptance oracle:** Identify branch-dependent slopes or no derivative

**Expansion route:** Puiseux branches and tangent cone

**Evidence status:** source_scoped_generalization_target; see `src/symbolic/differentiate.ts`, `src/calculus/differentiate.ts`, `src/calculus/fractional.ts`.

### DER-14 — Inverse-function higher jet

**Problem family:** D^k f⁻¹ at y₀

**Assumptions/data:** f′(x₀)≠0; arbitrary k

**Acceptance oracle:** Exact coefficients with inverse-composition check

**Expansion route:** Lagrange inversion jets

**Evidence status:** source_scoped_generalization_target; see `src/symbolic/differentiate.ts`, `src/calculus/differentiate.ts`, `src/calculus/fractional.ts`.

### DER-15 — Faà di Bruno general jet

**Problem family:** D^n(f∘g)

**Assumptions/data:** n symbolic positive integer

**Acceptance oracle:** Bell-polynomial representation without exponential expansion

**Expansion route:** Combinatorial higher differentiation

**Evidence status:** source_scoped_generalization_target; see `src/symbolic/differentiate.ts`, `src/calculus/differentiate.ts`, `src/calculus/fractional.ts`.

### DER-16 — Mixed-partial regularity failure

**Problem family:** Compare f_xy and f_yx at a singular point

**Assumptions/data:** Piecewise f=xy(x²−y²)/(x²+y²), f(0)=0

**Acceptance oracle:** Detect unequal mixed partials rather than reorder blindly

**Expansion route:** Definition-based directional limits

**Evidence status:** source_scoped_generalization_target; see `src/symbolic/differentiate.ts`, `src/calculus/differentiate.ts`, `src/calculus/fractional.ts`.

### DER-17 — Directional derivative without differentiability

**Problem family:** D_v f(0) for f=x³/(x²+y²)

**Assumptions/data:** f(0)=0; real directions

**Acceptance oracle:** All directions exist but map v↦D_v is nonlinear

**Expansion route:** Homogeneity and linearity test

**Evidence status:** source_scoped_generalization_target; see `src/symbolic/differentiate.ts`, `src/calculus/differentiate.ts`, `src/calculus/fractional.ts`.

### DER-18 — Hadamard directional derivative

**Problem family:** lim\_{t↓0,v′→v}(f(x+tv′)−f(x))/t

**Assumptions/data:** Locally Lipschitz mapping

**Acceptance oracle:** Distinguish fixed-direction and stable directional limits

**Expansion route:** Joint-direction limiting calculus

**Evidence status:** source_scoped_generalization_target; see `src/symbolic/differentiate.ts`, `src/calculus/differentiate.ts`, `src/calculus/fractional.ts`.

### DER-19 — Fréchet derivative of an integral operator

**Problem family:** DF[u]h for F[u](x)=∫K(x,s)g(u(s))ds

**Assumptions/data:** Bounded kernel; differentiable g on function space

**Acceptance oracle:** Bounded linear map and norm remainder estimate

**Expansion route:** Banach-space chain rule

**Evidence status:** source_scoped_generalization_target; see `src/symbolic/differentiate.ts`, `src/calculus/differentiate.ts`, `src/calculus/fractional.ts`.

### DER-20 — Functional Euler-Lagrange derivative

**Problem family:** δ∫L(x,u,u′,…,u^(m))dx/δu

**Assumptions/data:** Fixed endpoint jets; arbitrary m

**Acceptance oracle:** Sum of alternating total derivatives plus boundary terms

**Expansion route:** Variational calculus

**Evidence status:** source_scoped_generalization_target; see `src/symbolic/differentiate.ts`, `src/calculus/differentiate.ts`, `src/calculus/fractional.ts`.

### DER-21 — Functional derivative with nonlocal kernel

**Problem family:** δ(∫∫K(x,y)u(x)u(y)dxdy)/δu

**Assumptions/data:** Integrable kernel, not necessarily symmetric

**Acceptance oracle:** Use K(x,y)+K(y,x), not automatic factor two

**Expansion route:** Kernel variation

**Evidence status:** source_scoped_generalization_target; see `src/symbolic/differentiate.ts`, `src/calculus/differentiate.ts`, `src/calculus/fractional.ts`.

### DER-22 — Constrained functional variation

**Problem family:** δJ under ∫g(u)=c

**Assumptions/data:** Constraint gradient nonzero

**Acceptance oracle:** Multiplier equation and tangent-space condition

**Expansion route:** Lagrange multipliers in function space

**Evidence status:** source_scoped_generalization_target; see `src/symbolic/differentiate.ts`, `src/calculus/differentiate.ts`, `src/calculus/fractional.ts`.

### DER-23 — Shape derivative of domain integral

**Problem family:** d/dε ∫*{Ω*ε} f dx at ε=0

**Assumptions/data:** Smooth boundary transported by V

**Acceptance oracle:** Boundary normal-speed term with bulk material variation

**Expansion route:** Reynolds transport theorem

**Evidence status:** source_scoped_generalization_target; see `src/symbolic/differentiate.ts`, `src/calculus/differentiate.ts`, `src/calculus/fractional.ts`.

### DER-24 — Shape derivative of perimeter

**Problem family:** d/dε area(∂Ω_ε)

**Assumptions/data:** Smooth oriented surface; curvature convention fixed

**Acceptance oracle:** Mean-curvature normal-velocity formula with sign convention

**Expansion route:** Shape calculus

**Evidence status:** source_scoped_generalization_target; see `src/symbolic/differentiate.ts`, `src/calculus/differentiate.ts`, `src/calculus/fractional.ts`.

### DER-25 — Material derivative on moving flow

**Problem family:** D_t f=∂_t f+v·∇f

**Assumptions/data:** Eulerian scalar field and velocity given

**Acceptance oracle:** Track fixed-location versus particle derivative

**Expansion route:** Flow pullback differentiation

**Evidence status:** source_scoped_generalization_target; see `src/symbolic/differentiate.ts`, `src/calculus/differentiate.ts`, `src/calculus/fractional.ts`.

### DER-26 — Lie derivative of a vector field

**Problem family:** L_v w

**Assumptions/data:** Smooth fields on common chart

**Acceptance oracle:** Return [v,w] with convention stated

**Expansion route:** Lie bracket calculus

**Evidence status:** source_scoped_generalization_target; see `src/symbolic/differentiate.ts`, `src/calculus/differentiate.ts`, `src/calculus/fractional.ts`.

### DER-27 — Lie derivative of a differential form

**Problem family:** L_v ω

**Assumptions/data:** Smooth k-form

**Acceptance oracle:** Verify Cartan identity dι_v+ι_vd

**Expansion route:** Exterior calculus

**Evidence status:** source_scoped_generalization_target; see `src/symbolic/differentiate.ts`, `src/calculus/differentiate.ts`, `src/calculus/fractional.ts`.

### DER-28 — Covariant derivative of vector components

**Problem family:** ∇_i v^j on metric g

**Assumptions/data:** Invertible smooth metric, chart supplied

**Acceptance oracle:** Include Christoffel terms and transformation behavior

**Expansion route:** Levi-Civita connection

**Evidence status:** source_scoped_generalization_target; see `src/symbolic/differentiate.ts`, `src/calculus/differentiate.ts`, `src/calculus/fractional.ts`.

### DER-29 — Covariant Hessian of scalar

**Problem family:** ∇_i∇_j f

**Assumptions/data:** Curvilinear chart and metric supplied

**Acceptance oracle:** Subtract connection term; test symmetry

**Expansion route:** Tensor differentiation

**Evidence status:** source_scoped_generalization_target; see `src/symbolic/differentiate.ts`, `src/calculus/differentiate.ts`, `src/calculus/fractional.ts`.

### DER-30 — Spin connection derivative

**Problem family:** ∇_μ ψ in a local orthonormal frame

**Assumptions/data:** Frame, Clifford matrices and connection specified

**Acceptance oracle:** Frame-covariant spinor derivative

**Expansion route:** Spin geometry

**Evidence status:** source_scoped_generalization_target; see `src/symbolic/differentiate.ts`, `src/calculus/differentiate.ts`, `src/calculus/fractional.ts`.

### DER-31 — Jacobian-vector product without dense Jacobian

**Problem family:** J_f(x)v for large computational graph

**Assumptions/data:** Differentiable graph; dimensions arbitrary

**Acceptance oracle:** Directional result with memory independent of Jacobian size

**Expansion route:** Forward automatic differentiation

**Evidence status:** source_scoped_generalization_target; see `src/symbolic/differentiate.ts`, `src/calculus/differentiate.ts`, `src/calculus/fractional.ts`.

### DER-32 — Vector-Jacobian product

**Problem family:** J_f(x)ᵀw for scalarized objective

**Assumptions/data:** Computational graph with shared nodes

**Acceptance oracle:** Accumulate shared dependencies correctly

**Expansion route:** Reverse automatic differentiation

**Evidence status:** source_scoped_generalization_target; see `src/symbolic/differentiate.ts`, `src/calculus/differentiate.ts`, `src/calculus/fractional.ts`.

### DER-33 — Hessian-vector product

**Problem family:** ∇²f(x)v

**Assumptions/data:** Twice differentiable high-dimensional f

**Acceptance oracle:** Avoid materializing dense Hessian

**Expansion route:** Forward-over-reverse AD

**Evidence status:** source_scoped_generalization_target; see `src/symbolic/differentiate.ts`, `src/calculus/differentiate.ts`, `src/calculus/fractional.ts`.

### DER-34 — Differentiation through linear solve

**Problem family:** D(A(θ)⁻¹b(θ))

**Assumptions/data:** A nonsingular near θ

**Acceptance oracle:** A x′=b′−A′x; no explicit inverse

**Expansion route:** Implicit adjoint solve

**Evidence status:** source_scoped_generalization_target; see `src/symbolic/differentiate.ts`, `src/calculus/differentiate.ts`, `src/calculus/fractional.ts`.

### DER-35 — Differentiation through eigenvalue

**Problem family:** D λ_j(A(θ))

**Assumptions/data:** Simple eigenvalue; left/right eigenvectors normalized

**Acceptance oracle:** Left-right formula with gap warning

**Expansion route:** Spectral perturbation theory

**Evidence status:** source_scoped_generalization_target; see `src/symbolic/differentiate.ts`, `src/calculus/differentiate.ts`, `src/calculus/fractional.ts`.

### DER-36 — Differentiation at repeated eigenvalues

**Problem family:** Directional eigenvalue splitting

**Assumptions/data:** Symmetric matrix with repeated eigenvalue

**Acceptance oracle:** Project perturbation to repeated eigenspace

**Expansion route:** Degenerate perturbation theory

**Evidence status:** source_scoped_generalization_target; see `src/symbolic/differentiate.ts`, `src/calculus/differentiate.ts`, `src/calculus/fractional.ts`.

### DER-37 — Derivative of matrix exponential

**Problem family:** L_exp(A,E)

**Assumptions/data:** Noncommuting A,E

**Acceptance oracle:** Block-exponential Fréchet derivative, not exp(A)E

**Expansion route:** Matrix-function calculus

**Evidence status:** source_scoped_generalization_target; see `src/symbolic/differentiate.ts`, `src/calculus/differentiate.ts`, `src/calculus/fractional.ts`.

### DER-38 — Derivative of matrix logarithm

**Problem family:** L_log(A,E)

**Assumptions/data:** Spectrum avoids nonpositive real cut

**Acceptance oracle:** Sylvester/integral derivative with branch conditions

**Expansion route:** Schur-based Fréchet algorithms

**Evidence status:** source_scoped_generalization_target; see `src/symbolic/differentiate.ts`, `src/calculus/differentiate.ts`, `src/calculus/fractional.ts`.

### DER-39 — Derivative of singular values

**Problem family:** D σ_j(A)

**Assumptions/data:** Simple positive singular value

**Acceptance oracle:** u_jᵀA′v_j with repeated/zero warnings

**Expansion route:** SVD perturbation theory

**Evidence status:** source_scoped_generalization_target; see `src/symbolic/differentiate.ts`, `src/calculus/differentiate.ts`, `src/calculus/fractional.ts`.

### DER-40 — Derivative of optimized value

**Problem family:** D_θ min_x f(x,θ)

**Assumptions/data:** Unique regular minimizer; constraint qualifications if used

**Acceptance oracle:** Envelope result including active constraints

**Expansion route:** Envelope/KKT differentiation

**Evidence status:** source_scoped_generalization_target; see `src/symbolic/differentiate.ts`, `src/calculus/differentiate.ts`, `src/calculus/fractional.ts`.

### DER-41 — Derivative of root-finding algorithm

**Problem family:** D_θ x*(θ), F(x*,θ)=0

**Assumptions/data:** Converged regular root; solver tolerance recorded

**Acceptance oracle:** Differentiate mathematical root, not iteration count artifact

**Expansion route:** Implicit differentiation with residual bound

**Evidence status:** source_scoped_generalization_target; see `src/symbolic/differentiate.ts`, `src/calculus/differentiate.ts`, `src/calculus/fractional.ts`.

### DER-42 — Differentiation through event time

**Problem family:** D_θ τ where g(y(τ,θ),θ)=0

**Assumptions/data:** Transversal crossing

**Acceptance oracle:** Include denominator g_y f and warn at grazing

**Expansion route:** Event sensitivity equations

**Evidence status:** source_scoped_generalization_target; see `src/symbolic/differentiate.ts`, `src/calculus/differentiate.ts`, `src/calculus/fractional.ts`.

### DER-43 — Hybrid reset sensitivity

**Problem family:** D y(t,θ) across an impact

**Assumptions/data:** Transversal event with differentiable reset

**Acceptance oracle:** Saltation matrix, not ordinary chain rule alone

**Expansion route:** Hybrid variational equations

**Evidence status:** source_scoped_generalization_target; see `src/symbolic/differentiate.ts`, `src/calculus/differentiate.ts`, `src/calculus/fractional.ts`.

### DER-44 — Adjoint derivative of ODE objective

**Problem family:** D_θ Φ(y(T))+∫L dt

**Assumptions/data:** Smooth IVP and parameters

**Acceptance oracle:** Adjoint boundary data and gradient checked against sensitivities

**Expansion route:** Continuous adjoint equations

**Evidence status:** source_scoped_generalization_target; see `src/symbolic/differentiate.ts`, `src/calculus/differentiate.ts`, `src/calculus/fractional.ts`.

### DER-45 — Derivative of a PDE solution functional

**Problem family:** D*θ J(u*θ), L*θu=f*θ

**Assumptions/data:** Well-posed PDE with fixed BC type

**Acceptance oracle:** Include PDE and boundary parameter contributions

**Expansion route:** PDE adjoint method

**Evidence status:** source_scoped_generalization_target; see `src/symbolic/differentiate.ts`, `src/calculus/differentiate.ts`, `src/calculus/fractional.ts`.

### DER-46 — Variable-order fractional derivative

**Problem family:** D^{α(x)}f(x)

**Assumptions/data:** Definition and α(x) range specified

**Acceptance oracle:** Include order-variation terms, not constant-order substitution

**Expansion route:** Variable-order nonlocal calculus

**Evidence status:** source_scoped_generalization_target; see `src/symbolic/differentiate.ts`, `src/calculus/differentiate.ts`, `src/calculus/fractional.ts`.

### DER-47 — Fractional derivative on bounded periodic domain

**Problem family:** (−Δ)^{α/2}f

**Assumptions/data:** Periodic definition; Fourier modes supplied

**Acceptance oracle:** Eigenvalues ∥k∥^α and zero-mode convention

**Expansion route:** Spectral fractional operator

**Evidence status:** source_scoped_generalization_target; see `src/symbolic/differentiate.ts`, `src/calculus/differentiate.ts`, `src/calculus/fractional.ts`.

### DER-48 — Malliavin derivative

**Problem family:** D_s F for F=φ(W_T)

**Assumptions/data:** Brownian functional, smooth φ

**Acceptance oracle:** D*sF=φ′(W_T)1*{s≤T}; random derivative type

**Expansion route:** Malliavin chain rule

**Evidence status:** source_scoped_generalization_target; see `src/symbolic/differentiate.ts`, `src/calculus/differentiate.ts`, `src/calculus/fractional.ts`.

### DER-49 — Itô differential

**Problem family:** df(t,X_t) for dX=b dt+σ dW

**Assumptions/data:** C² spatial and C¹ time regularity

**Acceptance oracle:** Include quadratic-variation term

**Expansion route:** Itô formula

**Evidence status:** source_scoped_generalization_target; see `src/symbolic/differentiate.ts`, `src/calculus/differentiate.ts`, `src/calculus/fractional.ts`.

### DER-50 — Quantum commutator derivation

**Problem family:** δ_A(B)=[A,B]

**Assumptions/data:** Noncommuting finite operators

**Acceptance oracle:** Verify Leibniz identity and preserve factor order

**Expansion route:** Noncommutative symbolic algebra

**Evidence status:** source_scoped_generalization_target; see `src/symbolic/differentiate.ts`, `src/calculus/differentiate.ts`, `src/calculus/fractional.ts`.

## Limits

### LIM-01 — Path-dependent bivariate quotient

**Problem family:** lim\_(x,y)→(0,0) x²y/(x⁴+y²)

**Assumptions/data:** Unrestricted real approach

**Acceptance oracle:** Compare y=0 and y=x² to prove nonexistence

**Expansion route:** Curve witnesses

**Evidence status:** source_scoped_generalization_target; see `src/calculus/limit.ts`, `src/calculus/asymptotic.ts`, `src/plugins/vector-rows/calculus.ts`.

### LIM-02 — Multivariate removable rational limit

**Problem family:** lim\_(x,y)→0 P(x,y)/(x²+y²)^m

**Assumptions/data:** P vanishes to sufficient order

**Acceptance oracle:** Uniform radial bound, not finite path sampling

**Expansion route:** Homogeneous degree analysis

**Evidence status:** source_scoped_generalization_target; see `src/calculus/limit.ts`, `src/calculus/asymptotic.ts`, `src/plugins/vector-rows/calculus.ts`.

### LIM-03 — Weighted directional blow-up profile

**Problem family:** lim\_{r↓0} f(r cos θ,r^k sin θ) uniformly in θ

**Assumptions/data:** Integer k≥2; degenerate angular denominator may vanish

**Acceptance oracle:** Identify boundary angular layers rather than sample rays

**Expansion route:** Weighted blow-up with angular compactification

**Evidence status:** source_scoped_generalization_target; see `src/calculus/limit.ts`, `src/calculus/asymptotic.ts`, `src/plugins/vector-rows/calculus.ts`.

### LIM-04 — Constrained algebraic-curve limit

**Problem family:** lim\_(x,y)→0 f(x,y), y²=x³

**Assumptions/data:** Real branches and allowed side specified

**Acceptance oracle:** Distinguish the two Puiseux branches

**Expansion route:** Algebraic parametrization

**Evidence status:** source_scoped_generalization_target; see `src/calculus/limit.ts`, `src/calculus/asymptotic.ts`, `src/plugins/vector-rows/calculus.ts`.

### LIM-05 — Boundary approach in a cone

**Problem family:** lim\_(x,y)→0 y/x on y=kx+o(x)

**Assumptions/data:** k fixed; x>0

**Acceptance oracle:** Use the domain constraint rather than unrestricted DNE

**Expansion route:** Constrained asymptotics

**Evidence status:** source_scoped_generalization_target; see `src/calculus/limit.ts`, `src/calculus/asymptotic.ts`, `src/plugins/vector-rows/calculus.ts`.

### LIM-06 — Uniform parameter limit

**Problem family:** lim_n→∞ x^n uniformly on domain D

**Assumptions/data:** Compare [0,1] and [0,r], r<1

**Acceptance oracle:** Supremum error decides uniform convergence

**Expansion route:** Norm convergence

**Evidence status:** source_scoped_generalization_target; see `src/calculus/limit.ts`, `src/calculus/asymptotic.ts`, `src/plugins/vector-rows/calculus.ts`.

### LIM-07 — Boundary-layer double scaling

**Problem family:** lim_ε↓0 exp(−x/ε) with x=εξ

**Assumptions/data:** ξ fixed versus x fixed

**Acceptance oracle:** Retain inner and outer limits separately

**Expansion route:** Matched asymptotics

**Evidence status:** source_scoped_generalization_target; see `src/calculus/limit.ts`, `src/calculus/asymptotic.ts`, `src/plugins/vector-rows/calculus.ts`.

### LIM-08 — Noncommuting iterated limits

**Problem family:** lim_x→0 lim_y→0 x²/(x²+y²) and reverse

**Assumptions/data:** Positive x,y

**Acceptance oracle:** Return 1 and 0 and explain order dependence

**Expansion route:** Iterated evaluation

**Evidence status:** source_scoped_generalization_target; see `src/calculus/limit.ts`, `src/calculus/asymptotic.ts`, `src/plugins/vector-rows/calculus.ts`.

### LIM-09 — Joint parameter-path limit

**Problem family:** lim\_(n,a)→(∞,0) (1+a)^n

**Assumptions/data:** n integer; specify na→λ and na²→0

**Acceptance oracle:** Return e^λ only under stated scaling

**Expansion route:** Logarithmic scaling theorem

**Evidence status:** source_scoped_generalization_target; see `src/calculus/limit.ts`, `src/calculus/asymptotic.ts`, `src/plugins/vector-rows/calculus.ts`.

### LIM-10 — Limsup and liminf of oscillatory sequence

**Problem family:** limsup a_n, liminf a_n for a_n=(-1)^n+b/n

**Assumptions/data:** b real

**Acceptance oracle:** Return ±1 with subsequence witnesses

**Expansion route:** Cluster-set analysis

**Evidence status:** source_scoped_generalization_target; see `src/calculus/limit.ts`, `src/calculus/asymptotic.ts`, `src/plugins/vector-rows/calculus.ts`.

### LIM-11 — Oscillation cluster interval

**Problem family:** Cluster set of sin(1/x)+c as x→0

**Assumptions/data:** Real c

**Acceptance oracle:** Return [c−1,c+1] rather than only DNE

**Expansion route:** Continuous phase subsequences

**Evidence status:** source_scoped_generalization_target; see `src/calculus/limit.ts`, `src/calculus/asymptotic.ts`, `src/plugins/vector-rows/calculus.ts`.

### LIM-12 — Dense rotation sequence

**Problem family:** limsup sin(nα), α/(2π) irrational

**Assumptions/data:** Irrationality assumed, not inferred from decimal

**Acceptance oracle:** Use density on unit circle

**Expansion route:** Kronecker density

**Evidence status:** source_scoped_generalization_target; see `src/calculus/limit.ts`, `src/calculus/asymptotic.ts`, `src/plugins/vector-rows/calculus.ts`.

### LIM-13 — Arithmetic residue-class sequence

**Problem family:** lim a_n with a_n=F(n mod m)+g(n)

**Assumptions/data:** m positive integer; g→0

**Acceptance oracle:** Limit exists iff residue values coincide

**Expansion route:** Finite residue decomposition

**Evidence status:** source_scoped_generalization_target; see `src/calculus/limit.ts`, `src/calculus/asymptotic.ts`, `src/plugins/vector-rows/calculus.ts`.

### LIM-14 — Stolz-Cesàro quotient

**Problem family:** lim (Σ\_{k≤n}f(k))/b_n

**Assumptions/data:** b_n strictly increasing to infinity

**Acceptance oracle:** Prove increment-ratio hypotheses before using theorem

**Expansion route:** Discrete l’Hôpital

**Evidence status:** source_scoped_generalization_target; see `src/calculus/limit.ts`, `src/calculus/asymptotic.ts`, `src/plugins/vector-rows/calculus.ts`.

### LIM-15 — Regular variation quotient

**Problem family:** lim_x→∞ L(tx)x^α/(L(x)x^α)

**Assumptions/data:** t>0; L slowly varying

**Acceptance oracle:** Return 1 with explicit slow-variation assumption

**Expansion route:** Regular variation

**Evidence status:** source_scoped_generalization_target; see `src/calculus/limit.ts`, `src/calculus/asymptotic.ts`, `src/plugins/vector-rows/calculus.ts`.

### LIM-16 — Logarithmic scale hierarchy

**Problem family:** lim_x→∞ exp((log x)^α)/x^β

**Assumptions/data:** Real α,β with x>1

**Acceptance oracle:** Partition parameter plane including transition cases

**Expansion route:** Log-log dominant balance

**Evidence status:** source_scoped_generalization_target; see `src/calculus/limit.ts`, `src/calculus/asymptotic.ts`, `src/plugins/vector-rows/calculus.ts`.

### LIM-17 — Exponentially improved remainder limit

**Problem family:** lim_x→∞ e^(x²)x^k(f(x)−S_opt(x))

**Assumptions/data:** f defined by saddle integral; optimal-truncation rule and sector supplied

**Acceptance oracle:** Resolve Stokes multiplier beyond every algebraic order

**Expansion route:** Hyperasymptotic remainder analysis

**Evidence status:** source_scoped_generalization_target; see `src/calculus/limit.ts`, `src/calculus/asymptotic.ts`, `src/plugins/vector-rows/calculus.ts`.

### LIM-18 — Competing essential scales

**Problem family:** lim_x↓0 exp(−1/x²+c/x^p)

**Assumptions/data:** p>0; c real

**Acceptance oracle:** Classify p<2, p=2, p>2 and signs

**Expansion route:** Newton polygon of exponential scales

**Evidence status:** source_scoped_generalization_target; see `src/calculus/limit.ts`, `src/calculus/asymptotic.ts`, `src/plugins/vector-rows/calculus.ts`.

### LIM-19 — Gamma-ratio uniform asymptotics

**Problem family:** lim_n→∞ n^(b−a)Γ(n+a)/Γ(n+b)

**Assumptions/data:** a,b in specified compact sets avoiding poles

**Acceptance oracle:** Prove uniformity, not just fixed parameters

**Expansion route:** Uniform Stirling bounds

**Evidence status:** source_scoped_generalization_target; see `src/calculus/limit.ts`, `src/calculus/asymptotic.ts`, `src/plugins/vector-rows/calculus.ts`.

### LIM-20 — Coalescing special-function parameters

**Problem family:** lim_b→a (pFq(a;z)−pFq(b;z))/(a−b)

**Assumptions/data:** Same nonvarying parameter arrays and analytic domain

**Acceptance oracle:** Return parameter derivative and continuation conditions

**Expansion route:** Analytic parameter differentiation

**Evidence status:** source_scoped_generalization_target; see `src/calculus/limit.ts`, `src/calculus/asymptotic.ts`, `src/plugins/vector-rows/calculus.ts`.

### LIM-21 — Airy transition limit

**Problem family:** ν^(1/3)J_ν(ν+sν^(1/3)) as ν→∞

**Assumptions/data:** s in a compact interval

**Acceptance oracle:** Uniform Airy limit including scale constants

**Expansion route:** Turning-point asymptotics

**Evidence status:** source_scoped_generalization_target; see `src/calculus/limit.ts`, `src/calculus/asymptotic.ts`, `src/plugins/vector-rows/calculus.ts`.

### LIM-22 — Laplace concentration ratio

**Problem family:** lim_λ→∞ ∫f e^(−λV)/∫e^(−λV)

**Assumptions/data:** Unique nondegenerate minimum; compact domain

**Acceptance oracle:** Return f at minimizer with multiple-minimum warning

**Expansion route:** Laplace principle

**Evidence status:** source_scoped_generalization_target; see `src/calculus/limit.ts`, `src/calculus/asymptotic.ts`, `src/plugins/vector-rows/calculus.ts`.

### LIM-23 — Degenerate saddle concentration

**Problem family:** Same ratio when V″(a)=0, V^(2m)(a)>0

**Assumptions/data:** Interior isolated even-order minimum

**Acceptance oracle:** Correct λ^(−1/(2m)) normalization

**Expansion route:** Degenerate Laplace method

**Evidence status:** source_scoped_generalization_target; see `src/calculus/limit.ts`, `src/calculus/asymptotic.ts`, `src/plugins/vector-rows/calculus.ts`.

### LIM-24 — Saddle competition phase transition

**Problem family:** lim_λ→∞ weighted integrals with equal minima

**Assumptions/data:** Finite minima with possibly unequal degeneracy

**Acceptance oracle:** Include curvature/order weights, not arbitrary minimizer

**Expansion route:** Multi-saddle asymptotics

**Evidence status:** source_scoped_generalization_target; see `src/calculus/limit.ts`, `src/calculus/asymptotic.ts`, `src/plugins/vector-rows/calculus.ts`.

### LIM-25 — Distributional delta sequence

**Problem family:** lim_ε↓0 ε/(π(x²+ε²))

**Assumptions/data:** Weak limit against compactly supported tests

**Acceptance oracle:** Return δ₀, distinguish pointwise behavior

**Expansion route:** Approximate identity proof

**Evidence status:** source_scoped_generalization_target; see `src/calculus/limit.ts`, `src/calculus/asymptotic.ts`, `src/plugins/vector-rows/calculus.ts`.

### LIM-26 — Distributional oscillatory limit

**Problem family:** lim_n→∞ sin(nx)

**Assumptions/data:** Test-function distribution topology

**Acceptance oracle:** Return zero weakly despite pointwise nonconvergence

**Expansion route:** Riemann-Lebesgue lemma

**Evidence status:** source_scoped_generalization_target; see `src/calculus/limit.ts`, `src/calculus/asymptotic.ts`, `src/plugins/vector-rows/calculus.ts`.

### LIM-27 — Weak versus strong function limit

**Problem family:** f*n(x)=sqrt(n)1*[0,1/n](x) in L²

**Assumptions/data:** Domain [0,1]

**Acceptance oracle:** Weak limit zero; norms stay one so no strong convergence

**Expansion route:** Hilbert-space weak tests

**Evidence status:** source_scoped_generalization_target; see `src/calculus/limit.ts`, `src/calculus/asymptotic.ts`, `src/plugins/vector-rows/calculus.ts`.

### LIM-28 — Almost-sure stochastic limit

**Problem family:** lim_n S_n/n for iid integrable X_k

**Assumptions/data:** Finite first moment and independence stated

**Acceptance oracle:** Specify almost-sure mode and expectation limit

**Expansion route:** Strong law

**Evidence status:** source_scoped_generalization_target; see `src/calculus/limit.ts`, `src/calculus/asymptotic.ts`, `src/plugins/vector-rows/calculus.ts`.

### LIM-29 — Convergence in law scaling

**Problem family:** sqrt(n)(mean X−μ)/σ

**Assumptions/data:** iid finite positive variance

**Acceptance oracle:** Normal limiting distribution, not scalar limit

**Expansion route:** Central limit theorem

**Evidence status:** source_scoped_generalization_target; see `src/calculus/limit.ts`, `src/calculus/asymptotic.ts`, `src/plugins/vector-rows/calculus.ts`.

### LIM-30 — Convergence in probability failure

**Problem family:** X_n independent Bernoulli(1/2)

**Assumptions/data:** Same probability space

**Acceptance oracle:** No convergence in probability proved using non-Cauchy distances

**Expansion route:** Probabilistic Cauchy criterion

**Evidence status:** source_scoped_generalization_target; see `src/calculus/limit.ts`, `src/calculus/asymptotic.ts`, `src/plugins/vector-rows/calculus.ts`.

### LIM-31 — Abel boundary limit

**Problem family:** lim_r↑1 Σa_n r^n versus Σa_n

**Assumptions/data:** Ordinary sum known convergent for Abel theorem

**Acceptance oracle:** Do not infer ordinary convergence from Abel value alone

**Expansion route:** Abelian/Tauberian separation

**Evidence status:** source_scoped_generalization_target; see `src/calculus/limit.ts`, `src/calculus/asymptotic.ts`, `src/plugins/vector-rows/calculus.ts`.

### LIM-32 — Cesàro average limit

**Problem family:** lim*N→∞ N⁻¹Σ*{n≤N}a_n

**Assumptions/data:** Bounded sequence with given structure

**Acceptance oracle:** Label Cesàro limit distinctly from a_n limit

**Expansion route:** Summability calculus

**Evidence status:** source_scoped_generalization_target; see `src/calculus/limit.ts`, `src/calculus/asymptotic.ts`, `src/plugins/vector-rows/calculus.ts`.

### LIM-33 — Resolvent boundary value

**Problem family:** lim_ε↓0 (x±iε)⁻¹

**Assumptions/data:** Tempered distributions

**Acceptance oracle:** Return PV(1/x)∓iπδ(x)

**Expansion route:** Sokhotski-Plemelj formula

**Evidence status:** source_scoped_generalization_target; see `src/calculus/limit.ts`, `src/calculus/asymptotic.ts`, `src/plugins/vector-rows/calculus.ts`.

### LIM-34 — Complex sectorial essential limit

**Problem family:** lim_z→0 exp(−1/z²)

**Assumptions/data:** Sector aperture and ray direction specified

**Acceptance oracle:** Distinguish sectors of decay and growth

**Expansion route:** Complex phase analysis

**Evidence status:** source_scoped_generalization_target; see `src/calculus/limit.ts`, `src/calculus/asymptotic.ts`, `src/plugins/vector-rows/calculus.ts`.

### LIM-35 — Nontangential analytic boundary limit

**Problem family:** lim_z→ζ f(z) inside Stolz cone

**Assumptions/data:** Bounded analytic f; specified boundary point

**Acceptance oracle:** Do not replace by arbitrary unrestricted approach

**Expansion route:** Boundary function theory

**Evidence status:** source_scoped_generalization_target; see `src/calculus/limit.ts`, `src/calculus/asymptotic.ts`, `src/plugins/vector-rows/calculus.ts`.

### LIM-36 — Branch-cut lateral limit

**Problem family:** lim_ε↓0 log(−a±iε)

**Assumptions/data:** a>0; principal log

**Acceptance oracle:** Return log a±iπ with side labels

**Expansion route:** Branch tracking

**Evidence status:** source_scoped_generalization_target; see `src/calculus/limit.ts`, `src/calculus/asymptotic.ts`, `src/plugins/vector-rows/calculus.ts`.

### LIM-37 — Matrix power limit

**Problem family:** lim_n A^n

**Assumptions/data:** Arbitrary finite square A

**Acceptance oracle:** Use spectrum and Jordan blocks on unit circle

**Expansion route:** Jordan/Schur asymptotics

**Evidence status:** source_scoped_generalization_target; see `src/calculus/limit.ts`, `src/calculus/asymptotic.ts`, `src/plugins/vector-rows/calculus.ts`.

### LIM-38 — Matrix exponential long-time limit

**Problem family:** lim_t→∞ exp(tA)

**Assumptions/data:** Finite real or complex A

**Acceptance oracle:** Zero eigenvalues must be semisimple; unstable modes detected

**Expansion route:** Spectral projectors

**Evidence status:** source_scoped_generalization_target; see `src/calculus/limit.ts`, `src/calculus/asymptotic.ts`, `src/plugins/vector-rows/calculus.ts`.

### LIM-39 — Resolvent singular-parameter limit

**Problem family:** lim_ε↓0 ε(A+εI)⁻¹

**Assumptions/data:** Zero eigenvalue may have Jordan chain

**Acceptance oracle:** Projector only for semisimple zero; divergence otherwise

**Expansion route:** Laurent resolvent expansion

**Evidence status:** source_scoped_generalization_target; see `src/calculus/limit.ts`, `src/calculus/asymptotic.ts`, `src/plugins/vector-rows/calculus.ts`.

### LIM-40 — Singular perturbation inverse

**Problem family:** lim_ε→0 (A+εB)⁻¹c

**Assumptions/data:** Rank-deficient A; compatibility varies

**Acceptance oracle:** Finite solution, pole, or path dependence classified

**Expansion route:** Matrix pencil analysis

**Evidence status:** source_scoped_generalization_target; see `src/calculus/limit.ts`, `src/calculus/asymptotic.ts`, `src/plugins/vector-rows/calculus.ts`.

### LIM-41 — Operator strong versus norm limit

**Problem family:** P_n projections onto first n coordinates in ℓ²

**Assumptions/data:** Infinite-dimensional Hilbert space

**Acceptance oracle:** Strong limit I but norm distance one

**Expansion route:** Operator topology

**Evidence status:** source_scoped_generalization_target; see `src/calculus/limit.ts`, `src/calculus/asymptotic.ts`, `src/plugins/vector-rows/calculus.ts`.

### LIM-42 — Hausdorff set limit

**Problem family:** lim_ε↓0 {x:g(x)≤ε}

**Assumptions/data:** Compact domains; continuous g

**Acceptance oracle:** State set-limit topology and nonempty assumptions

**Expansion route:** Set convergence

**Evidence status:** source_scoped_generalization_target; see `src/calculus/limit.ts`, `src/calculus/asymptotic.ts`, `src/plugins/vector-rows/calculus.ts`.

### LIM-43 — Epi-limit of penalties

**Problem family:** f_λ(x)=f(x)+λ dist(x,C)² as λ→∞

**Assumptions/data:** Closed C; continuous lower-bounded f

**Acceptance oracle:** Limit is f+indicator_C in variational sense

**Expansion route:** Epi-convergence

**Evidence status:** source_scoped_generalization_target; see `src/calculus/limit.ts`, `src/calculus/asymptotic.ts`, `src/plugins/vector-rows/calculus.ts`.

### LIM-44 — Derivative-limit interchange failure

**Problem family:** f_n(x)=sin(nx)/n

**Assumptions/data:** Real interval

**Acceptance oracle:** f_n→0 uniformly but derivatives do not converge pointwise generally

**Expansion route:** Interchange hypothesis audit

**Evidence status:** source_scoped_generalization_target; see `src/calculus/limit.ts`, `src/calculus/asymptotic.ts`, `src/plugins/vector-rows/calculus.ts`.

### LIM-45 — Integral-limit concentration failure

**Problem family:** f*n=n1*(0,1/n)

**Assumptions/data:** Lebesgue integration on [0,1]

**Acceptance oracle:** Pointwise zero yet integrals one; reject dominated convergence

**Expansion route:** Uniform integrability audit

**Evidence status:** source_scoped_generalization_target; see `src/calculus/limit.ts`, `src/calculus/asymptotic.ts`, `src/plugins/vector-rows/calculus.ts`.

### LIM-46 — Series-limit interchange at boundary

**Problem family:** lim_x↑1 Σ(-1)^(n−1)x^n/n

**Assumptions/data:** n starts at one

**Acceptance oracle:** Endpoint sum justified by Abel theorem

**Expansion route:** Boundary interchange theorem

**Evidence status:** source_scoped_generalization_target; see `src/calculus/limit.ts`, `src/calculus/asymptotic.ts`, `src/plugins/vector-rows/calculus.ts`.

### LIM-47 — Parameter-dependent pole collision

**Problem family:** lim_ε→0 ∫₋¹¹ dx/(x²+ε²)

**Assumptions/data:** ε real nonzero

**Acceptance oracle:** Give blow-up rate π/abs(ε), not finite PV

**Expansion route:** Local singular scaling

**Evidence status:** source_scoped_generalization_target; see `src/calculus/limit.ts`, `src/calculus/asymptotic.ts`, `src/plugins/vector-rows/calculus.ts`.

### LIM-48 — Infinite-product limiting normalization

**Problem family:** lim*N Γ(a)N^(1−a)∏*{n=1}^N(1+(a−1)/n)

**Assumptions/data:** a>0

**Acceptance oracle:** Resolve gamma normalization exactly

**Expansion route:** Gamma product asymptotics

**Evidence status:** source_scoped_generalization_target; see `src/calculus/limit.ts`, `src/calculus/asymptotic.ts`, `src/plugins/vector-rows/calculus.ts`.

### LIM-49 — Floor-driven discontinuous approach

**Problem family:** lim_x→∞ (floor(x+θ)−floor x)

**Assumptions/data:** 0<θ<1

**Acceptance oracle:** Show two subsequences; no continuous-variable limit

**Expansion route:** Fractional-part partition

**Evidence status:** source_scoped_generalization_target; see `src/calculus/limit.ts`, `src/calculus/asymptotic.ts`, `src/plugins/vector-rows/calculus.ts`.

### LIM-50 — Certified epsilon-delta modulus

**Problem family:** For f(x)=x sin(1/x), find δ(ε) at zero

**Assumptions/data:** f(0)=0; ε>0

**Acceptance oracle:** Produce valid quantified modulus, not only value zero

**Expansion route:** Symbolic inequality certificate

**Evidence status:** source_scoped_generalization_target; see `src/calculus/limit.ts`, `src/calculus/asymptotic.ts`, `src/plugins/vector-rows/calculus.ts`.

## Series

### SER-01 — General hypergeometric summation

**Problem family:** Σ\_{n≥0} ∏(a_j)\_n z^n/(∏(b_j)\_n n!)

**Assumptions/data:** Arbitrary p,q; denominator parameters admissible

**Acceptance oracle:** Convergence classification and named pFq representation

**Expansion route:** Ratio asymptotics and analytic continuation

**Evidence status:** source_scoped_generalization_target; see `src/calculus/series.ts`, `src/calculus/seriesSum.ts`, `src/calculus/powerSeries.ts`, `docs/mockups/series-limits/engine.ts`.

### SER-02 — Bilateral hypergeometric sum

**Problem family:** Σ\_{n∈ℤ} (a)\_n/(b)\_n z^n

**Assumptions/data:** Both tails and parameter poles checked

**Acceptance oracle:** Separate convergence of positive and negative tails

**Expansion route:** Bilateral hypergeometric identities

**Evidence status:** source_scoped_generalization_target; see `src/calculus/series.ts`, `src/calculus/seriesSum.ts`, `src/calculus/powerSeries.ts`, `docs/mockups/series-limits/engine.ts`.

### SER-03 — Basic q-hypergeometric series

**Problem family:** Σ (a;q)\_n z^n/(q;q)\_n

**Assumptions/data:** abs(q)<1; q not a root of unity

**Acceptance oracle:** Use q-binomial product with convergence conditions

**Expansion route:** q-shifted factorial algebra

**Evidence status:** source_scoped_generalization_target; see `src/calculus/series.ts`, `src/calculus/seriesSum.ts`, `src/calculus/powerSeries.ts`, `docs/mockups/series-limits/engine.ts`.

### SER-04 — Bilateral q-series

**Problem family:** Σ\_{n∈ℤ}(a;q)\_n z^n/(b;q)\_n

**Assumptions/data:** Convergence annulus specified

**Acceptance oracle:** Ramanujan-type identity only within annulus

**Expansion route:** Bilateral q-summation

**Evidence status:** source_scoped_generalization_target; see `src/calculus/series.ts`, `src/calculus/seriesSum.ts`, `src/calculus/powerSeries.ts`, `docs/mockups/series-limits/engine.ts`.

### SER-05 — Theta lattice Gaussian

**Problem family:** Σ\_{n∈ℤ} exp(−a(n+b)²)

**Assumptions/data:** a>0; b real

**Acceptance oracle:** Poisson-dual representation with bounded tail

**Expansion route:** Theta modular transform

**Evidence status:** source_scoped_generalization_target; see `src/calculus/series.ts`, `src/calculus/seriesSum.ts`, `src/calculus/powerSeries.ts`, `docs/mockups/series-limits/engine.ts`.

### SER-06 — Multidimensional Epstein sum

**Problem family:** Σ\_{k∈ℤ^d\{0}}(kᵀQk)^(−s)

**Assumptions/data:** Q positive definite; Re s>d/2

**Acceptance oracle:** Pole-aware continuation and convergent evaluation

**Expansion route:** Epstein zeta/Ewald splitting

**Evidence status:** source_scoped_generalization_target; see `src/calculus/series.ts`, `src/calculus/seriesSum.ts`, `src/calculus/powerSeries.ts`, `docs/mockups/series-limits/engine.ts`.

### SER-07 — Dirichlet L-series

**Problem family:** Σ χ(n)/n^s

**Assumptions/data:** Character modulus and primitive status supplied

**Acceptance oracle:** Identify character and distinguish pole from cancellation

**Expansion route:** Character decomposition and functional equation

**Evidence status:** source_scoped_generalization_target; see `src/calculus/series.ts`, `src/calculus/seriesSum.ts`, `src/calculus/powerSeries.ts`, `docs/mockups/series-limits/engine.ts`.

### SER-08 — Lerch transcendent series

**Problem family:** Σ z^n/(n+a)^s

**Assumptions/data:** a avoids nonpositive integers; region in z supplied

**Acceptance oracle:** Lerch Φ with endpoint conditions

**Expansion route:** Shifted polylogarithm recognition

**Evidence status:** source_scoped_generalization_target; see `src/calculus/series.ts`, `src/calculus/seriesSum.ts`, `src/calculus/powerSeries.ts`, `docs/mockups/series-limits/engine.ts`.

### SER-09 — Multiple zeta value

**Problem family:** Σ\_{n₁>…>n_k≥1}∏n_j^(−s_j)

**Assumptions/data:** Convergence conditions on partial exponent sums

**Acceptance oracle:** Nested indexing and weight tracked

**Expansion route:** Multiple-zeta shuffle/stuffle reductions

**Evidence status:** source_scoped_generalization_target; see `src/calculus/series.ts`, `src/calculus/seriesSum.ts`, `src/calculus/powerSeries.ts`, `docs/mockups/series-limits/engine.ts`.

### SER-10 — Alternating Euler sums

**Problem family:** Σ H_n^(r)(−1)^n/n^s

**Assumptions/data:** Positive integer r,s with convergence checked

**Acceptance oracle:** Return colored multiple-zeta basis

**Expansion route:** Harmonic-sum algebra

**Evidence status:** source_scoped_generalization_target; see `src/calculus/series.ts`, `src/calculus/seriesSum.ts`, `src/calculus/powerSeries.ts`, `docs/mockups/series-limits/engine.ts`.

### SER-11 — Binomial reciprocal sum

**Problem family:** Σ z^n/(n^p binom(2n,n))

**Assumptions/data:** p positive integer; radius and endpoints checked

**Acceptance oracle:** Exact polylog/trig representation where available

**Expansion route:** Generating functions and differential recursion

**Evidence status:** source_scoped_generalization_target; see `src/calculus/series.ts`, `src/calculus/seriesSum.ts`, `src/calculus/powerSeries.ts`, `docs/mockups/series-limits/engine.ts`.

### SER-12 — Apéry-number generating sum

**Problem family:** Σ A_n z^n, A_n=Σ_k binom(n,k)²binom(n+k,k)²

**Assumptions/data:** Complex z inside derived radius

**Acceptance oracle:** Return recurrence/holonomic equation with initial terms

**Expansion route:** Creative telescoping

**Evidence status:** source_scoped_generalization_target; see `src/calculus/series.ts`, `src/calculus/seriesSum.ts`, `src/calculus/powerSeries.ts`, `docs/mockups/series-limits/engine.ts`.

### SER-13 — General rational telescoping

**Problem family:** Σ R(n) where R rational with parameters

**Assumptions/data:** No pole at an integer in range

**Acceptance oracle:** Rational antidifference or irreducible residual identified

**Expansion route:** Abramov summation

**Evidence status:** source_scoped_generalization_target; see `src/calculus/series.ts`, `src/calculus/seriesSum.ts`, `src/calculus/powerSeries.ts`, `docs/mockups/series-limits/engine.ts`.

### SER-14 — Hypergeometric telescoping

**Problem family:** Σ t*n with rational t*(n+1)/t_n

**Assumptions/data:** Parameters avoid denominator zeros

**Acceptance oracle:** Construct Gosper certificate when it exists

**Expansion route:** Gosper algorithm

**Evidence status:** source_scoped_generalization_target; see `src/calculus/series.ts`, `src/calculus/seriesSum.ts`, `src/calculus/powerSeries.ts`, `docs/mockups/series-limits/engine.ts`.

### SER-15 — Finite terminating hypergeometric identity

**Problem family:** Σ\_{n=0}^N (−N)\_n(a)\_n/((c)\_n n!)

**Assumptions/data:** N nonnegative integer; no pole

**Acceptance oracle:** Chu-Vandermonde result and exceptional parameters

**Expansion route:** Symbolic finite-sum theorem

**Evidence status:** source_scoped_generalization_target; see `src/calculus/series.ts`, `src/calculus/seriesSum.ts`, `src/calculus/powerSeries.ts`, `docs/mockups/series-limits/engine.ts`.

### SER-16 — Creative telescoping with outer parameter

**Problem family:** S(m)=Σ_n F(m,n)

**Assumptions/data:** Hypergeometric kernel; boundary terms explicit

**Acceptance oracle:** Recurrence in m plus initial data

**Expansion route:** Zeilberger algorithm

**Evidence status:** source_scoped_generalization_target; see `src/calculus/series.ts`, `src/calculus/seriesSum.ts`, `src/calculus/powerSeries.ts`, `docs/mockups/series-limits/engine.ts`.

### SER-17 — Rational generating function from recurrence

**Problem family:** a*{n+r}=Σc_j a*{n+j}

**Assumptions/data:** Constant coefficients and initial values

**Acceptance oracle:** Exact generating function and characteristic-pole analysis

**Expansion route:** Linear recurrence algebra

**Evidence status:** source_scoped_generalization_target; see `src/calculus/series.ts`, `src/calculus/seriesSum.ts`, `src/calculus/powerSeries.ts`, `docs/mockups/series-limits/engine.ts`.

### SER-18 — P-recursive generating function

**Problem family:** Σ a_n z^n with polynomial-coefficient recurrence

**Assumptions/data:** Initial values sufficient

**Acceptance oracle:** ODE plus singularity-controlled convergence disk

**Expansion route:** Holonomic sequence-to-function conversion

**Evidence status:** source_scoped_generalization_target; see `src/calculus/series.ts`, `src/calculus/seriesSum.ts`, `src/calculus/powerSeries.ts`, `docs/mockups/series-limits/engine.ts`.

### SER-19 — Algebraic generating function

**Problem family:** Coefficients of Y=zφ(Y)

**Assumptions/data:** Analytic φ with φ(0)≠0

**Acceptance oracle:** Lagrange coefficient formula and branch selection

**Expansion route:** Formal power-series inversion

**Evidence status:** source_scoped_generalization_target; see `src/calculus/series.ts`, `src/calculus/seriesSum.ts`, `src/calculus/powerSeries.ts`, `docs/mockups/series-limits/engine.ts`.

### SER-20 — Puiseux series branch

**Problem family:** Expand y^m=P(x,y) near singular algebraic point

**Assumptions/data:** Branch specified or enumerate all local branches

**Acceptance oracle:** Fractional powers and convergence sector

**Expansion route:** Newton-Puiseux algorithm

**Evidence status:** source_scoped_generalization_target; see `src/calculus/series.ts`, `src/calculus/seriesSum.ts`, `src/calculus/powerSeries.ts`, `docs/mockups/series-limits/engine.ts`.

### SER-21 — Logarithmic Frobenius series

**Problem family:** Solve regular-singular ODE locally with resonant roots

**Assumptions/data:** Analytic coefficients; repeated/integer-separated exponents

**Acceptance oracle:** Include log terms and recurrence compatibility

**Expansion route:** Frobenius method

**Evidence status:** source_scoped_generalization_target; see `src/calculus/series.ts`, `src/calculus/seriesSum.ts`, `src/calculus/powerSeries.ts`, `docs/mockups/series-limits/engine.ts`.

### SER-22 — Divergent asymptotic factorial series

**Problem family:** Σ n! z^n as z→0

**Assumptions/data:** Sector specified; ordinary sum not defined except z=0

**Acceptance oracle:** Label asymptotic/formal and optimal truncation

**Expansion route:** Gevrey asymptotics

**Evidence status:** source_scoped_generalization_target; see `src/calculus/series.ts`, `src/calculus/seriesSum.ts`, `src/calculus/powerSeries.ts`, `docs/mockups/series-limits/engine.ts`.

### SER-23 — Borel summation

**Problem family:** Borel sum of Σa_n z^n

**Assumptions/data:** Analytic continuation and Laplace ray supplied

**Acceptance oracle:** Singular rays and lateral ambiguities explicit

**Expansion route:** Borel-Laplace transform

**Evidence status:** source_scoped_generalization_target; see `src/calculus/series.ts`, `src/calculus/seriesSum.ts`, `src/calculus/powerSeries.ts`, `docs/mockups/series-limits/engine.ts`.

### SER-24 — Stokes jump of lateral sums

**Problem family:** Compare S*+ and S*- across Borel pole

**Assumptions/data:** Same formal expansion and adjacent rays

**Acceptance oracle:** Compute exponentially small difference

**Expansion route:** Resurgent contour residues

**Evidence status:** source_scoped_generalization_target; see `src/calculus/series.ts`, `src/calculus/seriesSum.ts`, `src/calculus/powerSeries.ts`, `docs/mockups/series-limits/engine.ts`.

### SER-25 — Cesàro summable divergent series

**Problem family:** Σ(−1)^n and higher-order Cesàro families

**Assumptions/data:** Summability order stated

**Acceptance oracle:** Never label generalized value ordinary convergence

**Expansion route:** Cesàro means

**Evidence status:** source_scoped_generalization_target; see `src/calculus/series.ts`, `src/calculus/seriesSum.ts`, `src/calculus/powerSeries.ts`, `docs/mockups/series-limits/engine.ts`.

### SER-26 — Abel-regularized divergent series

**Problem family:** lim_r↑1 Σa_n r^n for oscillatory a_n

**Assumptions/data:** Abel limit exists

**Acceptance oracle:** Regularization label with ordinary divergence status

**Expansion route:** Abel summation

**Evidence status:** source_scoped_generalization_target; see `src/calculus/series.ts`, `src/calculus/seriesSum.ts`, `src/calculus/powerSeries.ts`, `docs/mockups/series-limits/engine.ts`.

### SER-27 — Rearrangement-sensitive series

**Problem family:** Permutations of a conditionally convergent real series

**Assumptions/data:** Permutation rule explicit and exhaustive

**Acceptance oracle:** Detect changed sum; preserve absolute-convergence distinction

**Expansion route:** Riemann rearrangement analysis

**Evidence status:** source_scoped_generalization_target; see `src/calculus/series.ts`, `src/calculus/seriesSum.ts`, `src/calculus/powerSeries.ts`, `docs/mockups/series-limits/engine.ts`.

### SER-28 — Uniform convergence by majorants

**Problem family:** Σ f_n(x) on specified D

**Assumptions/data:** Explicit M_n summable bound provided

**Acceptance oracle:** Certificate uniform over entire D

**Expansion route:** Weierstrass M-test

**Evidence status:** source_scoped_generalization_target; see `src/calculus/series.ts`, `src/calculus/seriesSum.ts`, `src/calculus/powerSeries.ts`, `docs/mockups/series-limits/engine.ts`.

### SER-29 — Normal convergence of analytic series

**Problem family:** Σ f_n(z) on complex compact subsets

**Assumptions/data:** Domain and compact majorants specified

**Acceptance oracle:** Justify analytic limit and derivative interchange

**Expansion route:** Normal-family/majorant estimates

**Evidence status:** source_scoped_generalization_target; see `src/calculus/series.ts`, `src/calculus/seriesSum.ts`, `src/calculus/powerSeries.ts`, `docs/mockups/series-limits/engine.ts`.

### SER-30 — Parameter differentiation of series

**Problem family:** ∂_a Σ(a)\_n z^n/n!

**Assumptions/data:** abs(z)<1 first; endpoints separately

**Acceptance oracle:** Uniform compact convergence justifies derivative series

**Expansion route:** Locally uniform parameter bounds

**Evidence status:** source_scoped_generalization_target; see `src/calculus/series.ts`, `src/calculus/seriesSum.ts`, `src/calculus/powerSeries.ts`, `docs/mockups/series-limits/engine.ts`.

### SER-31 — Endpoint convergence of generalized power series

**Problem family:** Σ n^α(log n)^β z^n

**Assumptions/data:** n≥2; unit-circle endpoints requested

**Acceptance oracle:** Different tests at z=1 and other phases

**Expansion route:** Regular variation plus Dirichlet test

**Evidence status:** source_scoped_generalization_target; see `src/calculus/series.ts`, `src/calculus/seriesSum.ts`, `src/calculus/powerSeries.ts`, `docs/mockups/series-limits/engine.ts`.

### SER-32 — Lacunary power series

**Problem family:** Σ z^(2^n)

**Assumptions/data:** Complex z; inside and on unit circle distinguished

**Acceptance oracle:** Recognize natural boundary rather than continue across it

**Expansion route:** Hadamard gap theorem

**Evidence status:** source_scoped_generalization_target; see `src/calculus/series.ts`, `src/calculus/seriesSum.ts`, `src/calculus/powerSeries.ts`, `docs/mockups/series-limits/engine.ts`.

### SER-33 — Fourier series pointwise at jumps

**Problem family:** Σ c_n exp(inx) for piecewise C¹ periodic f

**Assumptions/data:** One-sided values exist

**Acceptance oracle:** Midpoint value at jump and Gibbs caveat

**Expansion route:** Dirichlet-Jordan theorem

**Evidence status:** source_scoped_generalization_target; see `src/calculus/series.ts`, `src/calculus/seriesSum.ts`, `src/calculus/powerSeries.ts`, `docs/mockups/series-limits/engine.ts`.

### SER-34 — Fourier series convergence in L²

**Problem family:** Fourier expansion of square-integrable f

**Assumptions/data:** Equivalence classes modulo null sets

**Acceptance oracle:** Parseval error and L² convergence, not pointwise promise

**Expansion route:** Hilbert-space projection

**Evidence status:** source_scoped_generalization_target; see `src/calculus/series.ts`, `src/calculus/seriesSum.ts`, `src/calculus/powerSeries.ts`, `docs/mockups/series-limits/engine.ts`.

### SER-35 — Eigenfunction Sturm-Liouville expansion

**Problem family:** f=Σ⟨f,φ_n⟩φ_n

**Assumptions/data:** Self-adjoint BC and positive weight specified

**Acceptance oracle:** Weighted norm and endpoint compatibility

**Expansion route:** Spectral expansion

**Evidence status:** source_scoped_generalization_target; see `src/calculus/series.ts`, `src/calculus/seriesSum.ts`, `src/calculus/powerSeries.ts`, `docs/mockups/series-limits/engine.ts`.

### SER-36 — Wavelet multiresolution series

**Problem family:** f=Σ c*{j,k}ψ*{j,k}

**Assumptions/data:** Orthonormal wavelet family specified

**Acceptance oracle:** Scale-wise energy and reconstruction bound

**Expansion route:** Wavelet basis truncation

**Evidence status:** source_scoped_generalization_target; see `src/calculus/series.ts`, `src/calculus/seriesSum.ts`, `src/calculus/powerSeries.ts`, `docs/mockups/series-limits/engine.ts`.

### SER-37 — Neumann operator series

**Problem family:** Σ A^n b

**Assumptions/data:** Bounded operator; spectral/norm condition stated

**Acceptance oracle:** Convergence and inverse only when hypotheses hold

**Expansion route:** Resolvent Neumann expansion

**Evidence status:** source_scoped_generalization_target; see `src/calculus/series.ts`, `src/calculus/seriesSum.ts`, `src/calculus/powerSeries.ts`, `docs/mockups/series-limits/engine.ts`.

### SER-38 — Dyson time-ordered series

**Problem family:** Σ ordered integrals of A(t)

**Assumptions/data:** Noncommuting continuous matrices on finite interval

**Acceptance oracle:** Preserve order and norm-tail bound

**Expansion route:** Time-ordering expansion

**Evidence status:** source_scoped_generalization_target; see `src/calculus/series.ts`, `src/calculus/seriesSum.ts`, `src/calculus/powerSeries.ts`, `docs/mockups/series-limits/engine.ts`.

### SER-39 — Magnus commutator series

**Problem family:** log evolution for Y′=A(t)Y

**Assumptions/data:** Norm integral in sufficient convergence region

**Acceptance oracle:** Correct commutator terms and truncation order

**Expansion route:** Magnus expansion

**Evidence status:** source_scoped_generalization_target; see `src/calculus/series.ts`, `src/calculus/seriesSum.ts`, `src/calculus/powerSeries.ts`, `docs/mockups/series-limits/engine.ts`.

### SER-40 — Infinite product through logarithms

**Problem family:** ∏(1+a_n)

**Assumptions/data:** Zero factors and log branches tracked

**Acceptance oracle:** Separate zero product from nonzero convergence

**Expansion route:** Logarithmic convergence tests

**Evidence status:** source_scoped_generalization_target; see `src/calculus/series.ts`, `src/calculus/seriesSum.ts`, `src/calculus/powerSeries.ts`, `docs/mockups/series-limits/engine.ts`.

### SER-41 — Canonical Weierstrass product

**Problem family:** ∏E_p(z/a_n)

**Assumptions/data:** Specified zero sequence with exponent of convergence

**Acceptance oracle:** Choose genus and uniform compact convergence

**Expansion route:** Canonical product construction

**Evidence status:** source_scoped_generalization_target; see `src/calculus/series.ts`, `src/calculus/seriesSum.ts`, `src/calculus/powerSeries.ts`, `docs/mockups/series-limits/engine.ts`.

### SER-42 — Euler product arithmetic series

**Problem family:** ∏_p(1−χ(p)p^(−s))⁻¹

**Assumptions/data:** Re s>1 for absolute convergence

**Acceptance oracle:** Prime indexing, character and rearrangement justified

**Expansion route:** Unique factorization and absolute convergence

**Evidence status:** source_scoped_generalization_target; see `src/calculus/series.ts`, `src/calculus/seriesSum.ts`, `src/calculus/powerSeries.ts`, `docs/mockups/series-limits/engine.ts`.

### SER-43 — Poisson summation with distributions

**Problem family:** Σ f(n)=Σ fhat(2πk)

**Assumptions/data:** Transform convention explicit; Schwartz f first

**Acceptance oracle:** Correct 2π factors and extension conditions

**Expansion route:** Poisson summation

**Evidence status:** source_scoped_generalization_target; see `src/calculus/series.ts`, `src/calculus/seriesSum.ts`, `src/calculus/powerSeries.ts`, `docs/mockups/series-limits/engine.ts`.

### SER-44 — Euler-Maclaurin tail certificate

**Problem family:** Tail Σ\_{n>N}f(n)

**Assumptions/data:** Enough derivatives and integrable remainder bound

**Acceptance oracle:** Explicit computable error, not guessed digits

**Expansion route:** Bernoulli correction with remainder

**Evidence status:** source_scoped_generalization_target; see `src/calculus/series.ts`, `src/calculus/seriesSum.ts`, `src/calculus/powerSeries.ts`, `docs/mockups/series-limits/engine.ts`.

### SER-45 — Alternating-series acceleration with proof

**Problem family:** Σ(−1)^n a_n

**Assumptions/data:** Completely monotone or verified finite differences

**Acceptance oracle:** Acceleration accompanied by valid remainder bound

**Expansion route:** Euler transform plus sign bounds

**Evidence status:** source_scoped_generalization_target; see `src/calculus/series.ts`, `src/calculus/seriesSum.ts`, `src/calculus/powerSeries.ts`, `docs/mockups/series-limits/engine.ts`.

### SER-46 — Continued-fraction representation of sum

**Problem family:** Evaluate Stieltjes series via continued fraction

**Assumptions/data:** Positive moment measure and domain specified

**Acceptance oracle:** Convergents bound value on admissible real domain

**Expansion route:** Stieltjes/Jacobi continued fractions

**Evidence status:** source_scoped_generalization_target; see `src/calculus/series.ts`, `src/calculus/seriesSum.ts`, `src/calculus/powerSeries.ts`, `docs/mockups/series-limits/engine.ts`.

### SER-47 — Random series convergence

**Problem family:** Σ a_n X_n for independent centered X_n

**Assumptions/data:** Variance and tail assumptions specified

**Acceptance oracle:** State almost-sure versus L² convergence conditions

**Expansion route:** Kolmogorov criteria

**Evidence status:** source_scoped_generalization_target; see `src/calculus/series.ts`, `src/calculus/seriesSum.ts`, `src/calculus/powerSeries.ts`, `docs/mockups/series-limits/engine.ts`.

### SER-48 — Matrix-valued power series

**Problem family:** Σ C_n z^n with matrix coefficients

**Assumptions/data:** Finite matrices; chosen norm

**Acceptance oracle:** Entrywise exact algebra and norm tail without commuting assumptions

**Expansion route:** Matrix coefficient algebra

**Evidence status:** source_scoped_generalization_target; see `src/calculus/series.ts`, `src/calculus/seriesSum.ts`, `src/calculus/powerSeries.ts`, `docs/mockups/series-limits/engine.ts`.

### SER-49 — Multivariate power-series convergence domain

**Problem family:** Σ\_{m,n≥0}c_mn x^m y^n

**Assumptions/data:** Specified bivariate coefficient formula

**Acceptance oracle:** Domain of absolute convergence, not separate radii only

**Expansion route:** Horn ratios and logarithmic convexity

**Evidence status:** source_scoped_generalization_target; see `src/calculus/series.ts`, `src/calculus/seriesSum.ts`, `src/calculus/powerSeries.ts`, `docs/mockups/series-limits/engine.ts`.

### SER-50 — Certified decimal-to-constant conjecture

**Problem family:** Given interval sum S, search relation among known constants

**Assumptions/data:** Height/degree bounds explicit; arbitrary precision inputs

**Acceptance oracle:** Conjecture unless independently proved; relation survives higher precision

**Expansion route:** PSLQ plus symbolic proof obligation

**Evidence status:** source_scoped_generalization_target; see `src/calculus/series.ts`, `src/calculus/seriesSum.ts`, `src/calculus/powerSeries.ts`, `docs/mockups/series-limits/engine.ts`.

## ODEs

### ODE-01 — Two-point nonlinear boundary problem

**Problem family:** y″=f(x,y,y′), y(a)=A, y(b)=B

**Assumptions/data:** Smooth f; solution may be nonunique

**Acceptance oracle:** Find branches and boundary residuals instead of one IVP guess

**Expansion route:** Adaptive collocation with continuation

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/notation.ts`, `src/plugins/ode-fields/equation.ts`, `src/plugins/ode-fields/integrator.ts`, `src/plugins/ode-fields/implicit-trace.ts`, `src/plugins/ode-fields/system3.ts`.

### ODE-02 — Eigenvalue boundary ODE

**Problem family:** −(py′)′+qy=λwy

**Assumptions/data:** p,w>0; separated self-adjoint BC

**Acceptance oracle:** Eigenvalue intervals, node count and normalized eigenfunction

**Expansion route:** Sturm shooting plus spectral bracketing

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/notation.ts`, `src/plugins/ode-fields/equation.ts`, `src/plugins/ode-fields/integrator.ts`, `src/plugins/ode-fields/implicit-trace.ts`, `src/plugins/ode-fields/system3.ts`.

### ODE-03 — Periodic-orbit boundary system

**Problem family:** y′=f(y,μ), y(T)=y(0)

**Assumptions/data:** Unknown T; phase condition supplied

**Acceptance oracle:** Orbit residual, period and trivial time-shift mode separated

**Expansion route:** Periodic collocation

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/notation.ts`, `src/plugins/ode-fields/equation.ts`, `src/plugins/ode-fields/integrator.ts`, `src/plugins/ode-fields/implicit-trace.ts`, `src/plugins/ode-fields/system3.ts`.

### ODE-04 — Homoclinic connection

**Problem family:** y′=f(y), y(±∞)=y\_\*

**Assumptions/data:** Hyperbolic saddle; chosen stable/unstable branches

**Acceptance oracle:** Manifold matching and finite-domain truncation error

**Expansion route:** Boundary continuation

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/notation.ts`, `src/plugins/ode-fields/equation.ts`, `src/plugins/ode-fields/integrator.ts`, `src/plugins/ode-fields/implicit-trace.ts`, `src/plugins/ode-fields/system3.ts`.

### ODE-05 — Heteroclinic connection

**Problem family:** y′=f(y), y(−∞)=a, y(+∞)=b

**Assumptions/data:** Distinct hyperbolic equilibria

**Acceptance oracle:** Correct stable/unstable endpoint subspaces

**Expansion route:** Projection boundary conditions

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/notation.ts`, `src/plugins/ode-fields/equation.ts`, `src/plugins/ode-fields/integrator.ts`, `src/plugins/ode-fields/implicit-trace.ts`, `src/plugins/ode-fields/system3.ts`.

### ODE-06 — Delay retarded equation

**Problem family:** y′(t)=f(t,y(t),y(t−τ))

**Assumptions/data:** τ>0; history φ on [−τ,0]

**Acceptance oracle:** Respect history and propagated derivative discontinuities

**Expansion route:** Method of steps

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/notation.ts`, `src/plugins/ode-fields/equation.ts`, `src/plugins/ode-fields/integrator.ts`, `src/plugins/ode-fields/implicit-trace.ts`, `src/plugins/ode-fields/system3.ts`.

### ODE-07 — State-dependent delay

**Problem family:** y′=f(y(t),y(t−τ(y(t))))

**Assumptions/data:** Positive smooth delay; compatible history

**Acceptance oracle:** Detect zero/negative delay and event crossings

**Expansion route:** Dense-output delay interpolation

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/notation.ts`, `src/plugins/ode-fields/equation.ts`, `src/plugins/ode-fields/integrator.ts`, `src/plugins/ode-fields/implicit-trace.ts`, `src/plugins/ode-fields/system3.ts`.

### ODE-08 — Neutral delay equation

**Problem family:** y′(t)=a y′(t−τ)+f(y(t))

**Assumptions/data:** History differentiable; neutral stability conditions

**Acceptance oracle:** Propagate derivative history, not only state values

**Expansion route:** Neutral DDE stepping

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/notation.ts`, `src/plugins/ode-fields/equation.ts`, `src/plugins/ode-fields/integrator.ts`, `src/plugins/ode-fields/implicit-trace.ts`, `src/plugins/ode-fields/system3.ts`.

### ODE-09 — Distributed-delay equation

**Problem family:** y′=f(y)+∫₀^τ K(s)y(t−s)ds

**Assumptions/data:** Integrable kernel and history supplied

**Acceptance oracle:** Quadrature/history error coupled to time step

**Expansion route:** History convolution quadrature

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/notation.ts`, `src/plugins/ode-fields/equation.ts`, `src/plugins/ode-fields/integrator.ts`, `src/plugins/ode-fields/implicit-trace.ts`, `src/plugins/ode-fields/system3.ts`.

### ODE-10 — Advanced functional equation

**Problem family:** y′(t)=y(t+τ)

**Assumptions/data:** τ>0; terminal/functional data supplied

**Acceptance oracle:** Reject ordinary IVP interpretation; formulate proper global problem

**Expansion route:** Functional boundary solver

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/notation.ts`, `src/plugins/ode-fields/equation.ts`, `src/plugins/ode-fields/integrator.ts`, `src/plugins/ode-fields/implicit-trace.ts`, `src/plugins/ode-fields/system3.ts`.

### ODE-11 — Caputo fractional IVP

**Problem family:** D_C^α y=f(t,y), 0<α<1

**Assumptions/data:** Initial value given; weak start singularity allowed

**Acceptance oracle:** Memory retained and definition explicit

**Expansion route:** Fractional convolution quadrature

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/notation.ts`, `src/plugins/ode-fields/equation.ts`, `src/plugins/ode-fields/integrator.ts`, `src/plugins/ode-fields/implicit-trace.ts`, `src/plugins/ode-fields/system3.ts`.

### ODE-12 — Multi-term fractional ODE

**Problem family:** Σa_j D_C^{α_j}y=f(t,y)

**Assumptions/data:** Orders and sufficient initial derivatives specified

**Acceptance oracle:** Correct startup weights for every order

**Expansion route:** Multi-term convolution quadrature

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/notation.ts`, `src/plugins/ode-fields/equation.ts`, `src/plugins/ode-fields/integrator.ts`, `src/plugins/ode-fields/implicit-trace.ts`, `src/plugins/ode-fields/system3.ts`.

### ODE-13 — Variable-order fractional ODE

**Problem family:** D_C^{α(t)}y=f(t,y)

**Assumptions/data:** Exact variable-order convention supplied

**Acceptance oracle:** No substitution into a constant-order solver

**Expansion route:** Variable-order product integration

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/notation.ts`, `src/plugins/ode-fields/equation.ts`, `src/plugins/ode-fields/integrator.ts`, `src/plugins/ode-fields/implicit-trace.ts`, `src/plugins/ode-fields/system3.ts`.

### ODE-14 — Index-one differential-algebraic system

**Problem family:** x′=f(x,z), 0=g(x,z)

**Assumptions/data:** g_z invertible; consistent initial state

**Acceptance oracle:** Algebraic residual enforced at every step

**Expansion route:** Implicit residual DAE solver

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/notation.ts`, `src/plugins/ode-fields/equation.ts`, `src/plugins/ode-fields/integrator.ts`, `src/plugins/ode-fields/implicit-trace.ts`, `src/plugins/ode-fields/system3.ts`.

### ODE-15 — Higher-index constrained pendulum

**Problem family:** q′=v, v′=−g+λq, q·q=ℓ²

**Assumptions/data:** Consistent position and velocity

**Acceptance oracle:** Constraint and energy drift bounded; λ recovered

**Expansion route:** Index reduction and projection

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/notation.ts`, `src/plugins/ode-fields/equation.ts`, `src/plugins/ode-fields/integrator.ts`, `src/plugins/ode-fields/implicit-trace.ts`, `src/plugins/ode-fields/system3.ts`.

### ODE-16 — Differential complementarity system

**Problem family:** x′=f(x,λ), 0≤λ ⟂ g(x)≥0

**Assumptions/data:** Contact/gap convention supplied

**Acceptance oracle:** Complementarity and event consistency

**Expansion route:** Active-set time stepping

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/notation.ts`, `src/plugins/ode-fields/equation.ts`, `src/plugins/ode-fields/integrator.ts`, `src/plugins/ode-fields/implicit-trace.ts`, `src/plugins/ode-fields/system3.ts`.

### ODE-17 — Impact/reset hybrid ODE

**Problem family:** y′=f(y), y⁺=R(y⁻) at g(y)=0

**Assumptions/data:** Transversal event except explicit grazing tests

**Acceptance oracle:** Locate event; apply reset once; preserve elapsed time

**Expansion route:** Root-located event integration

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/notation.ts`, `src/plugins/ode-fields/equation.ts`, `src/plugins/ode-fields/integrator.ts`, `src/plugins/ode-fields/implicit-trace.ts`, `src/plugins/ode-fields/system3.ts`.

### ODE-18 — Zeno hybrid accumulation

**Problem family:** Bouncing ball with restitution 0<e<1

**Assumptions/data:** Impact law and post-accumulation continuation stated

**Acceptance oracle:** Detect finite accumulation time; avoid infinite event loop

**Expansion route:** Analytic event-tail completion

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/notation.ts`, `src/plugins/ode-fields/equation.ts`, `src/plugins/ode-fields/integrator.ts`, `src/plugins/ode-fields/implicit-trace.ts`, `src/plugins/ode-fields/system3.ts`.

### ODE-19 — Filippov discontinuous sliding

**Problem family:** y′∈F(y) across switching surface

**Assumptions/data:** Opposing vector fields and sliding convention given

**Acceptance oracle:** Follow convex sliding field and classify escaping segments

**Expansion route:** Filippov differential inclusion

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/notation.ts`, `src/plugins/ode-fields/equation.ts`, `src/plugins/ode-fields/integrator.ts`, `src/plugins/ode-fields/implicit-trace.ts`, `src/plugins/ode-fields/system3.ts`.

### ODE-20 — General differential inclusion

**Problem family:** y′∈F(t,y)

**Assumptions/data:** Compact convex values; initial set specified

**Acceptance oracle:** Enclose reachable set rather than one arbitrary trajectory

**Expansion route:** Set-valued integration

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/notation.ts`, `src/plugins/ode-fields/equation.ts`, `src/plugins/ode-fields/integrator.ts`, `src/plugins/ode-fields/implicit-trace.ts`, `src/plugins/ode-fields/system3.ts`.

### ODE-21 — Itô stochastic differential equation

**Problem family:** dX=b(X,t)dt+σ(X,t)dW

**Assumptions/data:** Coefficient regularity; seed and interpretation explicit

**Acceptance oracle:** Strong/weak error and law checks

**Expansion route:** Milstein or stochastic Runge-Kutta

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/notation.ts`, `src/plugins/ode-fields/equation.ts`, `src/plugins/ode-fields/integrator.ts`, `src/plugins/ode-fields/implicit-trace.ts`, `src/plugins/ode-fields/system3.ts`.

### ODE-22 — Stratonovich stochastic differential equation

**Problem family:** dX=b dt+σ∘dW

**Assumptions/data:** Smooth diffusion vector fields

**Acceptance oracle:** Correct drift conversion; manifold consistency

**Expansion route:** Stochastic midpoint integration

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/notation.ts`, `src/plugins/ode-fields/equation.ts`, `src/plugins/ode-fields/integrator.ts`, `src/plugins/ode-fields/implicit-trace.ts`, `src/plugins/ode-fields/system3.ts`.

### ODE-23 — Jump-diffusion ODE

**Problem family:** dX=b dt+σ dW+J dN

**Assumptions/data:** Poisson rate and jump law specified

**Acceptance oracle:** Resolve jump times and continuous evolution separately

**Expansion route:** Event-driven jump simulation

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/notation.ts`, `src/plugins/ode-fields/equation.ts`, `src/plugins/ode-fields/integrator.ts`, `src/plugins/ode-fields/implicit-trace.ts`, `src/plugins/ode-fields/system3.ts`.

### ODE-24 — Measure-driven impulsive equation

**Problem family:** dy=f(t,y)dt+g(t,y)dμ

**Assumptions/data:** Atomic plus continuous finite measure; jump convention specified

**Acceptance oracle:** Correct state jump map at atoms

**Expansion route:** Measure differential equations

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/notation.ts`, `src/plugins/ode-fields/equation.ts`, `src/plugins/ode-fields/integrator.ts`, `src/plugins/ode-fields/implicit-trace.ts`, `src/plugins/ode-fields/system3.ts`.

### ODE-25 — Volterra integro-differential IVP

**Problem family:** y′=f(t,y)+∫₀ᵗK(t,s)y(s)ds

**Assumptions/data:** Kernel weakly singular allowed

**Acceptance oracle:** Memory term and singular quadrature error controlled

**Expansion route:** Product integration with history

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/notation.ts`, `src/plugins/ode-fields/equation.ts`, `src/plugins/ode-fields/integrator.ts`, `src/plugins/ode-fields/implicit-trace.ts`, `src/plugins/ode-fields/system3.ts`.

### ODE-26 — Fredholm-coupled boundary ODE

**Problem family:** y″=f(x,y)+λ∫ₐᵇK(x,s)y(s)ds

**Assumptions/data:** Boundary values; Fredholm compatibility checked

**Acceptance oracle:** Solve global coupling, not causal history approximation

**Expansion route:** Collocation plus low-rank kernel

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/notation.ts`, `src/plugins/ode-fields/equation.ts`, `src/plugins/ode-fields/integrator.ts`, `src/plugins/ode-fields/implicit-trace.ts`, `src/plugins/ode-fields/system3.ts`.

### ODE-27 — Complex analytic ODE continuation

**Problem family:** dy/dz=f(z,y) along complex path

**Assumptions/data:** Analytic f; path avoids singularities

**Acceptance oracle:** Path/sheet tracking and monodromy awareness

**Expansion route:** Complex continuation

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/notation.ts`, `src/plugins/ode-fields/equation.ts`, `src/plugins/ode-fields/integrator.ts`, `src/plugins/ode-fields/implicit-trace.ts`, `src/plugins/ode-fields/system3.ts`.

### ODE-28 — Matrix Riccati evolution

**Problem family:** P′=AᵀP+PA−PBR⁻¹BᵀP+Q

**Assumptions/data:** Symmetric Q,R; R positive definite

**Acceptance oracle:** Symmetry preserved; blow-up distinguished from failure

**Expansion route:** Hamiltonian block linearization

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/notation.ts`, `src/plugins/ode-fields/equation.ts`, `src/plugins/ode-fields/integrator.ts`, `src/plugins/ode-fields/implicit-trace.ts`, `src/plugins/ode-fields/system3.ts`.

### ODE-29 — Time-dependent Schrödinger system

**Problem family:** iψ′=H(t)ψ

**Assumptions/data:** Hermitian H; normalized ψ₀

**Acceptance oracle:** Norm/unitarity error measured

**Expansion route:** Unitary Magnus propagation

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/notation.ts`, `src/plugins/ode-fields/equation.ts`, `src/plugins/ode-fields/integrator.ts`, `src/plugins/ode-fields/implicit-trace.ts`, `src/plugins/ode-fields/system3.ts`.

### ODE-30 — Hamiltonian long-time dynamics

**Problem family:** q′=∂H/∂p, p′=−∂H/∂q

**Assumptions/data:** Separable or implicit Hamiltonian specified

**Acceptance oracle:** Bound long-term energy error and preserve symplecticity

**Expansion route:** Symplectic splitting

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/notation.ts`, `src/plugins/ode-fields/equation.ts`, `src/plugins/ode-fields/integrator.ts`, `src/plugins/ode-fields/implicit-trace.ts`, `src/plugins/ode-fields/system3.ts`.

### ODE-31 — Lie-group evolution

**Problem family:** R′=RΩ(t), R∈SO(3)

**Assumptions/data:** Ω skew-symmetric; R₀ orthogonal

**Acceptance oracle:** RᵀR=I and det R=1 preserved

**Expansion route:** Lie-group exponential integrator

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/notation.ts`, `src/plugins/ode-fields/equation.ts`, `src/plugins/ode-fields/integrator.ts`, `src/plugins/ode-fields/implicit-trace.ts`, `src/plugins/ode-fields/system3.ts`.

### ODE-32 — Positive population/reaction dynamics

**Problem family:** y′=S r(y), y≥0

**Assumptions/data:** Nonnegative reaction rates; stoichiometry supplied

**Acceptance oracle:** Positivity and conserved linear totals verified

**Expansion route:** Positivity-preserving constrained stepping

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/notation.ts`, `src/plugins/ode-fields/equation.ts`, `src/plugins/ode-fields/integrator.ts`, `src/plugins/ode-fields/implicit-trace.ts`, `src/plugins/ode-fields/system3.ts`.

### ODE-33 — Singularly perturbed slow-fast ODE

**Problem family:** εx′=f(x,y), y′=g(x,y)

**Assumptions/data:** 0<ε≪1; initial layer possible

**Acceptance oracle:** Resolve initial layer and report ε-dependent error

**Expansion route:** Asymptotic-preserving implicit method

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/notation.ts`, `src/plugins/ode-fields/equation.ts`, `src/plugins/ode-fields/integrator.ts`, `src/plugins/ode-fields/implicit-trace.ts`, `src/plugins/ode-fields/system3.ts`.

### ODE-34 — Turning-point canard continuation

**Problem family:** εx′=y−x², y′=μ−x

**Assumptions/data:** ε small; μ parameter

**Acceptance oracle:** Follow repelling slow branch using BVP, not naive forward trace

**Expansion route:** Canard continuation

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/notation.ts`, `src/plugins/ode-fields/equation.ts`, `src/plugins/ode-fields/integrator.ts`, `src/plugins/ode-fields/implicit-trace.ts`, `src/plugins/ode-fields/system3.ts`.

### ODE-35 — Finite-time blow-up certification

**Problem family:** y′=a y^p, a>0,p>1,y₀>0

**Assumptions/data:** Initial time and state supplied

**Acceptance oracle:** Report exact blow-up time and stop reason

**Expansion route:** Comparison theorem and time compactification

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/notation.ts`, `src/plugins/ode-fields/equation.ts`, `src/plugins/ode-fields/integrator.ts`, `src/plugins/ode-fields/implicit-trace.ts`, `src/plugins/ode-fields/system3.ts`.

### ODE-36 — Nonunique delayed departure

**Problem family:** y′=abs(y)^α, y(0)=0

**Assumptions/data:** 0<α<1

**Acceptance oracle:** Parameterize equilibrium waiting-time family; do not assert uniqueness

**Expansion route:** Non-Lipschitz solution-family construction

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/notation.ts`, `src/plugins/ode-fields/equation.ts`, `src/plugins/ode-fields/integrator.ts`, `src/plugins/ode-fields/implicit-trace.ts`, `src/plugins/ode-fields/system3.ts`.

### ODE-37 — Singular solution envelope

**Problem family:** y=xy′+f(y′)

**Assumptions/data:** Smooth f; Clairaut-type equation

**Acceptance oracle:** Include envelope and ordinary one-parameter family

**Expansion route:** Discriminant/envelope elimination

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/notation.ts`, `src/plugins/ode-fields/equation.ts`, `src/plugins/ode-fields/integrator.ts`, `src/plugins/ode-fields/implicit-trace.ts`, `src/plugins/ode-fields/system3.ts`.

### ODE-38 — Complete implicit-ODE branch graph

**Problem family:** F(x,y,p)=0, p=y′ at singular branch mergers

**Assumptions/data:** Algebraic F; enumerate all local continuations

**Acceptance oracle:** Existing trace may stop correctly; new solver must enumerate ordinary, envelope and cusp branches with compatibility

**Expansion route:** Jet-space desingularization and branch graph

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/notation.ts`, `src/plugins/ode-fields/equation.ts`, `src/plugins/ode-fields/integrator.ts`, `src/plugins/ode-fields/implicit-trace.ts`, `src/plugins/ode-fields/system3.ts`.

### ODE-39 — Regular-singular endpoint ODE

**Problem family:** x²y″+xp(x)y′+q(x)y=0 near 0

**Assumptions/data:** Analytic p,q; selected endpoint branch

**Acceptance oracle:** Indicial roots and logarithmic resonance classified

**Expansion route:** Frobenius boundary initialization

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/notation.ts`, `src/plugins/ode-fields/equation.ts`, `src/plugins/ode-fields/integrator.ts`, `src/plugins/ode-fields/implicit-trace.ts`, `src/plugins/ode-fields/system3.ts`.

### ODE-40 — Irregular-singular Stokes ODE

**Problem family:** y″=Q(x)y with irregular singularity

**Assumptions/data:** Complex sector and normalization specified

**Acceptance oracle:** Sectorial solution and Stokes switching labeled

**Expansion route:** Asymptotic boundary matching

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/notation.ts`, `src/plugins/ode-fields/equation.ts`, `src/plugins/ode-fields/integrator.ts`, `src/plugins/ode-fields/implicit-trace.ts`, `src/plugins/ode-fields/system3.ts`.

### ODE-41 — Parameter sensitivity system

**Problem family:** S′=f*yS+f*θ

**Assumptions/data:** Initial sensitivity supplied

**Acceptance oracle:** Sensitivities integrated with same error policy as state

**Expansion route:** Augmented variational equations

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/notation.ts`, `src/plugins/ode-fields/equation.ts`, `src/plugins/ode-fields/integrator.ts`, `src/plugins/ode-fields/implicit-trace.ts`, `src/plugins/ode-fields/system3.ts`.

### ODE-42 — Floquet stability of periodic system

**Problem family:** y′=A(t)y, A(t+T)=A(t)

**Assumptions/data:** Known period; dimension arbitrary

**Acceptance oracle:** Monodromy eigenvalues with conditioning warnings

**Expansion route:** Fundamental-matrix propagation

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/notation.ts`, `src/plugins/ode-fields/equation.ts`, `src/plugins/ode-fields/integrator.ts`, `src/plugins/ode-fields/implicit-trace.ts`, `src/plugins/ode-fields/system3.ts`.

### ODE-43 — Validated Lyapunov spectrum

**Problem family:** All λ_j for nonlinear flow

**Assumptions/data:** Long-time averaging, transient and precision protocol given

**Acceptance oracle:** Spectrum uncertainty and sum/divergence check

**Expansion route:** Continuous QR with convergence study

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/notation.ts`, `src/plugins/ode-fields/equation.ts`, `src/plugins/ode-fields/integrator.ts`, `src/plugins/ode-fields/implicit-trace.ts`, `src/plugins/ode-fields/system3.ts`.

### ODE-44 — Bifurcation fold detection

**Problem family:** f(y,μ)=0 with rank-loss in f_y

**Assumptions/data:** Equilibrium branch and parameter range given

**Acceptance oracle:** Continue past turning point and classify nullspace

**Expansion route:** Pseudo-arclength augmented system

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/notation.ts`, `src/plugins/ode-fields/equation.ts`, `src/plugins/ode-fields/integrator.ts`, `src/plugins/ode-fields/implicit-trace.ts`, `src/plugins/ode-fields/system3.ts`.

### ODE-45 — Hopf bifurcation certification

**Problem family:** Equilibrium Jacobian has imaginary pair

**Assumptions/data:** Nondegeneracy and transversality checked

**Acceptance oracle:** Frequency, crossing and first Lyapunov coefficient

**Expansion route:** Normal-form continuation

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/notation.ts`, `src/plugins/ode-fields/equation.ts`, `src/plugins/ode-fields/integrator.ts`, `src/plugins/ode-fields/implicit-trace.ts`, `src/plugins/ode-fields/system3.ts`.

### ODE-46 — Inverse ODE parameter estimation

**Problem family:** Fit θ from observations of y′=f(t,y,θ)

**Assumptions/data:** Noise model, bounds and identifiability specified

**Acceptance oracle:** Residual, uncertainty and nonidentifiability reported

**Expansion route:** Adjoint least squares

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/notation.ts`, `src/plugins/ode-fields/equation.ts`, `src/plugins/ode-fields/integrator.ts`, `src/plugins/ode-fields/implicit-trace.ts`, `src/plugins/ode-fields/system3.ts`.

### ODE-47 — Optimal-control boundary system

**Problem family:** Minimize ∫L dt+Φ subject to y′=f(y,u)

**Assumptions/data:** Control constraints and endpoint data given

**Acceptance oracle:** KKT/Pontryagin residual and control saturation

**Expansion route:** Direct collocation

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/notation.ts`, `src/plugins/ode-fields/equation.ts`, `src/plugins/ode-fields/integrator.ts`, `src/plugins/ode-fields/implicit-trace.ts`, `src/plugins/ode-fields/system3.ts`.

### ODE-48 — Validated IVP enclosure

**Problem family:** Enclose all y(t) from interval initial data

**Assumptions/data:** Lipschitz RHS; compact finite interval

**Acceptance oracle:** Rigorous interval tube, not floating-point trace

**Expansion route:** Taylor models and interval Picard

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/notation.ts`, `src/plugins/ode-fields/equation.ts`, `src/plugins/ode-fields/integrator.ts`, `src/plugins/ode-fields/implicit-trace.ts`, `src/plugins/ode-fields/system3.ts`.

### ODE-49 — High-order scalar ODE beyond order four

**Problem family:** y^(m)=F(t,y,…,y^(m−1))

**Assumptions/data:** m≥5; m compatible initial values

**Acceptance oracle:** Correct state reduction and derivative-order notation

**Expansion route:** Arbitrary-order state compiler

**Evidence status:** row_interface_gap; see `src/plugins/ode-fields/notation.ts`, `src/plugins/ode-fields/equation.ts`, `src/plugins/ode-fields/integrator.ts`, `src/plugins/ode-fields/implicit-trace.ts`, `src/plugins/ode-fields/system3.ts`.

### ODE-50 — Arbitrary-dimension sparse ODE system

**Problem family:** y′=f(t,y), y∈ℝ^N with N≫3

**Assumptions/data:** Sparse dependencies; selected observables for plotting

**Acceptance oracle:** No 2D/3D state restriction; memory/time budgets explicit

**Expansion route:** Sparse Jacobian and Krylov implicit solver

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/notation.ts`, `src/plugins/ode-fields/equation.ts`, `src/plugins/ode-fields/integrator.ts`, `src/plugins/ode-fields/implicit-trace.ts`, `src/plugins/ode-fields/system3.ts`.

## PDEs

### PDE-01 — Incompressible Navier-Stokes on obstacle domain

**Problem family:** u_t+u·∇u=−∇p+νΔu, ∇·u=0

**Assumptions/data:** 2D bounded domain with hole; no-slip and initial divergence-free data

**Acceptance oracle:** Pressure constraint, mass and boundary residuals

**Expansion route:** Projection FEM/finite volume

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/pde.ts`, `src/plugins/ode-fields/shocks.ts`, `src/plugins/ode-fields/stiff.ts`.

### PDE-02 — Steady incompressible Stokes saddle system

**Problem family:** −νΔu+∇p=f, div u=0

**Assumptions/data:** Inf-sup stable spaces; pressure gauge fixed

**Acceptance oracle:** Velocity-pressure coupled residual and gauge uniqueness

**Expansion route:** Mixed finite elements

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/pde.ts`, `src/plugins/ode-fields/shocks.ts`, `src/plugins/ode-fields/stiff.ts`.

### PDE-03 — Darcy mixed flux system

**Problem family:** q=−K∇p, div q=f

**Assumptions/data:** Anisotropic positive tensor K; flux/pressure BC

**Acceptance oracle:** Local mass conservation and normal-flux continuity

**Expansion route:** Mixed H(div) formulation

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/pde.ts`, `src/plugins/ode-fields/shocks.ts`, `src/plugins/ode-fields/stiff.ts`.

### PDE-04 — Maxwell curl-conforming evolution

**Problem family:** εE_t=curl H−J, μH_t=−curl E

**Assumptions/data:** 3D vector fields; divergence constraints and PEC boundary

**Acceptance oracle:** Preserve divergence and tangential boundary conditions

**Expansion route:** Yee/Nédélec discretization

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/pde.ts`, `src/plugins/ode-fields/shocks.ts`, `src/plugins/ode-fields/stiff.ts`.

### PDE-05 — MHD divergence-constrained flow

**Problem family:** Fluid conservation coupled to induction equation

**Assumptions/data:** div B=0; consistent boundary flux

**Acceptance oracle:** No spurious magnetic monopoles; energy balance

**Expansion route:** Constrained transport

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/pde.ts`, `src/plugins/ode-fields/shocks.ts`, `src/plugins/ode-fields/stiff.ts`.

### PDE-06 — Elasticity vector displacement

**Problem family:** ρu_tt=div(C:ε(u))+f

**Assumptions/data:** Tensor C positive on symmetric strain; curved 3D domain

**Acceptance oracle:** Rigid-body modes and traction conditions handled

**Expansion route:** Vector FEM

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/pde.ts`, `src/plugins/ode-fields/shocks.ts`, `src/plugins/ode-fields/stiff.ts`.

### PDE-07 — Nearly incompressible elasticity

**Problem family:** −div(2με(u))+∇p=f, div u+p/λ=0

**Assumptions/data:** λ≫μ; displacement/traction BC

**Acceptance oracle:** Avoid volumetric locking

**Expansion route:** Mixed displacement-pressure method

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/pde.ts`, `src/plugins/ode-fields/shocks.ts`, `src/plugins/ode-fields/stiff.ts`.

### PDE-08 — Piezoelectric coupled PDE

**Problem family:** div σ=0, div D=0 with electroelastic coupling

**Assumptions/data:** Material tensors and electric/mechanical BC supplied

**Acceptance oracle:** Coupled reciprocity and charge conservation

**Expansion route:** Mixed multiphysics FEM

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/pde.ts`, `src/plugins/ode-fields/shocks.ts`, `src/plugins/ode-fields/stiff.ts`.

### PDE-09 — Thermoelasticity with feedback

**Problem family:** ρu_tt=div σ(T,u), T_t=κΔT+coupling

**Assumptions/data:** Material constants thermodynamically consistent

**Acceptance oracle:** Energy transfer between heat and deformation

**Expansion route:** Coupled implicit stepping

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/pde.ts`, `src/plugins/ode-fields/shocks.ts`, `src/plugins/ode-fields/stiff.ts`.

### PDE-10 — Nonlinear shell on curved midsurface

**Problem family:** Surface displacement equilibrium with bending

**Assumptions/data:** Metric and curvature prescribed

**Acceptance oracle:** Geometry-aware membrane/bending residual

**Expansion route:** Shell FEM

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/pde.ts`, `src/plugins/ode-fields/shocks.ts`, `src/plugins/ode-fields/stiff.ts`.

### PDE-11 — Biharmonic plate on irregular domain

**Problem family:** Δ²u=f

**Assumptions/data:** Clamped or simply supported BC; nonrectangular domain

**Acceptance oracle:** Both required boundary conditions enforced

**Expansion route:** Mixed biharmonic formulation

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/pde.ts`, `src/plugins/ode-fields/shocks.ts`, `src/plugins/ode-fields/stiff.ts`.

### PDE-12 — Cahn-Hilliard on curved domain

**Problem family:** u_t=Δ(−ε²Δu+F′(u))

**Assumptions/data:** No-flux BC; 2D/3D nonrectangular domain

**Acceptance oracle:** Mass conserved and free energy decreases

**Expansion route:** Mixed energy-stable FEM

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/pde.ts`, `src/plugins/ode-fields/shocks.ts`, `src/plugins/ode-fields/stiff.ts`.

### PDE-13 — Surface reaction-diffusion

**Problem family:** u*t=DΔ*Γu+f(u)

**Assumptions/data:** Closed triangulated surface Γ

**Acceptance oracle:** Laplace-Beltrami geometry and surface mass

**Expansion route:** Surface FEM

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/pde.ts`, `src/plugins/ode-fields/shocks.ts`, `src/plugins/ode-fields/stiff.ts`.

### PDE-14 — Evolving-surface transport

**Problem family:** Material u*t+u div*Γv=DΔ_Γu

**Assumptions/data:** Moving surface velocity given

**Acceptance oracle:** Geometric conservation law under mesh motion

**Expansion route:** Evolving surface FEM

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/pde.ts`, `src/plugins/ode-fields/shocks.ts`, `src/plugins/ode-fields/stiff.ts`.

### PDE-15 — Laplace-Beltrami eigenproblem

**Problem family:** −Δ_Γφ=λφ

**Assumptions/data:** Compact surface with metric; normalization specified

**Acceptance oracle:** Zero mode and geometric multiplicities

**Expansion route:** Surface spectral solve

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/pde.ts`, `src/plugins/ode-fields/shocks.ts`, `src/plugins/ode-fields/stiff.ts`.

### PDE-16 — Fractional-space diffusion

**Problem family:** u_t=−(−Δ)^s u

**Assumptions/data:** 0<s<1; exterior values, not merely boundary trace

**Acceptance oracle:** Specify spectral versus restricted operator

**Expansion route:** Nonlocal discretization

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/pde.ts`, `src/plugins/ode-fields/shocks.ts`, `src/plugins/ode-fields/stiff.ts`.

### PDE-17 — Fractional-time diffusion

**Problem family:** D_C^αu=κΔu

**Assumptions/data:** 0<α<1; initial field and spatial BC

**Acceptance oracle:** Startup singularity and full temporal memory

**Expansion route:** Convolution quadrature PDE

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/pde.ts`, `src/plugins/ode-fields/shocks.ts`, `src/plugins/ode-fields/stiff.ts`.

### PDE-18 — Space-time fractional transport

**Problem family:** D_t^αu+v·∇u=−κ(−Δ)^s u

**Assumptions/data:** Both operator definitions and exterior data supplied

**Acceptance oracle:** Separate memory and nonlocal-space errors

**Expansion route:** Coupled nonlocal solver

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/pde.ts`, `src/plugins/ode-fields/shocks.ts`, `src/plugins/ode-fields/stiff.ts`.

### PDE-19 — Variable-order anomalous diffusion

**Problem family:** D_t^{α(x,t)}u=div(K∇u)

**Assumptions/data:** Order convention, bounds and initial field given

**Acceptance oracle:** No constant-order FFT shortcut

**Expansion route:** Variable-order history discretization

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/pde.ts`, `src/plugins/ode-fields/shocks.ts`, `src/plugins/ode-fields/stiff.ts`.

### PDE-20 — Nonlocal peridynamic elasticity

**Problem family:** ρu*tt(x)=∫*Ω C(x,y)(u(y)−u(x))dy+f

**Assumptions/data:** Horizon and volume constraints supplied

**Acceptance oracle:** Momentum balance and local-limit convergence

**Expansion route:** Horizon-aware integral discretization

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/pde.ts`, `src/plugins/ode-fields/shocks.ts`, `src/plugins/ode-fields/stiff.ts`.

### PDE-21 — Boltzmann kinetic equation

**Problem family:** f_t+v·∇_x f=Q(f,f)

**Assumptions/data:** Phase space x,v; collision law supplied

**Acceptance oracle:** Mass, momentum, energy and positivity

**Expansion route:** Discrete velocity collision solver

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/pde.ts`, `src/plugins/ode-fields/shocks.ts`, `src/plugins/ode-fields/stiff.ts`.

### PDE-22 — Vlasov-Poisson phase-space dynamics

**Problem family:** f_t+v·∇_x f−∇φ·∇_v f=0, −Δφ=ρ−ρ₀

**Assumptions/data:** Phase-space and neutrality data given

**Acceptance oracle:** Charge conservation and field self-consistency

**Expansion route:** Semi-Lagrangian plus Poisson solve

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/pde.ts`, `src/plugins/ode-fields/shocks.ts`, `src/plugins/ode-fields/stiff.ts`.

### PDE-23 — Vlasov-Maxwell dynamics

**Problem family:** Kinetic f coupled to E,B

**Assumptions/data:** Charge-compatible initial data

**Acceptance oracle:** Gauss law and particle-field energy

**Expansion route:** Charge-conserving kinetic discretization

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/pde.ts`, `src/plugins/ode-fields/shocks.ts`, `src/plugins/ode-fields/stiff.ts`.

### PDE-24 — Radiative transfer in angle

**Problem family:** I_t+ω·∇I+σI=∫k(ω,ω′)I(ω′)dω′+S

**Assumptions/data:** Spatial and angular BC; positive scattering kernel

**Acceptance oracle:** Angular quadrature and particle balance

**Expansion route:** Discrete ordinates

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/pde.ts`, `src/plugins/ode-fields/shocks.ts`, `src/plugins/ode-fields/stiff.ts`.

### PDE-25 — Fokker-Planck on configuration space

**Problem family:** ρ_t=−div(bρ)+div(D∇ρ)

**Assumptions/data:** Positive-semidefinite diffusion; probability BC

**Acceptance oracle:** Nonnegative density with unit mass

**Expansion route:** Conservative positivity-preserving discretization

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/pde.ts`, `src/plugins/ode-fields/shocks.ts`, `src/plugins/ode-fields/stiff.ts`.

### PDE-26 — Schrödinger-Poisson self-consistency

**Problem family:** iψ_t=−Δψ+φψ, −Δφ=abs(ψ)²−ρ₀

**Assumptions/data:** Complex ψ; gauge and spatial BC fixed

**Acceptance oracle:** Norm conservation and coupled energy

**Expansion route:** Split-step plus elliptic solve

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/pde.ts`, `src/plugins/ode-fields/shocks.ts`, `src/plugins/ode-fields/stiff.ts`.

### PDE-27 — Gross-Pitaevskii vortex dynamics

**Problem family:** iψ_t=(−Δ+V+g abs(ψ)²−ΩL_z)ψ

**Assumptions/data:** Complex 2D/3D field; trapping and BC given

**Acceptance oracle:** Phase winding, norm and vortex core resolution

**Expansion route:** Gauge-aware complex split-step

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/pde.ts`, `src/plugins/ode-fields/shocks.ts`, `src/plugins/ode-fields/stiff.ts`.

### PDE-28 — Dirac spinor evolution

**Problem family:** i∂_tψ=(−iα·∇+mβ+V)ψ

**Assumptions/data:** Spinor dimension and Clifford matrices specified

**Acceptance oracle:** Spinor structure and probability conservation

**Expansion route:** Staggered/unitary spinor method

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/pde.ts`, `src/plugins/ode-fields/shocks.ts`, `src/plugins/ode-fields/stiff.ts`.

### PDE-29 — Gauge-covariant diffusion

**Problem family:** u_t=(∇−iA)²u

**Assumptions/data:** Complex field; gauge-related data supplied

**Acceptance oracle:** Gauge covariance verified under A→A+∇χ

**Expansion route:** Link-variable discretization

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/pde.ts`, `src/plugins/ode-fields/shocks.ts`, `src/plugins/ode-fields/stiff.ts`.

### PDE-30 — Yang-Mills classical field evolution

**Problem family:** D_μF^{μν}=0

**Assumptions/data:** Non-Abelian gauge group; Gauss constraint initialized

**Acceptance oracle:** Gauge constraint and group-valued variables preserved

**Expansion route:** Lattice gauge evolution

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/pde.ts`, `src/plugins/ode-fields/shocks.ts`, `src/plugins/ode-fields/stiff.ts`.

### PDE-31 — Hamilton-Jacobi viscosity solution

**Problem family:** u_t+H(∇u)=0 with nonsmooth data

**Assumptions/data:** Convex Hamiltonian; state-constraint boundary specified

**Acceptance oracle:** Viscosity/entropy selection after characteristic crossing

**Expansion route:** Monotone Godunov level-set scheme

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/pde.ts`, `src/plugins/ode-fields/shocks.ts`, `src/plugins/ode-fields/stiff.ts`.

### PDE-32 — Static anisotropic eikonal

**Problem family:** sqrt(∇TᵀM(x)∇T)=1

**Assumptions/data:** Positive-definite M; source set supplied

**Acceptance oracle:** Causal viscosity solution on irregular domain

**Expansion route:** Ordered upwind method

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/pde.ts`, `src/plugins/ode-fields/shocks.ts`, `src/plugins/ode-fields/stiff.ts`.

### PDE-33 — Obstacle variational inequality

**Problem family:** min(−Δu−f,u−ψ)=0

**Assumptions/data:** Dirichlet BC; obstacle compatible

**Acceptance oracle:** Complementarity and contact region identified

**Expansion route:** Primal-dual active set

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/pde.ts`, `src/plugins/ode-fields/shocks.ts`, `src/plugins/ode-fields/stiff.ts`.

### PDE-34 — American-option free boundary

**Problem family:** max(V_t+LV−rV,payoff−V)=0

**Assumptions/data:** Terminal payoff; financial parameters mathematical only

**Acceptance oracle:** Early-exercise region and inequality residual

**Expansion route:** Backward complementarity solver

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/pde.ts`, `src/plugins/ode-fields/shocks.ts`, `src/plugins/ode-fields/stiff.ts`.

### PDE-35 — Stefan moving-phase boundary

**Problem family:** T_t=κΔT with latent-heat interface law

**Assumptions/data:** Two-phase initial geometry; interface temperature fixed

**Acceptance oracle:** Interface speed matches heat-flux jump

**Expansion route:** Enthalpy/front tracking

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/pde.ts`, `src/plugins/ode-fields/shocks.ts`, `src/plugins/ode-fields/stiff.ts`.

### PDE-36 — Hele-Shaw free boundary

**Problem family:** Δp=0 inside fluid, V_n=−∂_np

**Assumptions/data:** Surface-tension and injection data supplied

**Acceptance oracle:** Moving topology and volume balance

**Expansion route:** Boundary integral/front tracking

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/pde.ts`, `src/plugins/ode-fields/shocks.ts`, `src/plugins/ode-fields/stiff.ts`.

### PDE-37 — Muskat porous-medium interface

**Problem family:** Interface velocity from two-fluid Darcy flow

**Assumptions/data:** Density contrast and boundary geometry supplied

**Acceptance oracle:** Correct stable/unstable regime and interface continuation

**Expansion route:** Nonlocal interface integral equation

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/pde.ts`, `src/plugins/ode-fields/shocks.ts`, `src/plugins/ode-fields/stiff.ts`.

### PDE-38 — Mean-curvature flow

**Problem family:** V_n=−H

**Assumptions/data:** Smooth initial hypersurface; singularity policy supplied

**Acceptance oracle:** Area decrease and topology handling

**Expansion route:** Level-set curvature scheme

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/pde.ts`, `src/plugins/ode-fields/shocks.ts`, `src/plugins/ode-fields/stiff.ts`.

### PDE-39 — Willmore flow

**Problem family:** V*n=−Δ*ΓH−H(abs(A)²−H²/2)

**Assumptions/data:** Closed smooth surface; curvature convention fixed

**Acceptance oracle:** Bending-energy decrease and fourth-order stability

**Expansion route:** Parametric surface FEM

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/pde.ts`, `src/plugins/ode-fields/shocks.ts`, `src/plugins/ode-fields/stiff.ts`.

### PDE-40 — Ricci flow on a surface

**Problem family:** ∂_tg=−2Kg

**Assumptions/data:** Positive metric; normalization choice given

**Acceptance oracle:** Evolve metric, not a scalar Cartesian heatmap

**Expansion route:** Discrete conformal geometry

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/pde.ts`, `src/plugins/ode-fields/shocks.ts`, `src/plugins/ode-fields/stiff.ts`.

### PDE-41 — Monge-Ampère convex solution

**Problem family:** det D²u=f>0

**Assumptions/data:** Convex domain; admissible boundary data

**Acceptance oracle:** Convex branch selected; determinant alone insufficient

**Expansion route:** Monotone wide-stencil method

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/pde.ts`, `src/plugins/ode-fields/shocks.ts`, `src/plugins/ode-fields/stiff.ts`.

### PDE-42 — Fully nonlinear Bellman equation

**Problem family:** sup_a{−tr(A_aD²u)+b_a·∇u+c_au−f_a}=0

**Assumptions/data:** Uniform ellipticity and boundary conditions

**Acceptance oracle:** Control policy and viscosity consistency

**Expansion route:** Policy iteration

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/pde.ts`, `src/plugins/ode-fields/shocks.ts`, `src/plugins/ode-fields/stiff.ts`.

### PDE-43 — Isaacs minimax PDE

**Problem family:** inf*a sup_b L*{a,b}u=0

**Assumptions/data:** Game controls and boundary/terminal data fixed

**Acceptance oracle:** Minimax order preserved; saddle residual

**Expansion route:** Monotone game-policy solve

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/pde.ts`, `src/plugins/ode-fields/shocks.ts`, `src/plugins/ode-fields/stiff.ts`.

### PDE-44 — Mixed-type transonic PDE

**Problem family:** y u_xx+u_yy=0 on mixed-sign y domain

**Assumptions/data:** Tricomi-compatible boundary data

**Acceptance oracle:** Treat elliptic/hyperbolic regions separately

**Expansion route:** Mixed-type domain decomposition

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/pde.ts`, `src/plugins/ode-fields/shocks.ts`, `src/plugins/ode-fields/stiff.ts`.

### PDE-45 — Time-space mixed leading derivative

**Problem family:** u_xt=f(x,t,u,u_x,u_t)

**Assumptions/data:** Data along intersecting characteristic curves

**Acceptance oracle:** Compatibility at intersection; no invented ordinary IVP

**Expansion route:** Goursat integral formulation

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/pde.ts`, `src/plugins/ode-fields/shocks.ts`, `src/plugins/ode-fields/stiff.ts`.

### PDE-46 — Multi-time ultrahyperbolic equation

**Problem family:** u_xx+u_yy−u_tt−u_ss=0

**Assumptions/data:** Admissible nonstandard data; well-posedness constraints stated

**Acceptance oracle:** Flag ill-posed ordinary Cauchy specification

**Expansion route:** Fourier admissibility analysis

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/pde.ts`, `src/plugins/ode-fields/shocks.ts`, `src/plugins/ode-fields/stiff.ts`.

### PDE-47 — Stochastic heat equation

**Problem family:** du=κΔu dt+σ(u)dW

**Assumptions/data:** Noise covariance, dimension and interpretation supplied

**Acceptance oracle:** Random-field law and mesh-dependent noise scaling

**Expansion route:** Stochastic Galerkin stepping

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/pde.ts`, `src/plugins/ode-fields/shocks.ts`, `src/plugins/ode-fields/stiff.ts`.

### PDE-48 — Stochastic conservation law

**Problem family:** du+div F(u)dt=σ(u)dW

**Assumptions/data:** Entropy notion and noise law specified

**Acceptance oracle:** Entropy inequality with stochastic correction

**Expansion route:** Stochastic finite volume

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/pde.ts`, `src/plugins/ode-fields/shocks.ts`, `src/plugins/ode-fields/stiff.ts`.

### PDE-49 — PDE-constrained inverse coefficient problem

**Problem family:** Infer K(x) from div(K∇u)=f observations

**Assumptions/data:** Positive K; regularization and data error specified

**Acceptance oracle:** Identifiability, adjoint gradient and uncertainty

**Expansion route:** Regularized PDE optimization

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/pde.ts`, `src/plugins/ode-fields/shocks.ts`, `src/plugins/ode-fields/stiff.ts`.

### PDE-50 — Validated PDE enclosure

**Problem family:** Enclose u for reaction-diffusion with interval data

**Assumptions/data:** Well-posed dissipative PDE; finite time

**Acceptance oracle:** Rigorous spatial truncation and time error bounds

**Expansion route:** Interval semigroup/Taylor bounds

**Evidence status:** source_scoped_generalization_target; see `src/plugins/ode-fields/pde.ts`, `src/plugins/ode-fields/shocks.ts`, `src/plugins/ode-fields/stiff.ts`.

## Vectors

### VEC-01 — Arbitrary-dimensional vector expressions

**Problem family:** v⃗,w⃗∈ℝ^n, n≥4; evaluate dot products and linear combinations

**Assumptions/data:** Dimension is symbolic or chosen finite n

**Acceptance oracle:** Dimension checks; algebra works even without direct nD drawing

**Expansion route:** Dimension-generic typed vector IR

**Evidence status:** row_interface_gap; see `src/plugins/vector-rows/syntax.ts`, `src/plugins/vector-rows/calculus.ts`, `src/plugins/vector-rows/symbolic.ts`.

### VEC-02 — Complex Hermitian inner product

**Problem family:** ⟨v⃗,w⃗⟩=Σconj(v_j)w_j

**Assumptions/data:** Complex vectors; convention linear in second slot

**Acceptance oracle:** Conjugate symmetry and positive norm

**Expansion route:** Complex vector scalar types

**Evidence status:** source_scoped_generalization_target; see `src/plugins/vector-rows/syntax.ts`, `src/plugins/vector-rows/calculus.ts`, `src/plugins/vector-rows/symbolic.ts`.

### VEC-03 — Indefinite Lorentz inner product

**Problem family:** g(v⃗,w⃗)=−v₀w₀+Σ\_{j=1}³v_jw_j

**Assumptions/data:** Signature and time orientation supplied

**Acceptance oracle:** Classify timelike, null and spacelike vectors

**Expansion route:** Metric-aware vector algebra

**Evidence status:** source_scoped_generalization_target; see `src/plugins/vector-rows/syntax.ts`, `src/plugins/vector-rows/calculus.ts`, `src/plugins/vector-rows/symbolic.ts`.

### VEC-04 — Weighted inner-product projection

**Problem family:** Project v⃗ onto span columns of U under SPD metric G

**Assumptions/data:** U may be rank deficient

**Acceptance oracle:** Projection residual G-orthogonal to span

**Expansion route:** Metric QR/SVD

**Evidence status:** source_scoped_generalization_target; see `src/plugins/vector-rows/syntax.ts`, `src/plugins/vector-rows/calculus.ts`, `src/plugins/vector-rows/symbolic.ts`.

### VEC-05 — Oblique projection between subspaces

**Problem family:** Project onto U along V

**Assumptions/data:** Direct-sum condition or failure detected

**Acceptance oracle:** P²=P; image U and kernel V

**Expansion route:** Subspace decomposition

**Evidence status:** source_scoped_generalization_target; see `src/plugins/vector-rows/syntax.ts`, `src/plugins/vector-rows/calculus.ts`, `src/plugins/vector-rows/symbolic.ts`.

### VEC-06 — Exterior wedge product

**Problem family:** v₁∧…∧v_k in ℝ^n

**Assumptions/data:** k≤n; oriented basis supplied

**Acceptance oracle:** Antisymmetry and zero for dependent vectors

**Expansion route:** Exterior-algebra coefficient representation

**Evidence status:** source_scoped_generalization_target; see `src/plugins/vector-rows/syntax.ts`, `src/plugins/vector-rows/calculus.ts`, `src/plugins/vector-rows/symbolic.ts`.

### VEC-07 — Hodge dual

**Problem family:** ⋆ω for a k-form in dimension n

**Assumptions/data:** Metric and orientation supplied

**Acceptance oracle:** Correct signature-dependent ⋆⋆ sign

**Expansion route:** Metric exterior algebra

**Evidence status:** source_scoped_generalization_target; see `src/plugins/vector-rows/syntax.ts`, `src/plugins/vector-rows/calculus.ts`, `src/plugins/vector-rows/symbolic.ts`.

### VEC-08 — Interior contraction

**Problem family:** ι_vω

**Assumptions/data:** Vector and k-form in same chart

**Acceptance oracle:** Graded product rule and degree reduction

**Expansion route:** Exterior contraction

**Evidence status:** source_scoped_generalization_target; see `src/plugins/vector-rows/syntax.ts`, `src/plugins/vector-rows/calculus.ts`, `src/plugins/vector-rows/symbolic.ts`.

### VEC-09 — Geometric Clifford product

**Problem family:** vw=v⃗·w⃗+v⃗∧w⃗

**Assumptions/data:** Metric signature given; multivectors allowed

**Acceptance oracle:** Noncommutative associative multiplication

**Expansion route:** Clifford algebra engine

**Evidence status:** source_scoped_generalization_target; see `src/plugins/vector-rows/syntax.ts`, `src/plugins/vector-rows/calculus.ts`, `src/plugins/vector-rows/symbolic.ts`.

### VEC-10 — Rotor action

**Problem family:** v⃗′=R v⃗ R̃

**Assumptions/data:** Even unit multivector; chosen signature

**Acceptance oracle:** Norm-preserving rotation with double-cover sign

**Expansion route:** Geometric-algebra rotors

**Evidence status:** source_scoped_generalization_target; see `src/plugins/vector-rows/syntax.ts`, `src/plugins/vector-rows/calculus.ts`, `src/plugins/vector-rows/symbolic.ts`.

### VEC-11 — Quaternion spatial rotation

**Problem family:** v⃗′=q v⃗ q⁻¹

**Assumptions/data:** Unit quaternion; vector as pure quaternion

**Acceptance oracle:** Composition order and q↔−q equivalence

**Expansion route:** Quaternion algebra

**Evidence status:** source_scoped_generalization_target; see `src/plugins/vector-rows/syntax.ts`, `src/plugins/vector-rows/calculus.ts`, `src/plugins/vector-rows/symbolic.ts`.

### VEC-12 — Dual-quaternion rigid motion

**Problem family:** Transform point by normalized dual quaternion

**Assumptions/data:** Unit/Study constraints enforced

**Acceptance oracle:** Rotation and translation compose correctly

**Expansion route:** Dual-quaternion geometry

**Evidence status:** source_scoped_generalization_target; see `src/plugins/vector-rows/syntax.ts`, `src/plugins/vector-rows/calculus.ts`, `src/plugins/vector-rows/symbolic.ts`.

### VEC-13 — Spherical vector basis conversion

**Problem family:** v⃗=v*r e_r+v*θ e*θ+v*φ e_φ

**Assumptions/data:** Polar-angle convention stated; chart singularities marked

**Acceptance oracle:** Basis vectors vary with position; round-trip conversion

**Expansion route:** Moving orthonormal frame

**Evidence status:** source_scoped_generalization_target; see `src/plugins/vector-rows/syntax.ts`, `src/plugins/vector-rows/calculus.ts`, `src/plugins/vector-rows/symbolic.ts`.

### VEC-14 — Cylindrical vector basis conversion

**Problem family:** v*r e_r+v*φ e_φ+v_z e_z

**Assumptions/data:** r>0; axis handled separately

**Acceptance oracle:** Correct azimuthal orientation and singular-axis policy

**Expansion route:** Coordinate-frame transformation

**Evidence status:** source_scoped_generalization_target; see `src/plugins/vector-rows/syntax.ts`, `src/plugins/vector-rows/calculus.ts`, `src/plugins/vector-rows/symbolic.ts`.

### VEC-15 — Nonorthogonal basis components

**Problem family:** v⃗=Σv^i e_i with oblique e_i

**Assumptions/data:** Independent basis; Gram matrix available

**Acceptance oracle:** Covariant and contravariant components distinguished

**Expansion route:** Dual-basis construction

**Evidence status:** source_scoped_generalization_target; see `src/plugins/vector-rows/syntax.ts`, `src/plugins/vector-rows/calculus.ts`, `src/plugins/vector-rows/symbolic.ts`.

### VEC-16 — Gradient in arbitrary metric

**Problem family:** grad_g f=g⁻¹df

**Assumptions/data:** Chart and smooth nondegenerate metric supplied

**Acceptance oracle:** Coordinate-invariant direction and metric norm

**Expansion route:** Riemannian musical isomorphisms

**Evidence status:** source_scoped_generalization_target; see `src/plugins/vector-rows/syntax.ts`, `src/plugins/vector-rows/calculus.ts`, `src/plugins/vector-rows/symbolic.ts`.

### VEC-17 — Divergence with volume form

**Problem family:** div_g v⃗=(sqrt(abs(det g)))⁻¹∂_i(sqrt(abs(det g))v⃗^i)

**Assumptions/data:** Smooth metric and vector components

**Acceptance oracle:** Recover spherical divergence without Cartesian assumption

**Expansion route:** Volume-form divergence

**Evidence status:** source_scoped_generalization_target; see `src/plugins/vector-rows/syntax.ts`, `src/plugins/vector-rows/calculus.ts`, `src/plugins/vector-rows/symbolic.ts`.

### VEC-18 — Curl on oriented Riemannian 3-manifold

**Problem family:** curl_g v⃗=(⋆d v⃗♭)♯

**Assumptions/data:** Three dimensions; metric orientation supplied

**Acceptance oracle:** Basis/metric factors and orientation sign

**Expansion route:** Exterior-form curl

**Evidence status:** source_scoped_generalization_target; see `src/plugins/vector-rows/syntax.ts`, `src/plugins/vector-rows/calculus.ts`, `src/plugins/vector-rows/symbolic.ts`.

### VEC-19 — Vector Laplacian convention

**Problem family:** Compare rough and Hodge Laplacians on v⃗

**Assumptions/data:** Curved manifold; sign convention explicit

**Acceptance oracle:** Curvature term distinguished by Weitzenböck identity

**Expansion route:** Connection versus Hodge operator

**Evidence status:** source_scoped_generalization_target; see `src/plugins/vector-rows/syntax.ts`, `src/plugins/vector-rows/calculus.ts`, `src/plugins/vector-rows/symbolic.ts`.

### VEC-20 — Parallel transport

**Problem family:** ∇\_{γ′}v⃗=0 along γ

**Assumptions/data:** Metric/connection and starting vector supplied

**Acceptance oracle:** Metric norm preserved; transport depends on path

**Expansion route:** Connection transport ODE

**Evidence status:** source_scoped_generalization_target; see `src/plugins/vector-rows/syntax.ts`, `src/plugins/vector-rows/calculus.ts`, `src/plugins/vector-rows/symbolic.ts`.

### VEC-21 — Holonomy around closed loop

**Problem family:** Transport a tangent vector around γ

**Assumptions/data:** Curved surface and loop orientation given

**Acceptance oracle:** Return net rotation and curvature comparison

**Expansion route:** Loop transport and curvature integration

**Evidence status:** source_scoped_generalization_target; see `src/plugins/vector-rows/syntax.ts`, `src/plugins/vector-rows/calculus.ts`, `src/plugins/vector-rows/symbolic.ts`.

### VEC-22 — Geodesic exponential map

**Problem family:** Exp_p(v⃗)

**Assumptions/data:** Complete neighborhood or cut-locus policy

**Acceptance oracle:** Initial geodesic matches p,v⃗; injectivity limits marked

**Expansion route:** Geodesic shooting

**Evidence status:** source_scoped_generalization_target; see `src/plugins/vector-rows/syntax.ts`, `src/plugins/vector-rows/calculus.ts`, `src/plugins/vector-rows/symbolic.ts`.

### VEC-23 — Geodesic logarithm map

**Problem family:** Log_p(q)

**Assumptions/data:** Possible multiple geodesics/cut locus

**Acceptance oracle:** Return branch or set with ambiguity warning

**Expansion route:** Geodesic boundary-value solve

**Evidence status:** source_scoped_generalization_target; see `src/plugins/vector-rows/syntax.ts`, `src/plugins/vector-rows/calculus.ts`, `src/plugins/vector-rows/symbolic.ts`.

### VEC-24 — Frenet frame degeneracy

**Problem family:** T,N,B and torsion of γ(s)

**Assumptions/data:** Regular curve; curvature may vanish

**Acceptance oracle:** Do not divide by zero curvature

**Expansion route:** Frame switching at inflections

**Evidence status:** source_scoped_generalization_target; see `src/plugins/vector-rows/syntax.ts`, `src/plugins/vector-rows/calculus.ts`, `src/plugins/vector-rows/symbolic.ts`.

### VEC-25 — Bishop rotation-minimizing frame

**Problem family:** Frame along a regular spatial curve

**Assumptions/data:** Tangent nonzero; initial normal supplied

**Acceptance oracle:** No artificial twist through zero curvature

**Expansion route:** Parallel normal-frame transport

**Evidence status:** source_scoped_generalization_target; see `src/plugins/vector-rows/syntax.ts`, `src/plugins/vector-rows/calculus.ts`, `src/plugins/vector-rows/symbolic.ts`.

### VEC-26 — Vector-field pushforward

**Problem family:** Φ\_\*v⃗=DΦ v⃗ under nonlinear Φ

**Assumptions/data:** Local diffeomorphism with domains specified

**Acceptance oracle:** Evaluate field at inverse-mapped location

**Expansion route:** Tangent-map coordinate transform

**Evidence status:** source_scoped_generalization_target; see `src/plugins/vector-rows/syntax.ts`, `src/plugins/vector-rows/calculus.ts`, `src/plugins/vector-rows/symbolic.ts`.

### VEC-27 — Covector pullback

**Problem family:** Φ\*α=α∘DΦ

**Assumptions/data:** Map need not be invertible

**Acceptance oracle:** Correct transpose action and domain

**Expansion route:** Cotangent pullback

**Evidence status:** source_scoped_generalization_target; see `src/plugins/vector-rows/syntax.ts`, `src/plugins/vector-rows/calculus.ts`, `src/plugins/vector-rows/symbolic.ts`.

### VEC-28 — Tangent vector projection to constraint manifold

**Problem family:** Project v⃗ to ker Dh(x)

**Assumptions/data:** Regular constraints h=0

**Acceptance oracle:** Dh v_tan=0 and least-distance property

**Expansion route:** Constraint QR projector

**Evidence status:** source_scoped_generalization_target; see `src/plugins/vector-rows/syntax.ts`, `src/plugins/vector-rows/calculus.ts`, `src/plugins/vector-rows/symbolic.ts`.

### VEC-29 — Manifold retraction

**Problem family:** Retract tangent step v⃗ onto sphere/Stiefel manifold

**Assumptions/data:** Chosen retraction and domain supplied

**Acceptance oracle:** Constraint exactly restored with local first-order agreement

**Expansion route:** Normalization or polar retraction

**Evidence status:** source_scoped_generalization_target; see `src/plugins/vector-rows/syntax.ts`, `src/plugins/vector-rows/calculus.ts`, `src/plugins/vector-rows/symbolic.ts`.

### VEC-30 — Vector-field Helmholtz decomposition

**Problem family:** F=grad φ+curl A+H

**Assumptions/data:** Bounded domain with specified BC and topology

**Acceptance oracle:** Gauge fixed; harmonic component retained

**Expansion route:** Hodge decomposition

**Evidence status:** source_scoped_generalization_target; see `src/plugins/vector-rows/syntax.ts`, `src/plugins/vector-rows/calculus.ts`, `src/plugins/vector-rows/symbolic.ts`.

### VEC-31 — Conservative field with holes

**Problem family:** Find potential for F on multiply connected Ω

**Assumptions/data:** Curl-free field; loop generators supplied

**Acceptance oracle:** Check all periods before asserting global potential

**Expansion route:** Cohomology obstruction test

**Evidence status:** source_scoped_generalization_target; see `src/plugins/vector-rows/syntax.ts`, `src/plugins/vector-rows/calculus.ts`, `src/plugins/vector-rows/symbolic.ts`.

### VEC-32 — Divergence-free vector potential

**Problem family:** Find A with curl A=F

**Assumptions/data:** Domain topology and gauge supplied

**Acceptance oracle:** Flux obstructions and gauge nonuniqueness stated

**Expansion route:** Vector Poisson plus topology constraints

**Evidence status:** source_scoped_generalization_target; see `src/plugins/vector-rows/syntax.ts`, `src/plugins/vector-rows/calculus.ts`, `src/plugins/vector-rows/symbolic.ts`.

### VEC-33 — Topological degree of boundary field

**Problem family:** deg(F/∥F∥,∂Ω)

**Assumptions/data:** No boundary zeros; oriented compact region

**Acceptance oracle:** Integer degree with certified nonvanishing boundary

**Expansion route:** Winding/solid-angle degree

**Evidence status:** source_scoped_generalization_target; see `src/plugins/vector-rows/syntax.ts`, `src/plugins/vector-rows/calculus.ts`, `src/plugins/vector-rows/symbolic.ts`.

### VEC-34 — Poincaré index at isolated zero

**Problem family:** Index of planar or 3D vector-field zero

**Assumptions/data:** Isolating neighborhood; no other zeros

**Acceptance oracle:** Integer index robust under mesh refinement

**Expansion route:** Boundary degree computation

**Evidence status:** source_scoped_generalization_target; see `src/plugins/vector-rows/syntax.ts`, `src/plugins/vector-rows/calculus.ts`, `src/plugins/vector-rows/symbolic.ts`.

### VEC-35 — Separatrix topology

**Problem family:** Trace stable/unstable manifolds and their connections

**Assumptions/data:** Hyperbolic equilibria; field domain specified

**Acceptance oracle:** Do not connect curves across singularities or unverified gaps

**Expansion route:** Invariant-manifold meshing

**Evidence status:** source_scoped_generalization_target; see `src/plugins/vector-rows/syntax.ts`, `src/plugins/vector-rows/calculus.ts`, `src/plugins/vector-rows/symbolic.ts`.

### VEC-36 — Field-line null degeneracy

**Problem family:** Classify nonhyperbolic field zero

**Assumptions/data:** Jacobian has zero/imaginary eigenvalues

**Acceptance oracle:** Report linear classification inconclusive; use nonlinear terms

**Expansion route:** Center-manifold normal forms

**Evidence status:** source_scoped_generalization_target; see `src/plugins/vector-rows/syntax.ts`, `src/plugins/vector-rows/calculus.ts`, `src/plugins/vector-rows/symbolic.ts`.

### VEC-37 — Finite-time stretching field

**Problem family:** FTLE from flow-map deformation tensor

**Assumptions/data:** Time window, direction and norm fixed

**Acceptance oracle:** Derivative-based stretching with trajectory error control

**Expansion route:** Cauchy-Green tensor

**Evidence status:** source_scoped_generalization_target; see `src/plugins/vector-rows/syntax.ts`, `src/plugins/vector-rows/calculus.ts`, `src/plugins/vector-rows/symbolic.ts`.

### VEC-38 — Lagrangian coherent structures

**Problem family:** Extract material transport barriers from flow

**Assumptions/data:** Finite-time flow and method criteria supplied

**Acceptance oracle:** Distinguish heuristic FTLE ridges from proved barriers

**Expansion route:** Variational LCS diagnostics

**Evidence status:** source_scoped_generalization_target; see `src/plugins/vector-rows/syntax.ts`, `src/plugins/vector-rows/calculus.ts`, `src/plugins/vector-rows/symbolic.ts`.

### VEC-39 — Stream surface through seed curve

**Problem family:** Advect entire seed curve in 3D field

**Assumptions/data:** Seed transverse to field; adaptivity specified

**Acceptance oracle:** Surface topology and stretching tracked

**Expansion route:** Adaptive streamline triangulation

**Evidence status:** source_scoped_generalization_target; see `src/plugins/vector-rows/syntax.ts`, `src/plugins/vector-rows/calculus.ts`, `src/plugins/vector-rows/symbolic.ts`.

### VEC-40 — Streakline in unsteady field

**Problem family:** Locus of particles released from fixed source over time

**Assumptions/data:** Release interval and observation time fixed

**Acceptance oracle:** Differentiate streakline from instantaneous streamline

**Expansion route:** Time-dependent particle family

**Evidence status:** source_scoped_generalization_target; see `src/plugins/vector-rows/syntax.ts`, `src/plugins/vector-rows/calculus.ts`, `src/plugins/vector-rows/symbolic.ts`.

### VEC-41 — Pathline with moving coordinate frame

**Problem family:** Particle motion observed in rotating/translating frame

**Assumptions/data:** Frame trajectory and angular velocity supplied

**Acceptance oracle:** Include frame velocity; distinguish vector components

**Expansion route:** Time-dependent frame kinematics

**Evidence status:** source_scoped_generalization_target; see `src/plugins/vector-rows/syntax.ts`, `src/plugins/vector-rows/calculus.ts`, `src/plugins/vector-rows/symbolic.ts`.

### VEC-42 — Vector spherical-harmonic decomposition

**Problem family:** Expand tangent field on sphere

**Assumptions/data:** Orthonormal convention and bandwidth supplied

**Acceptance oracle:** Separate toroidal/poloidal modes and energy

**Expansion route:** Vector spherical harmonics

**Evidence status:** source_scoped_generalization_target; see `src/plugins/vector-rows/syntax.ts`, `src/plugins/vector-rows/calculus.ts`, `src/plugins/vector-rows/symbolic.ts`.

### VEC-43 — Divergence-free interpolation

**Problem family:** Interpolate sampled field preserving div F=0

**Assumptions/data:** Scattered samples with compatible flux

**Acceptance oracle:** Interpolation residual and divergence bounds

**Expansion route:** Solenoidal radial basis functions

**Evidence status:** source_scoped_generalization_target; see `src/plugins/vector-rows/syntax.ts`, `src/plugins/vector-rows/calculus.ts`, `src/plugins/vector-rows/symbolic.ts`.

### VEC-44 — Curl-free interpolation

**Problem family:** Interpolate gradient field from samples

**Assumptions/data:** Consistency/noise model stated

**Acceptance oracle:** Interpolant curl-free by construction

**Expansion route:** Potential-based radial basis functions

**Evidence status:** source_scoped_generalization_target; see `src/plugins/vector-rows/syntax.ts`, `src/plugins/vector-rows/calculus.ts`, `src/plugins/vector-rows/symbolic.ts`.

### VEC-45 — Uncertain vector cone arithmetic

**Problem family:** Propagate interval magnitudes/directions through operations

**Assumptions/data:** Correlated uncertainty distinguished from independent intervals

**Acceptance oracle:** Enclosure contains every admissible vector

**Expansion route:** Interval/affine vector arithmetic

**Evidence status:** source_scoped_generalization_target; see `src/plugins/vector-rows/syntax.ts`, `src/plugins/vector-rows/calculus.ts`, `src/plugins/vector-rows/symbolic.ts`.

### VEC-46 — Cross product outside 3D

**Problem family:** Generalized cross product of n−1 vectors in ℝ^n

**Assumptions/data:** Oriented inner-product space

**Acceptance oracle:** Output orthogonal determinant vector; no binary 4D cross product claim

**Expansion route:** Hodge dual of wedge

**Evidence status:** source_scoped_generalization_target; see `src/plugins/vector-rows/syntax.ts`, `src/plugins/vector-rows/calculus.ts`, `src/plugins/vector-rows/symbolic.ts`.

### VEC-47 — Barycentric vector coordinates

**Problem family:** Coordinates of p in n-simplex

**Assumptions/data:** Affinely independent vertices or degeneracy detected

**Acceptance oracle:** Coordinates sum to one; containment via signs

**Expansion route:** Affine simplex solve

**Evidence status:** source_scoped_generalization_target; see `src/plugins/vector-rows/syntax.ts`, `src/plugins/vector-rows/calculus.ts`, `src/plugins/vector-rows/symbolic.ts`.

### VEC-48 — Vector-valued special function semantics

**Problem family:** Interpret exp(v⃗), ζ(v⃗), v⃗!

**Assumptions/data:** User must select componentwise or specified algebraic definition

**Acceptance oracle:** Never silently choose incompatible multiplication

**Expansion route:** Explicit operator-semantics typing

**Evidence status:** source_scoped_generalization_target; see `src/plugins/vector-rows/syntax.ts`, `src/plugins/vector-rows/calculus.ts`, `src/plugins/vector-rows/symbolic.ts`.

### VEC-49 — Vector inequality cones

**Problem family:** v⃗≽_K w⃗ for orthant or Lorentz cone K

**Assumptions/data:** Cone specified; no total vector ordering assumed

**Acceptance oracle:** Membership and boundary classification

**Expansion route:** Convex-cone predicates

**Evidence status:** source_scoped_generalization_target; see `src/plugins/vector-rows/syntax.ts`, `src/plugins/vector-rows/calculus.ts`, `src/plugins/vector-rows/symbolic.ts`.

### VEC-50 — Tensor contraction with vector slots

**Problem family:** T(v₁,…,v_k) and partial contractions

**Assumptions/data:** Tensor variance and dimensions given

**Acceptance oracle:** Correct free indices and no arbitrary component flattening

**Expansion route:** Indexed tensor algebra

**Evidence status:** source_scoped_generalization_target; see `src/plugins/vector-rows/syntax.ts`, `src/plugins/vector-rows/calculus.ts`, `src/plugins/vector-rows/symbolic.ts`.

## Matrices

### MAT-01 — Rectangular exact linear solve

**Problem family:** AX=B, A∈ℚ^{m×n}

**Assumptions/data:** Arbitrary m,n; compatibility not assumed

**Acceptance oracle:** Rank, particular solution and nullspace or inconsistency certificate

**Expansion route:** Fraction-free elimination

**Evidence status:** row_interface_gap; see `src/plugins/vector-rows/matrix.ts`.

### MAT-02 — Symbolic determinant with parameters

**Problem family:** det A(θ) for n≥3

**Assumptions/data:** Polynomial/rational entries; denominator domain tracked

**Acceptance oracle:** Exact determinant and singular parameter locus

**Expansion route:** Bareiss elimination

**Evidence status:** row_interface_gap; see `src/plugins/vector-rows/matrix.ts`.

### MAT-03 — Rank stratification by parameters

**Problem family:** rank A(θ) over real parameter space

**Assumptions/data:** Polynomial entries; real assumptions supplied

**Acceptance oracle:** Partition exceptional varieties, not generic rank only

**Expansion route:** Minor ideals and case splitting

**Evidence status:** row_interface_gap; see `src/plugins/vector-rows/matrix.ts`.

### MAT-04 — Nullspace with exact algebraic entries

**Problem family:** ker A over algebraic number field

**Assumptions/data:** Exact minimal polynomials/embeddings supplied

**Acceptance oracle:** Basis and exact zero residual

**Expansion route:** Algebraic-field elimination

**Evidence status:** row_interface_gap; see `src/plugins/vector-rows/matrix.ts`.

### MAT-05 — Moore-Penrose pseudoinverse

**Problem family:** A⁺ for rectangular rank-deficient A

**Assumptions/data:** Real/complex field specified

**Acceptance oracle:** Four Penrose equations and rank tolerance if numerical

**Expansion route:** SVD or exact rank factorization

**Evidence status:** row_interface_gap; see `src/plugins/vector-rows/matrix.ts`.

### MAT-06 — Weighted least squares

**Problem family:** min_x (Ax−b)\*W(Ax−b)

**Assumptions/data:** W positive definite; rank may be deficient

**Acceptance oracle:** Residual orthogonality, minimum-norm convention

**Expansion route:** Weighted QR/SVD

**Evidence status:** row_interface_gap; see `src/plugins/vector-rows/matrix.ts`.

### MAT-07 — Nonnegative least squares

**Problem family:** min\_{x≥0}∥Ax−b∥²

**Assumptions/data:** Finite real data; tolerance supplied

**Acceptance oracle:** KKT complementarity and residual

**Expansion route:** Active-set NNLS

**Evidence status:** row_interface_gap; see `src/plugins/vector-rows/matrix.ts`.

### MAT-08 — Total least squares

**Problem family:** Minimize perturbations to [A,b] subject to perturbed Ax=b

**Assumptions/data:** Uncertainty weights and uniqueness conditions given

**Acceptance oracle:** Distinguish ill-posed/no finite minimizer cases

**Expansion route:** Augmented SVD

**Evidence status:** row_interface_gap; see `src/plugins/vector-rows/matrix.ts`.

### MAT-09 — QR factorization with pivoting

**Problem family:** AP=QR for m×n A

**Assumptions/data:** Real/complex; rectangular supported

**Acceptance oracle:** Orthogonality, triangularity and rank estimate

**Expansion route:** Householder QR

**Evidence status:** row_interface_gap; see `src/plugins/vector-rows/matrix.ts`.

### MAT-10 — Cholesky with definiteness certificate

**Problem family:** A=LL\*

**Assumptions/data:** Hermitian input; parameter conditions or intervals

**Acceptance oracle:** Positive-definiteness certified or failed pivot explained

**Expansion route:** Exact/interval Cholesky

**Evidence status:** row_interface_gap; see `src/plugins/vector-rows/matrix.ts`.

### MAT-11 — Indefinite LDL factorization

**Problem family:** PAP*=LDL*

**Assumptions/data:** Hermitian indefinite matrix

**Acceptance oracle:** Handle 2×2 pivot blocks and inertia

**Expansion route:** Bunch-Kaufman/exact congruence

**Evidence status:** row_interface_gap; see `src/plugins/vector-rows/matrix.ts`.

### MAT-12 — Singular value decomposition

**Problem family:** A=UΣV\*

**Assumptions/data:** Arbitrary finite rectangular A

**Acceptance oracle:** Ordered nonnegative singular values and reconstruction bound

**Expansion route:** Bidiagonalization SVD

**Evidence status:** row_interface_gap; see `src/plugins/vector-rows/matrix.ts`.

### MAT-13 — Polar decomposition

**Problem family:** A=UH

**Assumptions/data:** Square or rectangular; rank deficient allowed

**Acceptance oracle:** H positive semidefinite; partial-isometry ambiguity stated

**Expansion route:** SVD polar factor

**Evidence status:** row_interface_gap; see `src/plugins/vector-rows/matrix.ts`.

### MAT-14 — Real Schur form

**Problem family:** A=QTQᵀ

**Assumptions/data:** Real nonnormal A

**Acceptance oracle:** 1×1 and 2×2 blocks; residual and orthogonality

**Expansion route:** QR Schur algorithm

**Evidence status:** row_interface_gap; see `src/plugins/vector-rows/matrix.ts`.

### MAT-15 — Complex Jordan structure

**Problem family:** A=PJP⁻¹ over exact field

**Assumptions/data:** Exact entries; approximate Jordan form not promised

**Acceptance oracle:** Jordan chain lengths and exact reconstruction

**Expansion route:** Nullity sequence of powers

**Evidence status:** row_interface_gap; see `src/plugins/vector-rows/matrix.ts`.

### MAT-16 — Rational canonical form

**Problem family:** A=P C P⁻¹ over ℚ

**Assumptions/data:** Exact rational square matrix

**Acceptance oracle:** Invariant factors without adjoining eigenvalues

**Expansion route:** Polynomial Smith form

**Evidence status:** row_interface_gap; see `src/plugins/vector-rows/matrix.ts`.

### MAT-17 — Generalized eigenvalue pencil

**Problem family:** Av=λBv

**Assumptions/data:** B may be singular; regular pencil first

**Acceptance oracle:** Finite/infinite eigenvalues and pencil regularity

**Expansion route:** QZ decomposition

**Evidence status:** row_interface_gap; see `src/plugins/vector-rows/matrix.ts`.

### MAT-18 — Singular matrix pencil structure

**Problem family:** A−λB with det identically zero

**Assumptions/data:** Exact entries; rectangular pencil allowed

**Acceptance oracle:** Left/right minimal indices, not fake eigenvalues

**Expansion route:** Kronecker canonical structure

**Evidence status:** row_interface_gap; see `src/plugins/vector-rows/matrix.ts`.

### MAT-19 — Simultaneous diagonalization

**Problem family:** Find Q with QᵀA_jQ diagonal for every j

**Assumptions/data:** Finite commuting family of real symmetric matrices

**Acceptance oracle:** Shared eigenbasis and necessity of commutation checked

**Expansion route:** Successive invariant-eigenspace refinement

**Evidence status:** row_interface_gap; see `src/plugins/vector-rows/matrix.ts`.

### MAT-20 — Polynomial eigenvalue problem

**Problem family:** Σ\_{j=0}^d λ^j A_j v=0

**Assumptions/data:** Matrix polynomial; leading coefficient may be singular

**Acceptance oracle:** Linearization preserves finite/infinite structure

**Expansion route:** Companion/structured linearization

**Evidence status:** row_interface_gap; see `src/plugins/vector-rows/matrix.ts`.

### MAT-21 — Matrix exponential of defective A

**Problem family:** exp(tA)

**Assumptions/data:** Arbitrary n; repeated eigenvalues allowed

**Acceptance oracle:** Jordan polynomial terms or stable Schur result

**Expansion route:** Scaling-squaring Padé

**Evidence status:** row_interface_gap; see `src/plugins/vector-rows/matrix.ts`.

### MAT-22 — Matrix logarithm branch classification

**Problem family:** Find X with exp X=A

**Assumptions/data:** A invertible; real versus complex answer requested

**Acceptance oracle:** Principal branch conditions and nonexistence of real log handled

**Expansion route:** Schur logarithm plus branch analysis

**Evidence status:** row_interface_gap; see `src/plugins/vector-rows/matrix.ts`.

### MAT-23 — Fractional matrix power

**Problem family:** A^α

**Assumptions/data:** Exponent and spectral branch cut supplied

**Acceptance oracle:** Do not exponentiate entries independently

**Expansion route:** Schur-Parlett functional calculus

**Evidence status:** row_interface_gap; see `src/plugins/vector-rows/matrix.ts`.

### MAT-24 — Matrix square-root multiplicity

**Problem family:** X²=A

**Assumptions/data:** Singular/defective and real/complex cases distinguished

**Acceptance oracle:** Return selected branch or classify absence/multiplicity

**Expansion route:** Block Schur/Sylvester recursion

**Evidence status:** row_interface_gap; see `src/plugins/vector-rows/matrix.ts`.

### MAT-25 — Matrix trigonometric functions

**Problem family:** sin A, cos A

**Assumptions/data:** Noncommuting products not simplified falsely

**Acceptance oracle:** sin²A+cos²A=I and residual checks

**Expansion route:** Block exponential/Schur methods

**Evidence status:** row_interface_gap; see `src/plugins/vector-rows/matrix.ts`.

### MAT-26 — General analytic matrix function

**Problem family:** f(A) from analytic scalar f

**Assumptions/data:** Spectrum lies inside analytic domain

**Acceptance oracle:** Repeated-eigenvalue derivatives included

**Expansion route:** Hermite interpolation/contour calculus

**Evidence status:** row_interface_gap; see `src/plugins/vector-rows/matrix.ts`.

### MAT-27 — Sylvester equation

**Problem family:** AX+XB=C

**Assumptions/data:** A,B square of different sizes allowed

**Acceptance oracle:** Uniqueness iff spectra A and −B disjoint

**Expansion route:** Bartels-Stewart

**Evidence status:** row_interface_gap; see `src/plugins/vector-rows/matrix.ts`.

### MAT-28 — Continuous Lyapunov equation

**Problem family:** AX+XA\*+Q=0

**Assumptions/data:** A Hurwitz; Q Hermitian

**Acceptance oracle:** Hermitian solution and PSD check when Q PSD

**Expansion route:** Schur Lyapunov solve

**Evidence status:** row_interface_gap; see `src/plugins/vector-rows/matrix.ts`.

### MAT-29 — Discrete Lyapunov equation

**Problem family:** AXA\*−X+Q=0

**Assumptions/data:** Spectral radius A<1

**Acceptance oracle:** Convergent Stein solution and residual

**Expansion route:** Discrete Schur solve

**Evidence status:** row_interface_gap; see `src/plugins/vector-rows/matrix.ts`.

### MAT-30 — Algebraic Riccati equation

**Problem family:** A*P+PA−PBR⁻¹B*P+Q=0

**Assumptions/data:** Stabilizability/detectability conditions; R SPD

**Acceptance oracle:** Select stabilizing solution, not arbitrary polynomial root

**Expansion route:** Hamiltonian invariant subspace

**Evidence status:** row_interface_gap; see `src/plugins/vector-rows/matrix.ts`.

### MAT-31 — Generalized Sylvester pair

**Problem family:** AX+YB=C, DX+YE=F

**Assumptions/data:** Compatible shapes and regularity stated

**Acceptance oracle:** Both residuals and solvability conditions

**Expansion route:** Generalized Schur pair

**Evidence status:** row_interface_gap; see `src/plugins/vector-rows/matrix.ts`.

### MAT-32 — Kronecker product operator

**Problem family:** Solve (A⊗B+C⊗D)x=b

**Assumptions/data:** Large factors; product too big to materialize

**Acceptance oracle:** Correct vectorization convention and matrix-free residual

**Expansion route:** Kronecker-aware iterative solve

**Evidence status:** row_interface_gap; see `src/plugins/vector-rows/matrix.ts`.

### MAT-33 — Hadamard versus matrix multiplication

**Problem family:** A∘B versus AB with symbolic entries

**Assumptions/data:** Shapes checked for each operator

**Acceptance oracle:** Distinct algebra and derivative semantics

**Expansion route:** Typed matrix operator IR

**Evidence status:** row_interface_gap; see `src/plugins/vector-rows/matrix.ts`.

### MAT-34 — Block matrix Schur complement

**Problem family:** Invert [[A,B],[C,D]]

**Assumptions/data:** Explicit pivot invertibility; alternate pivot if needed

**Acceptance oracle:** No cancellation assuming commuting blocks

**Expansion route:** Noncommutative block elimination

**Evidence status:** row_interface_gap; see `src/plugins/vector-rows/matrix.ts`.

### MAT-35 — Sparse linear solve

**Problem family:** Ax=b for large sparse A

**Assumptions/data:** Sparsity pattern and numerical tolerances given

**Acceptance oracle:** Fill/memory report and backward error

**Expansion route:** Sparse LU/Krylov preconditioning

**Evidence status:** row_interface_gap; see `src/plugins/vector-rows/matrix.ts`.

### MAT-36 — Toeplitz structured solve

**Problem family:** T(c,r)x=b

**Assumptions/data:** Consistent first entry; stability conditions checked

**Acceptance oracle:** Use structure and report breakdown

**Expansion route:** Levinson or stable structured factorization

**Evidence status:** row_interface_gap; see `src/plugins/vector-rows/matrix.ts`.

### MAT-37 — Circulant diagonalization

**Problem family:** Cx=b for n-cycle convolution matrix

**Assumptions/data:** Fourier convention; zero frequency eigenvalues possible

**Acceptance oracle:** FFT solution with singular-frequency compatibility

**Expansion route:** Discrete Fourier diagonalization

**Evidence status:** row_interface_gap; see `src/plugins/vector-rows/matrix.ts`.

### MAT-38 — Tridiagonal eigenproblem

**Problem family:** Eigenpairs of symmetric tridiagonal T

**Assumptions/data:** Real diagonal/subdiagonal; repeated values possible

**Acceptance oracle:** Eigenvalue isolation and orthogonality

**Expansion route:** Sturm bisection plus inverse iteration

**Evidence status:** row_interface_gap; see `src/plugins/vector-rows/matrix.ts`.

### MAT-39 — Matrix condition-number certificate

**Problem family:** κ₂(A) or certified norm bounds

**Assumptions/data:** Nonsingular A; interval or exact data

**Acceptance oracle:** Sensitivity distinguished from residual size

**Expansion route:** Singular-value bounds

**Evidence status:** row_interface_gap; see `src/plugins/vector-rows/matrix.ts`.

### MAT-40 — Verified interval linear solve

**Problem family:** Enclose all x satisfying Ax=b for interval A,b

**Assumptions/data:** Regularity may fail

**Acceptance oracle:** Certified enclosure or explicit inconclusive result

**Expansion route:** Krawczyk/Rump verification

**Evidence status:** row_interface_gap; see `src/plugins/vector-rows/matrix.ts`.

### MAT-41 — Low-rank update inverse

**Problem family:** Solve (A+UCV\*)x=b

**Assumptions/data:** A invertible; update may become singular

**Acceptance oracle:** Small-system singularity detected

**Expansion route:** Woodbury with rank checks

**Evidence status:** row_interface_gap; see `src/plugins/vector-rows/matrix.ts`.

### MAT-42 — Rank-one secular eigen update

**Problem family:** Eigenvalues of D+ρuuᵀ

**Assumptions/data:** D real diagonal; repeated entries handled

**Acceptance oracle:** Interlacing roots and deflation

**Expansion route:** Secular equation solver

**Evidence status:** row_interface_gap; see `src/plugins/vector-rows/matrix.ts`.

### MAT-43 — Matrix completion

**Problem family:** Recover low-rank X from selected entries

**Assumptions/data:** Sampling mask, noise and rank/penalty supplied

**Acceptance oracle:** No uniqueness claim without identifiability evidence

**Expansion route:** Nuclear-norm/alternating minimization

**Evidence status:** row_interface_gap; see `src/plugins/vector-rows/matrix.ts`.

### MAT-44 — Nearest positive-semidefinite matrix

**Problem family:** min\_{X≽0}∥X−A∥_F

**Assumptions/data:** Hermitian target; optional fixed diagonal separate

**Acceptance oracle:** PSD and projection optimality

**Expansion route:** Spectral clipping/alternating projections

**Evidence status:** row_interface_gap; see `src/plugins/vector-rows/matrix.ts`.

### MAT-45 — Orthogonal Procrustes

**Problem family:** Min_Q∥AQ−B∥_F, QᵀQ=I

**Assumptions/data:** Optional det Q=1 constraint explicit

**Acceptance oracle:** Reflection versus rotation cases distinguished

**Expansion route:** Cross-covariance SVD

**Evidence status:** row_interface_gap; see `src/plugins/vector-rows/matrix.ts`.

### MAT-46 — Smith normal form over integers

**Problem family:** UAV=diag(d₁,…,d_r,0)

**Assumptions/data:** Integer entries; unimodular U,V

**Acceptance oracle:** d*j divides d*(j+1), exact reconstruction

**Expansion route:** Integer gcd elimination

**Evidence status:** row_interface_gap; see `src/plugins/vector-rows/matrix.ts`.

### MAT-47 — Hermite normal form lattice basis

**Problem family:** H=UA or AV depending convention

**Assumptions/data:** Integer matrix; row/column convention fixed

**Acceptance oracle:** Unimodularity and canonical pivot residues

**Expansion route:** Exact lattice elimination

**Evidence status:** row_interface_gap; see `src/plugins/vector-rows/matrix.ts`.

### MAT-48 — Matrix over finite field

**Problem family:** Solve AX=B mod p

**Assumptions/data:** p prime or extension field specified

**Acceptance oracle:** No real-number division or tolerance

**Expansion route:** Finite-field Gaussian elimination

**Evidence status:** row_interface_gap; see `src/plugins/vector-rows/matrix.ts`.

### MAT-49 — Quaternion matrix solve

**Problem family:** AX=B with quaternion entries

**Assumptions/data:** Left/right module convention explicit

**Acceptance oracle:** Respect multiplication order and quaternion rank

**Expansion route:** Quaternion-to-complex structured embedding

**Evidence status:** row_interface_gap; see `src/plugins/vector-rows/matrix.ts`.

### MAT-50 — Tropical matrix algebra

**Problem family:** A⊗x with max-plus addition/multiplication

**Assumptions/data:** Semiring convention and infinities supplied

**Acceptance oracle:** Tropical eigenvalue is maximum cycle mean

**Expansion route:** Max-plus graph algorithms

**Evidence status:** row_interface_gap; see `src/plugins/vector-rows/matrix.ts`.
