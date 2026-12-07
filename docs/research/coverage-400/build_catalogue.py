from pathlib import Path
import json,csv,html,collections,zipfile
ROOT=Path(__file__).parent
DATA={}
def add(category,text):
 rows=[]
 for line in text.strip().splitlines():
  parts=line.split('|');assert len(parts)==5,(category,line,len(parts))
  title,problem,assumptions,acceptance,method=parts
  rows.append(dict(title=title,generalized_problem=problem,assumptions=assumptions,acceptance=acceptance,proposed_method=method))
 assert len(rows)==50,(category,len(rows))
 DATA[category]=rows
add('Integrals',r'''
Appell two-factor integral|∫₀¹ t^(a−1)(1−t)^(c−a−1)(1−xt)^(−b)(1−yt)^(−d) dt|Re c>Re a>0; start with real x,y<1|Return beta times Appell F₁ with branch and boundary conditions|Euler representation plus analytic continuation
Multidimensional Mellin-Barnes contour integral|∫_{c₁−i∞}^{c₁+i∞}∫_{c₂−i∞}^{c₂+i∞} Γ(a+s)Γ(b+t)Γ(c−s−t)x^(−s)y^(−t) dsdt|Contours separate pole families; positive x,y initially|Find admissible contour chamber and continue across pole pinches|Multivariate residue/contour analysis
Meijer-G Mellin convolution|∫₀∞ x^(s−1)G(ax)G(bx) dx|Positive scales; Mellin strips overlap|Produce parameter arrays and the common convergence strip|Mellin-transform convolution
Fox-H fractional-scale integral|∫₀∞ x^(s−1)exp(−a x^p−b x^(−q)) dx|a,b,p,q>0|Handle irrational p/q without calling an elementary result|Fox-H or certified Mellin-Barnes representation
Genus-two hyperelliptic primitive|∫ R(x)/sqrt(P₅(x)) dx|Square-free quintic; specified real interval or complex sheet|Differentiate the Abelian-integral answer on the selected sheet|Algebraic-curve differential reduction
Higher-genus superelliptic primitive|∫ R(x)/P(x)^(1/m) dx|m≥3; specify zeros and sheet|Separate exact differentials from independent Abelian integrals|Superelliptic Hermite reduction
Elliptic third-kind pole handling|∫ dx/((x−c)sqrt(P₄(x)))|Square-free quartic; pole location specified|Return branch-aware third-kind form and endpoint exclusions|Carlson symmetric forms plus pole classification
Multiple polylogarithm primitive|∫ log(1−ax)log(1−bx)/x dx|a≠b; interval avoiding cuts|Return iterated-integral basis with basepoint and derivative proof|Hyperlogarithm shuffle algebra
Polylogarithm weight growth|∫ Li_m(ax)Li_n(bx)/x dx|m,n positive integers; regular basepoint|Track weight and distinguish classical from multiple polylogs|Iterated-integral reduction
Elliptic-polylogarithm integral|∫ log(1−cx)/sqrt(P₄(x)) dx|Nonsingular quartic; path specified|Recognize when ordinary elliptic functions are insufficient|Elliptic iterated integrals
Holonomic definite integration|I(t)=∫₀¹ exp(−t x²)/(1+x⁴) dx|Real t on compact parameter intervals|Return annihilating ODE plus initial data and certified evaluation|Creative telescoping
Moving-boundary singular integral|∫₀ᵃ x^(α−1)(a−x)^(β−1)f(x,a) dx|a>0; α,β>0|Preserve endpoint dependence and uniform parameter validity|Scaled beta-weight quadrature and symbolic moments
Hadamard finite-part integral|Fp∫₀¹ f(x)/x^m dx|Integer m≥2; sufficiently smooth f|Explicitly label regularization and subtraction convention|Taylor subtraction with analytic counterterms
Interior Cauchy principal value|PV∫ₐᵇ f(x)/(x−c) dx|a<c<b; smooth f|Separate principal value from ordinary divergent integral|Singularity subtraction plus exact log term
Hypersingular boundary kernel|Fp∫ₐᵇ f(x)/(x−c)² dx|c interior; twice differentiable f|Return finite part and verify derivative relation to PV kernel|Distributional differentiation of PV
Contour pole counting|∮γ R(z) dz|Closed oriented contour avoiding poles|Count enclosed poles and multiplicities; certify winding numbers|Residues plus root isolation
Branch-cut keyhole contour|∮γ z^(a−1)/(1+z^m) dz|Chosen logarithm branch; contour and exponent domain supplied|State both cut contributions and arc estimates|Monodromy-aware contour deformation
Real integral by residues with parameters|∫₋∞∞ cos(kx)/P(x) dx|Real polynomial with no real roots; k real|Partition result by sign k and pole collisions|Upper/lower half-plane residue selection
Steepest-descent saddle coalescence|∫γ exp(−λφ(z,μ))a(z) dz|Large positive λ; μ passes saddle merger|Uniform error-controlled approximation across merger|Airy uniformization
Highly oscillatory stationary phase|∫ₐᵇ f(x)exp(iωg(x)) dx|Real smooth phase; stationary points supplied or isolated|Error bound uniform for large ω and classified stationary orders|Filon/Levin plus stationary-phase patches
Oscillatory infinite tail|∫ₐ∞ f(x)sin(ωx^p) dx|Decay assumptions stated; p>0|Separate ordinary convergence from Abel-regularized value|Oscillatory tail bounds and asymptotic subtraction
Endpoint logarithmic quadrature|∫₀¹ x^α(1−x)^β log^m(x)log^n(1−x)f(x) dx|α,β>−1; m,n nonnegative integers|Certified error under endpoint singularities|Gauss-Jacobi logarithmic moments
Multidimensional simplex moment|∫_{xⱼ≥0,Σxⱼ≤1}∏xⱼ^(αⱼ−1)(1−Σxⱼ)^(β−1) dx|Arbitrary dimension; all exponents positive|Return gamma-product identity and convergence conditions|Dirichlet integral reduction
Correlated Gaussian orthant|∫_{xⱼ≥aⱼ} exp(−xᵀQx/2) dx|Q symmetric positive definite; dimension≥3|Certified probability bounds rather than false elementary answer|Conditional integration with randomized-QMC error protocol
Polynomial integral over polytope|∫_P p(x₁,…,x_d) dx|Bounded rational polytope; rational polynomial|Exact rational result invariant under triangulation|Simplex decomposition and exact moments
Implicit-domain integral|∫_{g(x,y)≤0} f(x,y) dxdy|Compact regular level-set boundary|Boundary topology and adaptive error verified|Certified cell subdivision and interval geometry
Surface-area algebraic integral|∫∫_D sqrt(1+f_x²+f_y²) dxdy|D compact with specified boundary|Area with certified geometric and quadrature error|Adaptive patches plus interval derivatives
Coarea level-set density|J(s)=∫_{g=s} f/∥∇g∥ dS|s regular value; compact level set|Verify ∫J(s)ds equals corresponding volume integral|Coarea reduction and critical-value splitting
Singular radial volume kernel|∫_Ω f(x)/∥x−a∥^p dx|a inside domain; p relative to dimension supplied|Classify integrability and avoid sampling singular center|Duffy transform and analytic radial subtraction
Mellin logarithmic moments|∫₀∞ x^(s−1)log^m(x)f(x) dx|Mellin strip supplied; arbitrary m|Derive parameter derivatives and their strip of validity|Symbolic Mellin differentiation
Bessel-product integral|∫₀∞ x^(−λ)J_μ(ax)J_ν(bx) dx|a,b>0; convergence restrictions explicit|Piecewise hypergeometric form including a=b transition|Weber-Schafheitlin reduction
Triple-Bessel support transition|∫₀∞ x J₀(ax)J₀(bx)J₀(cx) dx|a,b,c>0; ordinary or regularized meaning explicit|Distinguish triangle-inequality support and boundary divergence|Hankel convolution and triangle geometry
Airy-product transform|∫₋∞∞ Ai(x+a)Ai(x+b)exp(tx) dx|t>0; a,b real|Exact transform with convergence proof|Airy differential identities
Orthogonal-polynomial weighted integral|∫ w(x)P_m(x)P_n(x)q(x) dx|Family and weight specified; m,n arbitrary|Use recurrence sparsity and exact normalization|Orthogonal-basis multiplication
Noncentral chi-square tail|∫ₐ∞ x^ν exp(−(x²+b²)/2)I_{ν−1}(bx) dx|a,b>0; admissible ν|Stable Marcum-Q representation across small b|Scaled Bessel series with bounded tails
Incomplete multivariate beta|∫_{simplex∩box}∏xⱼ^(αⱼ−1) dx|Positive α; clipping bounds consistent|Certified probability and exact special symmetric cases|Recursive conditional beta integrals
Feynman parameter integral|∫_{simplex} U(x)^a/F(x)^b dx|Positive denominator in starting region; branch continuation separate|Return sector conditions and singular parameter surfaces|Sector decomposition
Fresnel aperture with coupling|∫∫_D exp(i(ax²+2bxy+cy²+dx+ey)) dxdy|Bounded aperture D; real coefficients|Treat nearly singular quadratic phase without instability|Quadratic-phase diagonalization and contour quadrature
Complex probability primitive|∫ exp(−t²)/(z−t) dt over real line|Im z≠0; specify full line or finite endpoints|Correct upper/lower-half-plane jump and Faddeeva form|Plasma-dispersion/Faddeeva representation
Log-determinant random-matrix integral|∫_{SPD_d} exp(−tr(SX))det(X)^a log det X dX|S positive definite; a in convergence domain|Matrix-gamma derivative including dimension constants|Multivariate gamma differentiation
Matrix exponential integral|∫₀ᵀ exp(A t)B exp(C t) dt|Finite matrices; no assumption of commutation|Handle singular Kronecker sum without inverse formula failure|Block exponential or Sylvester integral
Noncommuting ordered integral|∫_{0<t₂<t₁<T} A(t₁)A(t₂) dt₂dt₁|Continuous finite matrix-valued A|Preserve factor order and exact commuting reduction|Dyson iterated integration
Distribution against test function|∫ δ^(m)(g(x))φ(x) dx|Simple roots of g; smooth compactly supported φ|Correct Jacobian and differentiated distribution signs|Pullback distribution calculus
Riemann-Stieltjes integration|∫ₐᵇ f dg with g having jumps|Bounded variation g; convention at jumps specified|Separate continuous measure and atomic contributions|Measure decomposition
Itô stochastic integral|∫₀ᵀ H_t dW_t|Adapted square-integrable H|Return random-variable law/moments or sample with strong-error label|Itô isometry and stochastic quadrature
Stratonovich stochastic integral|∫₀ᵀ H_t∘dW_t|Semimartingale H; same path convention|Include quadratic-covariation correction|Itô-Stratonovich conversion
Young path integral|∫ f dg for Hölder paths|Regularities α+β>1|Specify pathwise existence and controlled quadrature error|Young-Loeve estimates
Fractional Brownian integral|∫ f(t)dB_H(t)|H and integral definition supplied|Distinguish pathwise, divergence and rough definitions|Definition-aware covariance/rough integration
Berezin Grassmann integral|∫dθ_n…dθ₁ exp(θᵀAθ/2)|Even n; antisymmetric A; order convention|Pfaffian with sign fixed by measure order|Exterior-algebra coefficient extraction
Periodic complex primitive obstruction|Find global F with F′=1/z on punctured domain|Domain loops specified|Refuse global single-valued primitive when period is nonzero|Homology periods and branch-aware local primitives
''')
add('Derivatives',r'''
Weak derivative across a jump|D f for piecewise C¹ f with finite jumps|Distributional derivative requested|Include jump-weighted Dirac masses|Distributional integration by parts
Noncanonical distribution product|Differentiate H(x)δ(x) under a proposed smoothing rule|Regularization family supplied or answer explicitly undefined|Refuse canonical product unless definition supplies one; track regularization dependence|Distribution multiplication admissibility
Singular continuous derivative|Derivative of the Cantor distribution function|Classical a.e. and measure meanings requested|Zero a.e. yet nonzero singular measure|Lebesgue decomposition
Clarke generalized gradient|∂_C max_j f_j(x)|Locally Lipschitz smooth branches|Convex hull of active gradients|Nonsmooth active-set calculus
Convex subdifferential|∂∥x∥₁ at zero and mixed supports|Real finite vectors|Set-valued answer with interval components|Convex analysis
Proximal derivative|Jacobian of prox_{λ∥·∥₁}(x)|λ>0; threshold points included|State piecewise derivative and generalized Jacobian at thresholds|Semismooth calculus
Wirtinger derivative|∂f/∂z and ∂f/∂z̄ for f(z,z̄)|Nonholomorphic complex expressions allowed|Handle ∥z∥² and test Cauchy-Riemann conditions|Treat z and z̄ as independent
Holomorphic derivative branch cut|D_z log(z^α) on chosen branch|Domain and branch supplied|No illegal logarithm identity across cut|Complex domain tracking
Parameter derivative of Bessel order|∂_ν J_ν(z)|Order varies, not argument; z avoids cut|Return order derivative with integer-order limits|Parameter-differentiated series
Parameter derivative of hypergeometric function|∂_{a_j} pFq(a;b;z)|Denominator parameters avoid poles|Track digamma coefficients and continuation domain|Pochhammer differentiation
Parameter derivative of elliptic characteristic|∂_n Π(n,m)|n,m off singular set|Correct coupled elliptic identities and boundary limits|Differential identities for complete elliptic integrals
Implicit multivariate derivative|F(x,y(x))=0 with vector y|Jacobian F_y invertible|Dy=−F_y⁻¹F_x with dimensions and domain|Implicit function theorem
Implicit derivative at rank loss|F(x,y)=0 where F_y singular|Local algebraic branches specified|Identify branch-dependent slopes or no derivative|Puiseux branches and tangent cone
Inverse-function higher jet|D^k f⁻¹ at y₀|f′(x₀)≠0; arbitrary k|Exact coefficients with inverse-composition check|Lagrange inversion jets
Faà di Bruno general jet|D^n(f∘g)|n symbolic positive integer|Bell-polynomial representation without exponential expansion|Combinatorial higher differentiation
Mixed-partial regularity failure|Compare f_xy and f_yx at a singular point|Piecewise f=xy(x²−y²)/(x²+y²), f(0)=0|Detect unequal mixed partials rather than reorder blindly|Definition-based directional limits
Directional derivative without differentiability|D_v f(0) for f=x³/(x²+y²)|f(0)=0; real directions|All directions exist but map v↦D_v is nonlinear|Homogeneity and linearity test
Hadamard directional derivative|lim_{t↓0,v′→v}(f(x+tv′)−f(x))/t|Locally Lipschitz mapping|Distinguish fixed-direction and stable directional limits|Joint-direction limiting calculus
Fréchet derivative of an integral operator|DF[u]h for F[u](x)=∫K(x,s)g(u(s))ds|Bounded kernel; differentiable g on function space|Bounded linear map and norm remainder estimate|Banach-space chain rule
Functional Euler-Lagrange derivative|δ∫L(x,u,u′,…,u^(m))dx/δu|Fixed endpoint jets; arbitrary m|Sum of alternating total derivatives plus boundary terms|Variational calculus
Functional derivative with nonlocal kernel|δ(∫∫K(x,y)u(x)u(y)dxdy)/δu|Integrable kernel, not necessarily symmetric|Use K(x,y)+K(y,x), not automatic factor two|Kernel variation
Constrained functional variation|δJ under ∫g(u)=c|Constraint gradient nonzero|Multiplier equation and tangent-space condition|Lagrange multipliers in function space
Shape derivative of domain integral|d/dε ∫_{Ω_ε} f dx at ε=0|Smooth boundary transported by V|Boundary normal-speed term with bulk material variation|Reynolds transport theorem
Shape derivative of perimeter|d/dε area(∂Ω_ε)|Smooth oriented surface; curvature convention fixed|Mean-curvature normal-velocity formula with sign convention|Shape calculus
Material derivative on moving flow|D_t f=∂_t f+v·∇f|Eulerian scalar field and velocity given|Track fixed-location versus particle derivative|Flow pullback differentiation
Lie derivative of a vector field|L_v w|Smooth fields on common chart|Return [v,w] with convention stated|Lie bracket calculus
Lie derivative of a differential form|L_v ω|Smooth k-form|Verify Cartan identity dι_v+ι_vd|Exterior calculus
Covariant derivative of vector components|∇_i v^j on metric g|Invertible smooth metric, chart supplied|Include Christoffel terms and transformation behavior|Levi-Civita connection
Covariant Hessian of scalar|∇_i∇_j f|Curvilinear chart and metric supplied|Subtract connection term; test symmetry|Tensor differentiation
Spin connection derivative|∇_μ ψ in a local orthonormal frame|Frame, Clifford matrices and connection specified|Frame-covariant spinor derivative|Spin geometry
Jacobian-vector product without dense Jacobian|J_f(x)v for large computational graph|Differentiable graph; dimensions arbitrary|Directional result with memory independent of Jacobian size|Forward automatic differentiation
Vector-Jacobian product|J_f(x)ᵀw for scalarized objective|Computational graph with shared nodes|Accumulate shared dependencies correctly|Reverse automatic differentiation
Hessian-vector product|∇²f(x)v|Twice differentiable high-dimensional f|Avoid materializing dense Hessian|Forward-over-reverse AD
Differentiation through linear solve|D(A(θ)⁻¹b(θ))|A nonsingular near θ|A x′=b′−A′x; no explicit inverse|Implicit adjoint solve
Differentiation through eigenvalue|D λ_j(A(θ))|Simple eigenvalue; left/right eigenvectors normalized|Left-right formula with gap warning|Spectral perturbation theory
Differentiation at repeated eigenvalues|Directional eigenvalue splitting|Symmetric matrix with repeated eigenvalue|Project perturbation to repeated eigenspace|Degenerate perturbation theory
Derivative of matrix exponential|L_exp(A,E)|Noncommuting A,E|Block-exponential Fréchet derivative, not exp(A)E|Matrix-function calculus
Derivative of matrix logarithm|L_log(A,E)|Spectrum avoids nonpositive real cut|Sylvester/integral derivative with branch conditions|Schur-based Fréchet algorithms
Derivative of singular values|D σ_j(A)|Simple positive singular value|u_jᵀA′v_j with repeated/zero warnings|SVD perturbation theory
Derivative of optimized value|D_θ min_x f(x,θ)|Unique regular minimizer; constraint qualifications if used|Envelope result including active constraints|Envelope/KKT differentiation
Derivative of root-finding algorithm|D_θ x*(θ), F(x*,θ)=0|Converged regular root; solver tolerance recorded|Differentiate mathematical root, not iteration count artifact|Implicit differentiation with residual bound
Differentiation through event time|D_θ τ where g(y(τ,θ),θ)=0|Transversal crossing|Include denominator g_y f and warn at grazing|Event sensitivity equations
Hybrid reset sensitivity|D y(t,θ) across an impact|Transversal event with differentiable reset|Saltation matrix, not ordinary chain rule alone|Hybrid variational equations
Adjoint derivative of ODE objective|D_θ Φ(y(T))+∫L dt|Smooth IVP and parameters|Adjoint boundary data and gradient checked against sensitivities|Continuous adjoint equations
Derivative of a PDE solution functional|D_θ J(u_θ), L_θu=f_θ|Well-posed PDE with fixed BC type|Include PDE and boundary parameter contributions|PDE adjoint method
Variable-order fractional derivative|D^{α(x)}f(x)|Definition and α(x) range specified|Include order-variation terms, not constant-order substitution|Variable-order nonlocal calculus
Fractional derivative on bounded periodic domain|(−Δ)^{α/2}f|Periodic definition; Fourier modes supplied|Eigenvalues ∥k∥^α and zero-mode convention|Spectral fractional operator
Malliavin derivative|D_s F for F=φ(W_T)|Brownian functional, smooth φ|D_sF=φ′(W_T)1_{s≤T}; random derivative type|Malliavin chain rule
Itô differential|df(t,X_t) for dX=b dt+σ dW|C² spatial and C¹ time regularity|Include quadratic-variation term|Itô formula
Quantum commutator derivation|δ_A(B)=[A,B]|Noncommuting finite operators|Verify Leibniz identity and preserve factor order|Noncommutative symbolic algebra
''')
add('Limits',r'''
Path-dependent bivariate quotient|lim_(x,y)→(0,0) x²y/(x⁴+y²)|Unrestricted real approach|Compare y=0 and y=x² to prove nonexistence|Curve witnesses
Multivariate removable rational limit|lim_(x,y)→0 P(x,y)/(x²+y²)^m|P vanishes to sufficient order|Uniform radial bound, not finite path sampling|Homogeneous degree analysis
Weighted directional blow-up profile|lim_{r↓0} f(r cos θ,r^k sin θ) uniformly in θ|Integer k≥2; degenerate angular denominator may vanish|Identify boundary angular layers rather than sample rays|Weighted blow-up with angular compactification
Constrained algebraic-curve limit|lim_(x,y)→0 f(x,y), y²=x³|Real branches and allowed side specified|Distinguish the two Puiseux branches|Algebraic parametrization
Boundary approach in a cone|lim_(x,y)→0 y/x on y=kx+o(x)|k fixed; x>0|Use the domain constraint rather than unrestricted DNE|Constrained asymptotics
Uniform parameter limit|lim_n→∞ x^n uniformly on domain D|Compare [0,1] and [0,r], r<1|Supremum error decides uniform convergence|Norm convergence
Boundary-layer double scaling|lim_ε↓0 exp(−x/ε) with x=εξ|ξ fixed versus x fixed|Retain inner and outer limits separately|Matched asymptotics
Noncommuting iterated limits|lim_x→0 lim_y→0 x²/(x²+y²) and reverse|Positive x,y|Return 1 and 0 and explain order dependence|Iterated evaluation
Joint parameter-path limit|lim_(n,a)→(∞,0) (1+a)^n|n integer; specify na→λ and na²→0|Return e^λ only under stated scaling|Logarithmic scaling theorem
Limsup and liminf of oscillatory sequence|limsup a_n, liminf a_n for a_n=(-1)^n+b/n|b real|Return ±1 with subsequence witnesses|Cluster-set analysis
Oscillation cluster interval|Cluster set of sin(1/x)+c as x→0|Real c|Return [c−1,c+1] rather than only DNE|Continuous phase subsequences
Dense rotation sequence|limsup sin(nα), α/(2π) irrational|Irrationality assumed, not inferred from decimal|Use density on unit circle|Kronecker density
Arithmetic residue-class sequence|lim a_n with a_n=F(n mod m)+g(n)|m positive integer; g→0|Limit exists iff residue values coincide|Finite residue decomposition
Stolz-Cesàro quotient|lim (Σ_{k≤n}f(k))/b_n|b_n strictly increasing to infinity|Prove increment-ratio hypotheses before using theorem|Discrete l’Hôpital
Regular variation quotient|lim_x→∞ L(tx)x^α/(L(x)x^α)|t>0; L slowly varying|Return 1 with explicit slow-variation assumption|Regular variation
Logarithmic scale hierarchy|lim_x→∞ exp((log x)^α)/x^β|Real α,β with x>1|Partition parameter plane including transition cases|Log-log dominant balance
Exponentially improved remainder limit|lim_x→∞ e^(x²)x^k(f(x)−S_opt(x))|f defined by saddle integral; optimal-truncation rule and sector supplied|Resolve Stokes multiplier beyond every algebraic order|Hyperasymptotic remainder analysis
Competing essential scales|lim_x↓0 exp(−1/x²+c/x^p)|p>0; c real|Classify p<2, p=2, p>2 and signs|Newton polygon of exponential scales
Gamma-ratio uniform asymptotics|lim_n→∞ n^(b−a)Γ(n+a)/Γ(n+b)|a,b in specified compact sets avoiding poles|Prove uniformity, not just fixed parameters|Uniform Stirling bounds
Coalescing special-function parameters|lim_b→a (pFq(a;z)−pFq(b;z))/(a−b)|Same nonvarying parameter arrays and analytic domain|Return parameter derivative and continuation conditions|Analytic parameter differentiation
Airy transition limit|ν^(1/3)J_ν(ν+sν^(1/3)) as ν→∞|s in a compact interval|Uniform Airy limit including scale constants|Turning-point asymptotics
Laplace concentration ratio|lim_λ→∞ ∫f e^(−λV)/∫e^(−λV)|Unique nondegenerate minimum; compact domain|Return f at minimizer with multiple-minimum warning|Laplace principle
Degenerate saddle concentration|Same ratio when V″(a)=0, V^(2m)(a)>0|Interior isolated even-order minimum|Correct λ^(−1/(2m)) normalization|Degenerate Laplace method
Saddle competition phase transition|lim_λ→∞ weighted integrals with equal minima|Finite minima with possibly unequal degeneracy|Include curvature/order weights, not arbitrary minimizer|Multi-saddle asymptotics
Distributional delta sequence|lim_ε↓0 ε/(π(x²+ε²))|Weak limit against compactly supported tests|Return δ₀, distinguish pointwise behavior|Approximate identity proof
Distributional oscillatory limit|lim_n→∞ sin(nx)|Test-function distribution topology|Return zero weakly despite pointwise nonconvergence|Riemann-Lebesgue lemma
Weak versus strong function limit|f_n(x)=sqrt(n)1_[0,1/n](x) in L²|Domain [0,1]|Weak limit zero; norms stay one so no strong convergence|Hilbert-space weak tests
Almost-sure stochastic limit|lim_n S_n/n for iid integrable X_k|Finite first moment and independence stated|Specify almost-sure mode and expectation limit|Strong law
Convergence in law scaling|sqrt(n)(mean X−μ)/σ|iid finite positive variance|Normal limiting distribution, not scalar limit|Central limit theorem
Convergence in probability failure|X_n independent Bernoulli(1/2)|Same probability space|No convergence in probability proved using non-Cauchy distances|Probabilistic Cauchy criterion
Abel boundary limit|lim_r↑1 Σa_n r^n versus Σa_n|Ordinary sum known convergent for Abel theorem|Do not infer ordinary convergence from Abel value alone|Abelian/Tauberian separation
Cesàro average limit|lim_N→∞ N⁻¹Σ_{n≤N}a_n|Bounded sequence with given structure|Label Cesàro limit distinctly from a_n limit|Summability calculus
Resolvent boundary value|lim_ε↓0 (x±iε)⁻¹|Tempered distributions|Return PV(1/x)∓iπδ(x)|Sokhotski-Plemelj formula
Complex sectorial essential limit|lim_z→0 exp(−1/z²)|Sector aperture and ray direction specified|Distinguish sectors of decay and growth|Complex phase analysis
Nontangential analytic boundary limit|lim_z→ζ f(z) inside Stolz cone|Bounded analytic f; specified boundary point|Do not replace by arbitrary unrestricted approach|Boundary function theory
Branch-cut lateral limit|lim_ε↓0 log(−a±iε)|a>0; principal log|Return log a±iπ with side labels|Branch tracking
Matrix power limit|lim_n A^n|Arbitrary finite square A|Use spectrum and Jordan blocks on unit circle|Jordan/Schur asymptotics
Matrix exponential long-time limit|lim_t→∞ exp(tA)|Finite real or complex A|Zero eigenvalues must be semisimple; unstable modes detected|Spectral projectors
Resolvent singular-parameter limit|lim_ε↓0 ε(A+εI)⁻¹|Zero eigenvalue may have Jordan chain|Projector only for semisimple zero; divergence otherwise|Laurent resolvent expansion
Singular perturbation inverse|lim_ε→0 (A+εB)⁻¹c|Rank-deficient A; compatibility varies|Finite solution, pole, or path dependence classified|Matrix pencil analysis
Operator strong versus norm limit|P_n projections onto first n coordinates in ℓ²|Infinite-dimensional Hilbert space|Strong limit I but norm distance one|Operator topology
Hausdorff set limit|lim_ε↓0 {x:g(x)≤ε}|Compact domains; continuous g|State set-limit topology and nonempty assumptions|Set convergence
Epi-limit of penalties|f_λ(x)=f(x)+λ dist(x,C)² as λ→∞|Closed C; continuous lower-bounded f|Limit is f+indicator_C in variational sense|Epi-convergence
Derivative-limit interchange failure|f_n(x)=sin(nx)/n|Real interval|f_n→0 uniformly but derivatives do not converge pointwise generally|Interchange hypothesis audit
Integral-limit concentration failure|f_n=n1_(0,1/n)|Lebesgue integration on [0,1]|Pointwise zero yet integrals one; reject dominated convergence|Uniform integrability audit
Series-limit interchange at boundary|lim_x↑1 Σ(-1)^(n−1)x^n/n|n starts at one|Endpoint sum justified by Abel theorem|Boundary interchange theorem
Parameter-dependent pole collision|lim_ε→0 ∫₋¹¹ dx/(x²+ε²)|ε real nonzero|Give blow-up rate π/abs(ε), not finite PV|Local singular scaling
Infinite-product limiting normalization|lim_N Γ(a)N^(1−a)∏_{n=1}^N(1+(a−1)/n)|a>0|Resolve gamma normalization exactly|Gamma product asymptotics
Floor-driven discontinuous approach|lim_x→∞ (floor(x+θ)−floor x)|0<θ<1|Show two subsequences; no continuous-variable limit|Fractional-part partition
Certified epsilon-delta modulus|For f(x)=x sin(1/x), find δ(ε) at zero|f(0)=0; ε>0|Produce valid quantified modulus, not only value zero|Symbolic inequality certificate
''')
add('Series',r'''
General hypergeometric summation|Σ_{n≥0} ∏(a_j)_n z^n/(∏(b_j)_n n!)|Arbitrary p,q; denominator parameters admissible|Convergence classification and named pFq representation|Ratio asymptotics and analytic continuation
Bilateral hypergeometric sum|Σ_{n∈ℤ} (a)_n/(b)_n z^n|Both tails and parameter poles checked|Separate convergence of positive and negative tails|Bilateral hypergeometric identities
Basic q-hypergeometric series|Σ (a;q)_n z^n/(q;q)_n|abs(q)<1; q not a root of unity|Use q-binomial product with convergence conditions|q-shifted factorial algebra
Bilateral q-series|Σ_{n∈ℤ}(a;q)_n z^n/(b;q)_n|Convergence annulus specified|Ramanujan-type identity only within annulus|Bilateral q-summation
Theta lattice Gaussian|Σ_{n∈ℤ} exp(−a(n+b)²)|a>0; b real|Poisson-dual representation with bounded tail|Theta modular transform
Multidimensional Epstein sum|Σ_{k∈ℤ^d\{0}}(kᵀQk)^(−s)|Q positive definite; Re s>d/2|Pole-aware continuation and convergent evaluation|Epstein zeta/Ewald splitting
Dirichlet L-series|Σ χ(n)/n^s|Character modulus and primitive status supplied|Identify character and distinguish pole from cancellation|Character decomposition and functional equation
Lerch transcendent series|Σ z^n/(n+a)^s|a avoids nonpositive integers; region in z supplied|Lerch Φ with endpoint conditions|Shifted polylogarithm recognition
Multiple zeta value|Σ_{n₁>…>n_k≥1}∏n_j^(−s_j)|Convergence conditions on partial exponent sums|Nested indexing and weight tracked|Multiple-zeta shuffle/stuffle reductions
Alternating Euler sums|Σ H_n^(r)(−1)^n/n^s|Positive integer r,s with convergence checked|Return colored multiple-zeta basis|Harmonic-sum algebra
Binomial reciprocal sum|Σ z^n/(n^p binom(2n,n))|p positive integer; radius and endpoints checked|Exact polylog/trig representation where available|Generating functions and differential recursion
Apéry-number generating sum|Σ A_n z^n, A_n=Σ_k binom(n,k)²binom(n+k,k)²|Complex z inside derived radius|Return recurrence/holonomic equation with initial terms|Creative telescoping
General rational telescoping|Σ R(n) where R rational with parameters|No pole at an integer in range|Rational antidifference or irreducible residual identified|Abramov summation
Hypergeometric telescoping|Σ t_n with rational t_(n+1)/t_n|Parameters avoid denominator zeros|Construct Gosper certificate when it exists|Gosper algorithm
Finite terminating hypergeometric identity|Σ_{n=0}^N (−N)_n(a)_n/((c)_n n!)|N nonnegative integer; no pole|Chu-Vandermonde result and exceptional parameters|Symbolic finite-sum theorem
Creative telescoping with outer parameter|S(m)=Σ_n F(m,n)|Hypergeometric kernel; boundary terms explicit|Recurrence in m plus initial data|Zeilberger algorithm
Rational generating function from recurrence|a_{n+r}=Σc_j a_{n+j}|Constant coefficients and initial values|Exact generating function and characteristic-pole analysis|Linear recurrence algebra
P-recursive generating function|Σ a_n z^n with polynomial-coefficient recurrence|Initial values sufficient|ODE plus singularity-controlled convergence disk|Holonomic sequence-to-function conversion
Algebraic generating function|Coefficients of Y=zφ(Y)|Analytic φ with φ(0)≠0|Lagrange coefficient formula and branch selection|Formal power-series inversion
Puiseux series branch|Expand y^m=P(x,y) near singular algebraic point|Branch specified or enumerate all local branches|Fractional powers and convergence sector|Newton-Puiseux algorithm
Logarithmic Frobenius series|Solve regular-singular ODE locally with resonant roots|Analytic coefficients; repeated/integer-separated exponents|Include log terms and recurrence compatibility|Frobenius method
Divergent asymptotic factorial series|Σ n! z^n as z→0|Sector specified; ordinary sum not defined except z=0|Label asymptotic/formal and optimal truncation|Gevrey asymptotics
Borel summation|Borel sum of Σa_n z^n|Analytic continuation and Laplace ray supplied|Singular rays and lateral ambiguities explicit|Borel-Laplace transform
Stokes jump of lateral sums|Compare S_+ and S_- across Borel pole|Same formal expansion and adjacent rays|Compute exponentially small difference|Resurgent contour residues
Cesàro summable divergent series|Σ(−1)^n and higher-order Cesàro families|Summability order stated|Never label generalized value ordinary convergence|Cesàro means
Abel-regularized divergent series|lim_r↑1 Σa_n r^n for oscillatory a_n|Abel limit exists|Regularization label with ordinary divergence status|Abel summation
Rearrangement-sensitive series|Permutations of a conditionally convergent real series|Permutation rule explicit and exhaustive|Detect changed sum; preserve absolute-convergence distinction|Riemann rearrangement analysis
Uniform convergence by majorants|Σ f_n(x) on specified D|Explicit M_n summable bound provided|Certificate uniform over entire D|Weierstrass M-test
Normal convergence of analytic series|Σ f_n(z) on complex compact subsets|Domain and compact majorants specified|Justify analytic limit and derivative interchange|Normal-family/majorant estimates
Parameter differentiation of series|∂_a Σ(a)_n z^n/n!|abs(z)<1 first; endpoints separately|Uniform compact convergence justifies derivative series|Locally uniform parameter bounds
Endpoint convergence of generalized power series|Σ n^α(log n)^β z^n|n≥2; unit-circle endpoints requested|Different tests at z=1 and other phases|Regular variation plus Dirichlet test
Lacunary power series|Σ z^(2^n)|Complex z; inside and on unit circle distinguished|Recognize natural boundary rather than continue across it|Hadamard gap theorem
Fourier series pointwise at jumps|Σ c_n exp(inx) for piecewise C¹ periodic f|One-sided values exist|Midpoint value at jump and Gibbs caveat|Dirichlet-Jordan theorem
Fourier series convergence in L²|Fourier expansion of square-integrable f|Equivalence classes modulo null sets|Parseval error and L² convergence, not pointwise promise|Hilbert-space projection
Eigenfunction Sturm-Liouville expansion|f=Σ⟨f,φ_n⟩φ_n|Self-adjoint BC and positive weight specified|Weighted norm and endpoint compatibility|Spectral expansion
Wavelet multiresolution series|f=Σ c_{j,k}ψ_{j,k}|Orthonormal wavelet family specified|Scale-wise energy and reconstruction bound|Wavelet basis truncation
Neumann operator series|Σ A^n b|Bounded operator; spectral/norm condition stated|Convergence and inverse only when hypotheses hold|Resolvent Neumann expansion
Dyson time-ordered series|Σ ordered integrals of A(t)|Noncommuting continuous matrices on finite interval|Preserve order and norm-tail bound|Time-ordering expansion
Magnus commutator series|log evolution for Y′=A(t)Y|Norm integral in sufficient convergence region|Correct commutator terms and truncation order|Magnus expansion
Infinite product through logarithms|∏(1+a_n)|Zero factors and log branches tracked|Separate zero product from nonzero convergence|Logarithmic convergence tests
Canonical Weierstrass product|∏E_p(z/a_n)|Specified zero sequence with exponent of convergence|Choose genus and uniform compact convergence|Canonical product construction
Euler product arithmetic series|∏_p(1−χ(p)p^(−s))⁻¹|Re s>1 for absolute convergence|Prime indexing, character and rearrangement justified|Unique factorization and absolute convergence
Poisson summation with distributions|Σ f(n)=Σ fhat(2πk)|Transform convention explicit; Schwartz f first|Correct 2π factors and extension conditions|Poisson summation
Euler-Maclaurin tail certificate|Tail Σ_{n>N}f(n)|Enough derivatives and integrable remainder bound|Explicit computable error, not guessed digits|Bernoulli correction with remainder
Alternating-series acceleration with proof|Σ(−1)^n a_n|Completely monotone or verified finite differences|Acceleration accompanied by valid remainder bound|Euler transform plus sign bounds
Continued-fraction representation of sum|Evaluate Stieltjes series via continued fraction|Positive moment measure and domain specified|Convergents bound value on admissible real domain|Stieltjes/Jacobi continued fractions
Random series convergence|Σ a_n X_n for independent centered X_n|Variance and tail assumptions specified|State almost-sure versus L² convergence conditions|Kolmogorov criteria
Matrix-valued power series|Σ C_n z^n with matrix coefficients|Finite matrices; chosen norm|Entrywise exact algebra and norm tail without commuting assumptions|Matrix coefficient algebra
Multivariate power-series convergence domain|Σ_{m,n≥0}c_mn x^m y^n|Specified bivariate coefficient formula|Domain of absolute convergence, not separate radii only|Horn ratios and logarithmic convexity
Certified decimal-to-constant conjecture|Given interval sum S, search relation among known constants|Height/degree bounds explicit; arbitrary precision inputs|Conjecture unless independently proved; relation survives higher precision|PSLQ plus symbolic proof obligation
''')
add('ODEs',r'''
Two-point nonlinear boundary problem|y″=f(x,y,y′), y(a)=A, y(b)=B|Smooth f; solution may be nonunique|Find branches and boundary residuals instead of one IVP guess|Adaptive collocation with continuation
Eigenvalue boundary ODE|−(py′)′+qy=λwy|p,w>0; separated self-adjoint BC|Eigenvalue intervals, node count and normalized eigenfunction|Sturm shooting plus spectral bracketing
Periodic-orbit boundary system|y′=f(y,μ), y(T)=y(0)|Unknown T; phase condition supplied|Orbit residual, period and trivial time-shift mode separated|Periodic collocation
Homoclinic connection|y′=f(y), y(±∞)=y_*|Hyperbolic saddle; chosen stable/unstable branches|Manifold matching and finite-domain truncation error|Boundary continuation
Heteroclinic connection|y′=f(y), y(−∞)=a, y(+∞)=b|Distinct hyperbolic equilibria|Correct stable/unstable endpoint subspaces|Projection boundary conditions
Delay retarded equation|y′(t)=f(t,y(t),y(t−τ))|τ>0; history φ on [−τ,0]|Respect history and propagated derivative discontinuities|Method of steps
State-dependent delay|y′=f(y(t),y(t−τ(y(t))))|Positive smooth delay; compatible history|Detect zero/negative delay and event crossings|Dense-output delay interpolation
Neutral delay equation|y′(t)=a y′(t−τ)+f(y(t))|History differentiable; neutral stability conditions|Propagate derivative history, not only state values|Neutral DDE stepping
Distributed-delay equation|y′=f(y)+∫₀^τ K(s)y(t−s)ds|Integrable kernel and history supplied|Quadrature/history error coupled to time step|History convolution quadrature
Advanced functional equation|y′(t)=y(t+τ)|τ>0; terminal/functional data supplied|Reject ordinary IVP interpretation; formulate proper global problem|Functional boundary solver
Caputo fractional IVP|D_C^α y=f(t,y), 0<α<1|Initial value given; weak start singularity allowed|Memory retained and definition explicit|Fractional convolution quadrature
Multi-term fractional ODE|Σa_j D_C^{α_j}y=f(t,y)|Orders and sufficient initial derivatives specified|Correct startup weights for every order|Multi-term convolution quadrature
Variable-order fractional ODE|D_C^{α(t)}y=f(t,y)|Exact variable-order convention supplied|No substitution into a constant-order solver|Variable-order product integration
Index-one differential-algebraic system|x′=f(x,z), 0=g(x,z)|g_z invertible; consistent initial state|Algebraic residual enforced at every step|Implicit residual DAE solver
Higher-index constrained pendulum|q′=v, v′=−g+λq, q·q=ℓ²|Consistent position and velocity|Constraint and energy drift bounded; λ recovered|Index reduction and projection
Differential complementarity system|x′=f(x,λ), 0≤λ ⟂ g(x)≥0|Contact/gap convention supplied|Complementarity and event consistency|Active-set time stepping
Impact/reset hybrid ODE|y′=f(y), y⁺=R(y⁻) at g(y)=0|Transversal event except explicit grazing tests|Locate event; apply reset once; preserve elapsed time|Root-located event integration
Zeno hybrid accumulation|Bouncing ball with restitution 0<e<1|Impact law and post-accumulation continuation stated|Detect finite accumulation time; avoid infinite event loop|Analytic event-tail completion
Filippov discontinuous sliding|y′∈F(y) across switching surface|Opposing vector fields and sliding convention given|Follow convex sliding field and classify escaping segments|Filippov differential inclusion
General differential inclusion|y′∈F(t,y)|Compact convex values; initial set specified|Enclose reachable set rather than one arbitrary trajectory|Set-valued integration
Itô stochastic differential equation|dX=b(X,t)dt+σ(X,t)dW|Coefficient regularity; seed and interpretation explicit|Strong/weak error and law checks|Milstein or stochastic Runge-Kutta
Stratonovich stochastic differential equation|dX=b dt+σ∘dW|Smooth diffusion vector fields|Correct drift conversion; manifold consistency|Stochastic midpoint integration
Jump-diffusion ODE|dX=b dt+σ dW+J dN|Poisson rate and jump law specified|Resolve jump times and continuous evolution separately|Event-driven jump simulation
Measure-driven impulsive equation|dy=f(t,y)dt+g(t,y)dμ|Atomic plus continuous finite measure; jump convention specified|Correct state jump map at atoms|Measure differential equations
Volterra integro-differential IVP|y′=f(t,y)+∫₀ᵗK(t,s)y(s)ds|Kernel weakly singular allowed|Memory term and singular quadrature error controlled|Product integration with history
Fredholm-coupled boundary ODE|y″=f(x,y)+λ∫ₐᵇK(x,s)y(s)ds|Boundary values; Fredholm compatibility checked|Solve global coupling, not causal history approximation|Collocation plus low-rank kernel
Complex analytic ODE continuation|dy/dz=f(z,y) along complex path|Analytic f; path avoids singularities|Path/sheet tracking and monodromy awareness|Complex continuation
Matrix Riccati evolution|P′=AᵀP+PA−PBR⁻¹BᵀP+Q|Symmetric Q,R; R positive definite|Symmetry preserved; blow-up distinguished from failure|Hamiltonian block linearization
Time-dependent Schrödinger system|iψ′=H(t)ψ|Hermitian H; normalized ψ₀|Norm/unitarity error measured|Unitary Magnus propagation
Hamiltonian long-time dynamics|q′=∂H/∂p, p′=−∂H/∂q|Separable or implicit Hamiltonian specified|Bound long-term energy error and preserve symplecticity|Symplectic splitting
Lie-group evolution|R′=RΩ(t), R∈SO(3)|Ω skew-symmetric; R₀ orthogonal|RᵀR=I and det R=1 preserved|Lie-group exponential integrator
Positive population/reaction dynamics|y′=S r(y), y≥0|Nonnegative reaction rates; stoichiometry supplied|Positivity and conserved linear totals verified|Positivity-preserving constrained stepping
Singularly perturbed slow-fast ODE|εx′=f(x,y), y′=g(x,y)|0<ε≪1; initial layer possible|Resolve initial layer and report ε-dependent error|Asymptotic-preserving implicit method
Turning-point canard continuation|εx′=y−x², y′=μ−x|ε small; μ parameter|Follow repelling slow branch using BVP, not naive forward trace|Canard continuation
Finite-time blow-up certification|y′=a y^p, a>0,p>1,y₀>0|Initial time and state supplied|Report exact blow-up time and stop reason|Comparison theorem and time compactification
Nonunique delayed departure|y′=abs(y)^α, y(0)=0|0<α<1|Parameterize equilibrium waiting-time family; do not assert uniqueness|Non-Lipschitz solution-family construction
Singular solution envelope|y=xy′+f(y′)|Smooth f; Clairaut-type equation|Include envelope and ordinary one-parameter family|Discriminant/envelope elimination
Complete implicit-ODE branch graph|F(x,y,p)=0, p=y′ at singular branch mergers|Algebraic F; enumerate all local continuations|Existing trace may stop correctly; new solver must enumerate ordinary, envelope and cusp branches with compatibility|Jet-space desingularization and branch graph
Regular-singular endpoint ODE|x²y″+xp(x)y′+q(x)y=0 near 0|Analytic p,q; selected endpoint branch|Indicial roots and logarithmic resonance classified|Frobenius boundary initialization
Irregular-singular Stokes ODE|y″=Q(x)y with irregular singularity|Complex sector and normalization specified|Sectorial solution and Stokes switching labeled|Asymptotic boundary matching
Parameter sensitivity system|S′=f_yS+f_θ|Initial sensitivity supplied|Sensitivities integrated with same error policy as state|Augmented variational equations
Floquet stability of periodic system|y′=A(t)y, A(t+T)=A(t)|Known period; dimension arbitrary|Monodromy eigenvalues with conditioning warnings|Fundamental-matrix propagation
Validated Lyapunov spectrum|All λ_j for nonlinear flow|Long-time averaging, transient and precision protocol given|Spectrum uncertainty and sum/divergence check|Continuous QR with convergence study
Bifurcation fold detection|f(y,μ)=0 with rank-loss in f_y|Equilibrium branch and parameter range given|Continue past turning point and classify nullspace|Pseudo-arclength augmented system
Hopf bifurcation certification|Equilibrium Jacobian has imaginary pair|Nondegeneracy and transversality checked|Frequency, crossing and first Lyapunov coefficient|Normal-form continuation
Inverse ODE parameter estimation|Fit θ from observations of y′=f(t,y,θ)|Noise model, bounds and identifiability specified|Residual, uncertainty and nonidentifiability reported|Adjoint least squares
Optimal-control boundary system|Minimize ∫L dt+Φ subject to y′=f(y,u)|Control constraints and endpoint data given|KKT/Pontryagin residual and control saturation|Direct collocation
Validated IVP enclosure|Enclose all y(t) from interval initial data|Lipschitz RHS; compact finite interval|Rigorous interval tube, not floating-point trace|Taylor models and interval Picard
High-order scalar ODE beyond order four|y^(m)=F(t,y,…,y^(m−1))|m≥5; m compatible initial values|Correct state reduction and derivative-order notation|Arbitrary-order state compiler
Arbitrary-dimension sparse ODE system|y′=f(t,y), y∈ℝ^N with N≫3|Sparse dependencies; selected observables for plotting|No 2D/3D state restriction; memory/time budgets explicit|Sparse Jacobian and Krylov implicit solver
''')
add('PDEs',r'''
Incompressible Navier-Stokes on obstacle domain|u_t+u·∇u=−∇p+νΔu, ∇·u=0|2D bounded domain with hole; no-slip and initial divergence-free data|Pressure constraint, mass and boundary residuals|Projection FEM/finite volume
Steady incompressible Stokes saddle system|−νΔu+∇p=f, div u=0|Inf-sup stable spaces; pressure gauge fixed|Velocity-pressure coupled residual and gauge uniqueness|Mixed finite elements
Darcy mixed flux system|q=−K∇p, div q=f|Anisotropic positive tensor K; flux/pressure BC|Local mass conservation and normal-flux continuity|Mixed H(div) formulation
Maxwell curl-conforming evolution|εE_t=curl H−J, μH_t=−curl E|3D vector fields; divergence constraints and PEC boundary|Preserve divergence and tangential boundary conditions|Yee/Nédélec discretization
MHD divergence-constrained flow|Fluid conservation coupled to induction equation|div B=0; consistent boundary flux|No spurious magnetic monopoles; energy balance|Constrained transport
Elasticity vector displacement|ρu_tt=div(C:ε(u))+f|Tensor C positive on symmetric strain; curved 3D domain|Rigid-body modes and traction conditions handled|Vector FEM
Nearly incompressible elasticity|−div(2με(u))+∇p=f, div u+p/λ=0|λ≫μ; displacement/traction BC|Avoid volumetric locking|Mixed displacement-pressure method
Piezoelectric coupled PDE|div σ=0, div D=0 with electroelastic coupling|Material tensors and electric/mechanical BC supplied|Coupled reciprocity and charge conservation|Mixed multiphysics FEM
Thermoelasticity with feedback|ρu_tt=div σ(T,u), T_t=κΔT+coupling|Material constants thermodynamically consistent|Energy transfer between heat and deformation|Coupled implicit stepping
Nonlinear shell on curved midsurface|Surface displacement equilibrium with bending|Metric and curvature prescribed|Geometry-aware membrane/bending residual|Shell FEM
Biharmonic plate on irregular domain|Δ²u=f|Clamped or simply supported BC; nonrectangular domain|Both required boundary conditions enforced|Mixed biharmonic formulation
Cahn-Hilliard on curved domain|u_t=Δ(−ε²Δu+F′(u))|No-flux BC; 2D/3D nonrectangular domain|Mass conserved and free energy decreases|Mixed energy-stable FEM
Surface reaction-diffusion|u_t=DΔ_Γu+f(u)|Closed triangulated surface Γ|Laplace-Beltrami geometry and surface mass|Surface FEM
Evolving-surface transport|Material u_t+u div_Γv=DΔ_Γu|Moving surface velocity given|Geometric conservation law under mesh motion|Evolving surface FEM
Laplace-Beltrami eigenproblem|−Δ_Γφ=λφ|Compact surface with metric; normalization specified|Zero mode and geometric multiplicities|Surface spectral solve
Fractional-space diffusion|u_t=−(−Δ)^s u|0<s<1; exterior values, not merely boundary trace|Specify spectral versus restricted operator|Nonlocal discretization
Fractional-time diffusion|D_C^αu=κΔu|0<α<1; initial field and spatial BC|Startup singularity and full temporal memory|Convolution quadrature PDE
Space-time fractional transport|D_t^αu+v·∇u=−κ(−Δ)^s u|Both operator definitions and exterior data supplied|Separate memory and nonlocal-space errors|Coupled nonlocal solver
Variable-order anomalous diffusion|D_t^{α(x,t)}u=div(K∇u)|Order convention, bounds and initial field given|No constant-order FFT shortcut|Variable-order history discretization
Nonlocal peridynamic elasticity|ρu_tt(x)=∫_Ω C(x,y)(u(y)−u(x))dy+f|Horizon and volume constraints supplied|Momentum balance and local-limit convergence|Horizon-aware integral discretization
Boltzmann kinetic equation|f_t+v·∇_x f=Q(f,f)|Phase space x,v; collision law supplied|Mass, momentum, energy and positivity|Discrete velocity collision solver
Vlasov-Poisson phase-space dynamics|f_t+v·∇_x f−∇φ·∇_v f=0, −Δφ=ρ−ρ₀|Phase-space and neutrality data given|Charge conservation and field self-consistency|Semi-Lagrangian plus Poisson solve
Vlasov-Maxwell dynamics|Kinetic f coupled to E,B|Charge-compatible initial data|Gauss law and particle-field energy|Charge-conserving kinetic discretization
Radiative transfer in angle|I_t+ω·∇I+σI=∫k(ω,ω′)I(ω′)dω′+S|Spatial and angular BC; positive scattering kernel|Angular quadrature and particle balance|Discrete ordinates
Fokker-Planck on configuration space|ρ_t=−div(bρ)+div(D∇ρ)|Positive-semidefinite diffusion; probability BC|Nonnegative density with unit mass|Conservative positivity-preserving discretization
Schrödinger-Poisson self-consistency|iψ_t=−Δψ+φψ, −Δφ=abs(ψ)²−ρ₀|Complex ψ; gauge and spatial BC fixed|Norm conservation and coupled energy|Split-step plus elliptic solve
Gross-Pitaevskii vortex dynamics|iψ_t=(−Δ+V+g abs(ψ)²−ΩL_z)ψ|Complex 2D/3D field; trapping and BC given|Phase winding, norm and vortex core resolution|Gauge-aware complex split-step
Dirac spinor evolution|i∂_tψ=(−iα·∇+mβ+V)ψ|Spinor dimension and Clifford matrices specified|Spinor structure and probability conservation|Staggered/unitary spinor method
Gauge-covariant diffusion|u_t=(∇−iA)²u|Complex field; gauge-related data supplied|Gauge covariance verified under A→A+∇χ|Link-variable discretization
Yang-Mills classical field evolution|D_μF^{μν}=0|Non-Abelian gauge group; Gauss constraint initialized|Gauge constraint and group-valued variables preserved|Lattice gauge evolution
Hamilton-Jacobi viscosity solution|u_t+H(∇u)=0 with nonsmooth data|Convex Hamiltonian; state-constraint boundary specified|Viscosity/entropy selection after characteristic crossing|Monotone Godunov level-set scheme
Static anisotropic eikonal|sqrt(∇TᵀM(x)∇T)=1|Positive-definite M; source set supplied|Causal viscosity solution on irregular domain|Ordered upwind method
Obstacle variational inequality|min(−Δu−f,u−ψ)=0|Dirichlet BC; obstacle compatible|Complementarity and contact region identified|Primal-dual active set
American-option free boundary|max(V_t+LV−rV,payoff−V)=0|Terminal payoff; financial parameters mathematical only|Early-exercise region and inequality residual|Backward complementarity solver
Stefan moving-phase boundary|T_t=κΔT with latent-heat interface law|Two-phase initial geometry; interface temperature fixed|Interface speed matches heat-flux jump|Enthalpy/front tracking
Hele-Shaw free boundary|Δp=0 inside fluid, V_n=−∂_np|Surface-tension and injection data supplied|Moving topology and volume balance|Boundary integral/front tracking
Muskat porous-medium interface|Interface velocity from two-fluid Darcy flow|Density contrast and boundary geometry supplied|Correct stable/unstable regime and interface continuation|Nonlocal interface integral equation
Mean-curvature flow|V_n=−H|Smooth initial hypersurface; singularity policy supplied|Area decrease and topology handling|Level-set curvature scheme
Willmore flow|V_n=−Δ_ΓH−H(abs(A)²−H²/2)|Closed smooth surface; curvature convention fixed|Bending-energy decrease and fourth-order stability|Parametric surface FEM
Ricci flow on a surface|∂_tg=−2Kg|Positive metric; normalization choice given|Evolve metric, not a scalar Cartesian heatmap|Discrete conformal geometry
Monge-Ampère convex solution|det D²u=f>0|Convex domain; admissible boundary data|Convex branch selected; determinant alone insufficient|Monotone wide-stencil method
Fully nonlinear Bellman equation|sup_a{−tr(A_aD²u)+b_a·∇u+c_au−f_a}=0|Uniform ellipticity and boundary conditions|Control policy and viscosity consistency|Policy iteration
Isaacs minimax PDE|inf_a sup_b L_{a,b}u=0|Game controls and boundary/terminal data fixed|Minimax order preserved; saddle residual|Monotone game-policy solve
Mixed-type transonic PDE|y u_xx+u_yy=0 on mixed-sign y domain|Tricomi-compatible boundary data|Treat elliptic/hyperbolic regions separately|Mixed-type domain decomposition
Time-space mixed leading derivative|u_xt=f(x,t,u,u_x,u_t)|Data along intersecting characteristic curves|Compatibility at intersection; no invented ordinary IVP|Goursat integral formulation
Multi-time ultrahyperbolic equation|u_xx+u_yy−u_tt−u_ss=0|Admissible nonstandard data; well-posedness constraints stated|Flag ill-posed ordinary Cauchy specification|Fourier admissibility analysis
Stochastic heat equation|du=κΔu dt+σ(u)dW|Noise covariance, dimension and interpretation supplied|Random-field law and mesh-dependent noise scaling|Stochastic Galerkin stepping
Stochastic conservation law|du+div F(u)dt=σ(u)dW|Entropy notion and noise law specified|Entropy inequality with stochastic correction|Stochastic finite volume
PDE-constrained inverse coefficient problem|Infer K(x) from div(K∇u)=f observations|Positive K; regularization and data error specified|Identifiability, adjoint gradient and uncertainty|Regularized PDE optimization
Validated PDE enclosure|Enclose u for reaction-diffusion with interval data|Well-posed dissipative PDE; finite time|Rigorous spatial truncation and time error bounds|Interval semigroup/Taylor bounds
''')
add('Vectors',r'''
Arbitrary-dimensional vector expressions|v,w∈ℝ^n, n≥4; evaluate dot products and linear combinations|Dimension is symbolic or chosen finite n|Dimension checks; algebra works even without direct nD drawing|Dimension-generic typed vector IR
Complex Hermitian inner product|⟨v,w⟩=Σconj(v_j)w_j|Complex vectors; convention linear in second slot|Conjugate symmetry and positive norm|Complex vector scalar types
Indefinite Lorentz inner product|g(v,w)=−v₀w₀+Σ_{j=1}³v_jw_j|Signature and time orientation supplied|Classify timelike, null and spacelike vectors|Metric-aware vector algebra
Weighted inner-product projection|Project v onto span columns of U under SPD metric G|U may be rank deficient|Projection residual G-orthogonal to span|Metric QR/SVD
Oblique projection between subspaces|Project onto U along V|Direct-sum condition or failure detected|P²=P; image U and kernel V|Subspace decomposition
Exterior wedge product|v₁∧…∧v_k in ℝ^n|k≤n; oriented basis supplied|Antisymmetry and zero for dependent vectors|Exterior-algebra coefficient representation
Hodge dual|⋆ω for a k-form in dimension n|Metric and orientation supplied|Correct signature-dependent ⋆⋆ sign|Metric exterior algebra
Interior contraction|ι_vω|Vector and k-form in same chart|Graded product rule and degree reduction|Exterior contraction
Geometric Clifford product|vw=v·w+v∧w|Metric signature given; multivectors allowed|Noncommutative associative multiplication|Clifford algebra engine
Rotor action|v′=R v R̃|Even unit multivector; chosen signature|Norm-preserving rotation with double-cover sign|Geometric-algebra rotors
Quaternion spatial rotation|v′=q v q⁻¹|Unit quaternion; vector as pure quaternion|Composition order and q↔−q equivalence|Quaternion algebra
Dual-quaternion rigid motion|Transform point by normalized dual quaternion|Unit/Study constraints enforced|Rotation and translation compose correctly|Dual-quaternion geometry
Spherical vector basis conversion|v=v_r e_r+v_θ e_θ+v_φ e_φ|Polar-angle convention stated; chart singularities marked|Basis vectors vary with position; round-trip conversion|Moving orthonormal frame
Cylindrical vector basis conversion|v_r e_r+v_φ e_φ+v_z e_z|r>0; axis handled separately|Correct azimuthal orientation and singular-axis policy|Coordinate-frame transformation
Nonorthogonal basis components|v=Σv^i e_i with oblique e_i|Independent basis; Gram matrix available|Covariant and contravariant components distinguished|Dual-basis construction
Gradient in arbitrary metric|grad_g f=g⁻¹df|Chart and smooth nondegenerate metric supplied|Coordinate-invariant direction and metric norm|Riemannian musical isomorphisms
Divergence with volume form|div_g v=(sqrt(abs(det g)))⁻¹∂_i(sqrt(abs(det g))v^i)|Smooth metric and vector components|Recover spherical divergence without Cartesian assumption|Volume-form divergence
Curl on oriented Riemannian 3-manifold|curl_g v=(⋆d v♭)♯|Three dimensions; metric orientation supplied|Basis/metric factors and orientation sign|Exterior-form curl
Vector Laplacian convention|Compare rough and Hodge Laplacians on v|Curved manifold; sign convention explicit|Curvature term distinguished by Weitzenböck identity|Connection versus Hodge operator
Parallel transport|∇_{γ′}v=0 along γ|Metric/connection and starting vector supplied|Metric norm preserved; transport depends on path|Connection transport ODE
Holonomy around closed loop|Transport a tangent vector around γ|Curved surface and loop orientation given|Return net rotation and curvature comparison|Loop transport and curvature integration
Geodesic exponential map|Exp_p(v)|Complete neighborhood or cut-locus policy|Initial geodesic matches p,v; injectivity limits marked|Geodesic shooting
Geodesic logarithm map|Log_p(q)|Possible multiple geodesics/cut locus|Return branch or set with ambiguity warning|Geodesic boundary-value solve
Frenet frame degeneracy|T,N,B and torsion of γ(s)|Regular curve; curvature may vanish|Do not divide by zero curvature|Frame switching at inflections
Bishop rotation-minimizing frame|Frame along a regular spatial curve|Tangent nonzero; initial normal supplied|No artificial twist through zero curvature|Parallel normal-frame transport
Vector-field pushforward|Φ_*v=DΦ v under nonlinear Φ|Local diffeomorphism with domains specified|Evaluate field at inverse-mapped location|Tangent-map coordinate transform
Covector pullback|Φ*α=α∘DΦ|Map need not be invertible|Correct transpose action and domain|Cotangent pullback
Tangent vector projection to constraint manifold|Project v to ker Dh(x)|Regular constraints h=0|Dh v_tan=0 and least-distance property|Constraint QR projector
Manifold retraction|Retract tangent step v onto sphere/Stiefel manifold|Chosen retraction and domain supplied|Constraint exactly restored with local first-order agreement|Normalization or polar retraction
Vector-field Helmholtz decomposition|F=grad φ+curl A+H|Bounded domain with specified BC and topology|Gauge fixed; harmonic component retained|Hodge decomposition
Conservative field with holes|Find potential for F on multiply connected Ω|Curl-free field; loop generators supplied|Check all periods before asserting global potential|Cohomology obstruction test
Divergence-free vector potential|Find A with curl A=F|Domain topology and gauge supplied|Flux obstructions and gauge nonuniqueness stated|Vector Poisson plus topology constraints
Topological degree of boundary field|deg(F/∥F∥,∂Ω)|No boundary zeros; oriented compact region|Integer degree with certified nonvanishing boundary|Winding/solid-angle degree
Poincaré index at isolated zero|Index of planar or 3D vector-field zero|Isolating neighborhood; no other zeros|Integer index robust under mesh refinement|Boundary degree computation
Separatrix topology|Trace stable/unstable manifolds and their connections|Hyperbolic equilibria; field domain specified|Do not connect curves across singularities or unverified gaps|Invariant-manifold meshing
Field-line null degeneracy|Classify nonhyperbolic field zero|Jacobian has zero/imaginary eigenvalues|Report linear classification inconclusive; use nonlinear terms|Center-manifold normal forms
Finite-time stretching field|FTLE from flow-map deformation tensor|Time window, direction and norm fixed|Derivative-based stretching with trajectory error control|Cauchy-Green tensor
Lagrangian coherent structures|Extract material transport barriers from flow|Finite-time flow and method criteria supplied|Distinguish heuristic FTLE ridges from proved barriers|Variational LCS diagnostics
Stream surface through seed curve|Advect entire seed curve in 3D field|Seed transverse to field; adaptivity specified|Surface topology and stretching tracked|Adaptive streamline triangulation
Streakline in unsteady field|Locus of particles released from fixed source over time|Release interval and observation time fixed|Differentiate streakline from instantaneous streamline|Time-dependent particle family
Pathline with moving coordinate frame|Particle motion observed in rotating/translating frame|Frame trajectory and angular velocity supplied|Include frame velocity; distinguish vector components|Time-dependent frame kinematics
Vector spherical-harmonic decomposition|Expand tangent field on sphere|Orthonormal convention and bandwidth supplied|Separate toroidal/poloidal modes and energy|Vector spherical harmonics
Divergence-free interpolation|Interpolate sampled field preserving div F=0|Scattered samples with compatible flux|Interpolation residual and divergence bounds|Solenoidal radial basis functions
Curl-free interpolation|Interpolate gradient field from samples|Consistency/noise model stated|Interpolant curl-free by construction|Potential-based radial basis functions
Uncertain vector cone arithmetic|Propagate interval magnitudes/directions through operations|Correlated uncertainty distinguished from independent intervals|Enclosure contains every admissible vector|Interval/affine vector arithmetic
Cross product outside 3D|Generalized cross product of n−1 vectors in ℝ^n|Oriented inner-product space|Output orthogonal determinant vector; no binary 4D cross product claim|Hodge dual of wedge
Barycentric vector coordinates|Coordinates of p in n-simplex|Affinely independent vertices or degeneracy detected|Coordinates sum to one; containment via signs|Affine simplex solve
Vector-valued special function semantics|Interpret exp(v), ζ(v), v!|User must select componentwise or specified algebraic definition|Never silently choose incompatible multiplication|Explicit operator-semantics typing
Vector inequality cones|v≽_K w for orthant or Lorentz cone K|Cone specified; no total vector ordering assumed|Membership and boundary classification|Convex-cone predicates
Tensor contraction with vector slots|T(v₁,…,v_k) and partial contractions|Tensor variance and dimensions given|Correct free indices and no arbitrary component flattening|Indexed tensor algebra
''')
add('Matrices',r'''
Rectangular exact linear solve|AX=B, A∈ℚ^{m×n}|Arbitrary m,n; compatibility not assumed|Rank, particular solution and nullspace or inconsistency certificate|Fraction-free elimination
Symbolic determinant with parameters|det A(θ) for n≥3|Polynomial/rational entries; denominator domain tracked|Exact determinant and singular parameter locus|Bareiss elimination
Rank stratification by parameters|rank A(θ) over real parameter space|Polynomial entries; real assumptions supplied|Partition exceptional varieties, not generic rank only|Minor ideals and case splitting
Nullspace with exact algebraic entries|ker A over algebraic number field|Exact minimal polynomials/embeddings supplied|Basis and exact zero residual|Algebraic-field elimination
Moore-Penrose pseudoinverse|A⁺ for rectangular rank-deficient A|Real/complex field specified|Four Penrose equations and rank tolerance if numerical|SVD or exact rank factorization
Weighted least squares|min_x (Ax−b)*W(Ax−b)|W positive definite; rank may be deficient|Residual orthogonality, minimum-norm convention|Weighted QR/SVD
Nonnegative least squares|min_{x≥0}∥Ax−b∥²|Finite real data; tolerance supplied|KKT complementarity and residual|Active-set NNLS
Total least squares|Minimize perturbations to [A,b] subject to perturbed Ax=b|Uncertainty weights and uniqueness conditions given|Distinguish ill-posed/no finite minimizer cases|Augmented SVD
QR factorization with pivoting|AP=QR for m×n A|Real/complex; rectangular supported|Orthogonality, triangularity and rank estimate|Householder QR
Cholesky with definiteness certificate|A=LL*|Hermitian input; parameter conditions or intervals|Positive-definiteness certified or failed pivot explained|Exact/interval Cholesky
Indefinite LDL factorization|PAP*=LDL*|Hermitian indefinite matrix|Handle 2×2 pivot blocks and inertia|Bunch-Kaufman/exact congruence
Singular value decomposition|A=UΣV*|Arbitrary finite rectangular A|Ordered nonnegative singular values and reconstruction bound|Bidiagonalization SVD
Polar decomposition|A=UH|Square or rectangular; rank deficient allowed|H positive semidefinite; partial-isometry ambiguity stated|SVD polar factor
Real Schur form|A=QTQᵀ|Real nonnormal A|1×1 and 2×2 blocks; residual and orthogonality|QR Schur algorithm
Complex Jordan structure|A=PJP⁻¹ over exact field|Exact entries; approximate Jordan form not promised|Jordan chain lengths and exact reconstruction|Nullity sequence of powers
Rational canonical form|A=P C P⁻¹ over ℚ|Exact rational square matrix|Invariant factors without adjoining eigenvalues|Polynomial Smith form
Generalized eigenvalue pencil|Av=λBv|B may be singular; regular pencil first|Finite/infinite eigenvalues and pencil regularity|QZ decomposition
Singular matrix pencil structure|A−λB with det identically zero|Exact entries; rectangular pencil allowed|Left/right minimal indices, not fake eigenvalues|Kronecker canonical structure
Simultaneous diagonalization|Find Q with QᵀA_jQ diagonal for every j|Finite commuting family of real symmetric matrices|Shared eigenbasis and necessity of commutation checked|Successive invariant-eigenspace refinement
Polynomial eigenvalue problem|Σ_{j=0}^d λ^j A_j v=0|Matrix polynomial; leading coefficient may be singular|Linearization preserves finite/infinite structure|Companion/structured linearization
Matrix exponential of defective A|exp(tA)|Arbitrary n; repeated eigenvalues allowed|Jordan polynomial terms or stable Schur result|Scaling-squaring Padé
Matrix logarithm branch classification|Find X with exp X=A|A invertible; real versus complex answer requested|Principal branch conditions and nonexistence of real log handled|Schur logarithm plus branch analysis
Fractional matrix power|A^α|Exponent and spectral branch cut supplied|Do not exponentiate entries independently|Schur-Parlett functional calculus
Matrix square-root multiplicity|X²=A|Singular/defective and real/complex cases distinguished|Return selected branch or classify absence/multiplicity|Block Schur/Sylvester recursion
Matrix trigonometric functions|sin A, cos A|Noncommuting products not simplified falsely|sin²A+cos²A=I and residual checks|Block exponential/Schur methods
General analytic matrix function|f(A) from analytic scalar f|Spectrum lies inside analytic domain|Repeated-eigenvalue derivatives included|Hermite interpolation/contour calculus
Sylvester equation|AX+XB=C|A,B square of different sizes allowed|Uniqueness iff spectra A and −B disjoint|Bartels-Stewart
Continuous Lyapunov equation|AX+XA*+Q=0|A Hurwitz; Q Hermitian|Hermitian solution and PSD check when Q PSD|Schur Lyapunov solve
Discrete Lyapunov equation|AXA*−X+Q=0|Spectral radius A<1|Convergent Stein solution and residual|Discrete Schur solve
Algebraic Riccati equation|A*P+PA−PBR⁻¹B*P+Q=0|Stabilizability/detectability conditions; R SPD|Select stabilizing solution, not arbitrary polynomial root|Hamiltonian invariant subspace
Generalized Sylvester pair|AX+YB=C, DX+YE=F|Compatible shapes and regularity stated|Both residuals and solvability conditions|Generalized Schur pair
Kronecker product operator|Solve (A⊗B+C⊗D)x=b|Large factors; product too big to materialize|Correct vectorization convention and matrix-free residual|Kronecker-aware iterative solve
Hadamard versus matrix multiplication|A∘B versus AB with symbolic entries|Shapes checked for each operator|Distinct algebra and derivative semantics|Typed matrix operator IR
Block matrix Schur complement|Invert [[A,B],[C,D]]|Explicit pivot invertibility; alternate pivot if needed|No cancellation assuming commuting blocks|Noncommutative block elimination
Sparse linear solve|Ax=b for large sparse A|Sparsity pattern and numerical tolerances given|Fill/memory report and backward error|Sparse LU/Krylov preconditioning
Toeplitz structured solve|T(c,r)x=b|Consistent first entry; stability conditions checked|Use structure and report breakdown|Levinson or stable structured factorization
Circulant diagonalization|Cx=b for n-cycle convolution matrix|Fourier convention; zero frequency eigenvalues possible|FFT solution with singular-frequency compatibility|Discrete Fourier diagonalization
Tridiagonal eigenproblem|Eigenpairs of symmetric tridiagonal T|Real diagonal/subdiagonal; repeated values possible|Eigenvalue isolation and orthogonality|Sturm bisection plus inverse iteration
Matrix condition-number certificate|κ₂(A) or certified norm bounds|Nonsingular A; interval or exact data|Sensitivity distinguished from residual size|Singular-value bounds
Verified interval linear solve|Enclose all x satisfying Ax=b for interval A,b|Regularity may fail|Certified enclosure or explicit inconclusive result|Krawczyk/Rump verification
Low-rank update inverse|Solve (A+UCV*)x=b|A invertible; update may become singular|Small-system singularity detected|Woodbury with rank checks
Rank-one secular eigen update|Eigenvalues of D+ρuuᵀ|D real diagonal; repeated entries handled|Interlacing roots and deflation|Secular equation solver
Matrix completion|Recover low-rank X from selected entries|Sampling mask, noise and rank/penalty supplied|No uniqueness claim without identifiability evidence|Nuclear-norm/alternating minimization
Nearest positive-semidefinite matrix|min_{X≽0}∥X−A∥_F|Hermitian target; optional fixed diagonal separate|PSD and projection optimality|Spectral clipping/alternating projections
Orthogonal Procrustes|Min_Q∥AQ−B∥_F, QᵀQ=I|Optional det Q=1 constraint explicit|Reflection versus rotation cases distinguished|Cross-covariance SVD
Smith normal form over integers|UAV=diag(d₁,…,d_r,0)|Integer entries; unimodular U,V|d_j divides d_(j+1), exact reconstruction|Integer gcd elimination
Hermite normal form lattice basis|H=UA or AV depending convention|Integer matrix; row/column convention fixed|Unimodularity and canonical pivot residues|Exact lattice elimination
Matrix over finite field|Solve AX=B mod p|p prime or extension field specified|No real-number division or tolerance|Finite-field Gaussian elimination
Quaternion matrix solve|AX=B with quaternion entries|Left/right module convention explicit|Respect multiplication order and quaternion rank|Quaternion-to-complex structured embedding
Tropical matrix algebra|A⊗x with max-plus addition/multiplication|Semiring convention and infinities supplied|Tropical eigenvalue is maximum cycle mean|Max-plus graph algorithms
''')
# Each ID denotes one mathematical operation/acceptance contract, not one coefficient choice.
import subprocess,hashlib,re
COMMIT='aabbdfc1c0bc681070b6f649ed1b2fd20f7dcf5e' # Pinned audited source baseline, not the generator's future checkout.
SOURCES={
 'Integrals':['src/calculus/integrate.ts','src/calculus/feynman.ts','src/calculus/definite.ts','src/calculus/specialIntegrals.ts','src/calculus/transforms/fourier.ts'],
 'Derivatives':['src/symbolic/differentiate.ts','src/calculus/differentiate.ts','src/calculus/fractional.ts'],
 'Limits':['src/calculus/limit.ts','src/calculus/asymptotic.ts','src/plugins/vector-rows/calculus.ts'],
 'Series':['src/calculus/series.ts','src/calculus/seriesSum.ts','src/calculus/powerSeries.ts','docs/mockups/series-limits/engine.ts'],
 'ODEs':['src/plugins/ode-fields/notation.ts','src/plugins/ode-fields/equation.ts','src/plugins/ode-fields/integrator.ts','src/plugins/ode-fields/implicit-trace.ts','src/plugins/ode-fields/system3.ts'],
 'PDEs':['src/plugins/ode-fields/pde.ts','src/plugins/ode-fields/shocks.ts','src/plugins/ode-fields/stiff.ts'],
 'Vectors':['src/plugins/vector-rows/syntax.ts','src/plugins/vector-rows/calculus.ts','src/plugins/vector-rows/symbolic.ts'],
 'Matrices':['src/plugins/vector-rows/matrix.ts']}
PREFIX=dict(zip(DATA,['INT','DER','LIM','SER','ODE','PDE','VEC','MAT']))
GAP={
 'Integrals':'General parameterized exact result, branch/convergence conditions or non-scalar integration semantics beyond the inspected scalar integration paths; special instances may already work.',
 'Derivatives':'Requested generalized derivative object, topology or operator semantics is beyond the inspected scalar expression differentiator; composing current partial derivatives is insufficient for this contract.',
 'Limits':'Requested multidimensional, topological, stochastic, operator or uniform asymptotic contract exceeds an ordinary scalar one-variable limit value; inspect special scalar subcases separately.',
 'Series':'Requested summation/discrete-analysis certificate or generalized series type exceeds the inspected ordinary series and antiderivative fallbacks; individual identities may already be recognizable.',
 'ODEs':'Requested global boundary, memory, constraint, stochastic, geometric or certified-analysis contract is not established by a finite numerical initial-value trace.',
 'PDEs':'Requested geometry, field type, constraint, nonlocal operator or specialized solution concept exceeds the inspected structured-grid scalar evolution/system paths; a related local equation is not full coverage.',
 'Vectors':'Requested dimension, algebra, metric, topology or geometric object exceeds ordinary Cartesian 2D/3D vector/field row semantics.',
 'Matrices':'Requested arbitrary-size operation/field is outside the inspected 2×2 real plane-map row interface, including its new 2×2 determinant support.'}
records=[]
for cat,items in DATA.items():
 for i,r in enumerate(items,1):
  r.update(id=f'{PREFIX[cat]}-{i:02}',category=cat,baseline_commit=COMMIT,gap_requirement=GAP[cat],evidence_files=SOURCES[cat],verification_status='source_scoped_generalization_target',runtime_probe=None)
  if cat=='Matrices':r['verification_status']='row_interface_gap';r['runtime_probe']='gap-probes.unit.test.ts: arbitrary-size row rejection; specific operation not executed'
  if (cat,i) in [('Vectors',1),('ODEs',49)]:r['verification_status']='row_interface_gap';r['runtime_probe']='gap-probes.unit.test.ts: dimension/order rejection'
  if cat=='Vectors':
   for key in ['generalized_problem','assumptions','acceptance']:r[key]=re.sub(r'\bv\b','v⃗',r[key]);r[key]=re.sub(r'\bw\b','w⃗',r[key])
  r['new_work_required']=r['title']+' — '+r['acceptance']
  r['test_protocol']='Choose an admissible instance and a boundary/invalid instance; compare to the acceptance oracle. Test parameter limits and source/save/undo. Mark numeric-only output Numerical; theorem conditions must accompany Exact.'
  records.append(r)
assert len(records)==400
assert len({r['id'] for r in records})==400
assert len({r['title'].casefold() for r in records})==400
assert len({r['generalized_problem'] for r in records})==400
(ROOT/'catalogue.json').write_text(json.dumps(dict(schema_version=1,date='2026-12-07',baseline_commit=COMMIT,scope='400 generalized coverage targets; not 400 individually executed failures',problems=records),ensure_ascii=False,indent=2))
keys=['id','category','title','generalized_problem','assumptions','acceptance','proposed_method','new_work_required','verification_status','runtime_probe','baseline_commit']
with (ROOT/'catalogue.csv').open('w',newline='',encoding='utf-8-sig') as f:
 w=csv.DictWriter(f,fieldnames=keys,extrasaction='ignore');w.writeheader();w.writerows(records)
md=['# 400 generalized coverage targets','',f'Baseline: `{COMMIT}`. Exactly 50 entries per category.','', 'These are parameterized problem specifications, not 400 solved examples or 400 reproduced bugs. An entry is missing when its full acceptance contract is unavailable, even if a simpler instance works. Source inspection and interface tests are distinguished below. Read AUDIT.md before treating any target as a confirmed engine failure.','']
for cat,items in DATA.items():
 md+=['## '+cat,'']
 for r in items:
  md += [f"### {r['id']} — {r['title']}",'',f"**Problem family:** {r['generalized_problem']}",'',f"**Assumptions/data:** {r['assumptions']}",'',f"**Acceptance oracle:** {r['acceptance']}",'',f"**Expansion route:** {r['proposed_method']}",'',f"**Evidence status:** {r['verification_status']}; see {', '.join('`'+p+'`' for p in r['evidence_files'])}.",'']
(ROOT/'CATALOGUE.md').write_text('\n'.join(md))
# Self-contained searchable reader; no server, script download, or remote math service.
payload=json.dumps(records,ensure_ascii=False).replace('</','<\\/')
page='''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>400 coverage targets</title><style>body{font:16px system-ui;max-width:1100px;margin:24px auto;padding:0 18px;color:#203245;background:#f7f9fc}header{position:sticky;top:0;background:#f7f9fc;padding:12px 0}input,select{font:inherit;padding:8px;max-width:90%}article{background:white;border:1px solid #dae0e8;border-radius:8px;padding:18px;margin:14px 0}h2{font-size:19px;margin:0 0 12px}.tag{font-size:13px;color:#446889}dt{font-weight:600;margin-top:12px}dd{margin:5px 0;white-space:pre-wrap;overflow-wrap:anywhere}small{color:#536173}</style><header><h1>400 generalized coverage targets</h1><p>50 in each category · source-scoped audit · not 400 executed failures</p><input id="q" aria-label="Search" placeholder="Search equation, method or topic"><select id="cat" aria-label="Category"><option value="">All categories</option></select><p id="count"></p></header><main id="list"></main><script>const records=PAYLOAD;const cat=document.getElementById('cat'),q=document.getElementById('q'),list=document.getElementById('list');for(const name of new Set(records.map(r=>r.category))){let o=document.createElement('option');o.value=name;o.textContent=name;cat.append(o);}function draw(){let chosen=records.filter(r=>(!cat.value||cat.value===r.category)&&JSON.stringify(r).toLowerCase().includes(q.value.toLowerCase()));document.getElementById('count').textContent=chosen.length+' / 400 targets';list.replaceChildren();for(const r of chosen){let a=document.createElement('article'),h=document.createElement('h2');h.textContent=r.id+' · '+r.title;a.append(h);let tag=document.createElement('small');tag.textContent=r.category+' · '+r.verification_status;a.append(tag);let d=document.createElement('dl');for(const [label,key] of [['Generalized problem','generalized_problem'],['Assumptions / data','assumptions'],['Acceptance check','acceptance'],['Proposed method','proposed_method'],['Coverage evidence','gap_requirement']]){let t=document.createElement('dt'),v=document.createElement('dd');t.textContent=label;v.textContent=r[key];d.append(t,v);}a.append(d);list.append(a);}}q.oninput=draw;cat.onchange=draw;draw();</script></html>'''.replace('PAYLOAD',payload)
(ROOT/'index.html').write_text(page)
# Stable, per-file evidence hash manifest, so later upstream work cannot silently change the audit.
manifest={}
for f in sorted({f for files in SOURCES.values() for f in files}):
 p=Path(f);content=p.read_bytes();manifest[f]={'sha256':hashlib.sha256(content).hexdigest(),'lines':len(content.splitlines()),'url':f'https://github.com/daguitarman55555-byte/DesModder/blob/{COMMIT}/{f}'}
(ROOT/'source-manifest.json').write_text(json.dumps(manifest,indent=2))
report={'total':len(records),'per_category':dict(collections.Counter(r['category'] for r in records)),'unique_titles':len({r['title'] for r in records}),'unique_problem_forms':len({r['generalized_problem'] for r in records}),'verification_status':dict(collections.Counter(r['verification_status'] for r in records)),'mathematical_independence':'Editorial review; lexical checks cannot certify semantic independence','full_solver_runs':0}
(ROOT/'validation.json').write_text(json.dumps(report,indent=2))
print(json.dumps(report,indent=2))
