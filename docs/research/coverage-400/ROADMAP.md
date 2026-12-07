# Shared work that expands the 400 contracts

The catalogue is a backlog, not a promise to solve every mathematical problem. These are suggested dependency stages for Rafael to prioritize; no production default is selected.

1. **Typed mathematical objects and assumptions.** Add dimensions, scalar field (real/complex/finite), vector/matrix shape, metric/coordinate chart, branch/basepoint, convergence topology and solution concept. Reject ambiguous exp(vector), unconstrained matrix products and unspecified fractional derivatives. Start in the parser/row adapter and shared symbolic tree rather than encoding new meaning only in a renderer.
2. **Arbitrary finite matrices.** Replace the fixed Entries tuple with a general matrix model while preserving the 2×2 plane-map behavior. Add exact row reduction/rank/nullspace and numerical QR/SVD first. These unlock solves, projections, pseudoinverse, fitting and many sensitivities. Use Schur-based matrix functions and Sylvester solvers next. Integer/finite-field/quaternion/tropical cases need separate scalar algebras.
3. **Assumption-aware proofs and certificates.** Use domain/sign/rank constraints, interval bounds, symbolic residuals and exceptional-parameter partitions. Distinguish exact symbolic, certified interval, numerical and conjectured outputs. Include explicit invalid-input tests, not just happy-path answer matches.
4. **Generalized sums and asymptotics.** Share recurrence/holonomic infrastructure across integration and summation; add rational antidifferences, Gosper/Zeilberger, Euler-Maclaurin error bounds and convergence/domain proof objects. Formal, asymptotic, Borel, Abel and ordinary sums must remain different types.
5. **Generalized integrals and derivatives.** Introduce complex paths, distributions, measures, function-space variations and noncommuting objects only with their assumptions. Special-function recognition should return exact representations even when elementary reduction fails; certified numerical evaluation is an additional layer. Existing Feynman integration and fractional operators are reusable subsets.
6. **Global ODE interfaces.** Add BVP/periodic collocation, continuation, event/reset records, DAE consistent initialization and history objects. Then memory/fractional/stochastic and manifold solvers can share the core without being falsely compiled as ordinary scalar IVPs. Full branch enumeration should extend the existing implicit tracer rather than replace its working fold handling.
7. **Spatial geometry and PDE constraints.** Add mesh/domain/boundary objects, mixed vector fields, gauges and conservative transfer between grids. Separate phase-space, nonlocal, moving-surface, stochastic and variational-inequality operators. Reuse the current structured-grid path for its supported cases; irregular geometry needs additional discretization.
8. **Geometry-aware vector algebra.** Coordinate/metric and exterior-algebra objects unlock curved gradients, moving frames, transport, topological diagnostics and higher-dimensional algebra. Keep nD computation separate from choosing a 2D/3D projection to draw.

## Useful first acceptance milestones

- MAT-01/03/05/09/12: generic exact solves, rank conditions, pseudoinverse, QR and SVD.
- LIM-01/06/10/14/50: multivariable witnesses, uniformity, cluster bounds, discrete quotient theorem and explicit modulus.
- SER-13/14/16/44/50: algorithmic summation certificates, tail error bounds and exactness discipline.
- INT-13/14/23/25: regularization semantics and exact high-dimensional moment/domain checks.
- DER-12/21/31/32/33/34: implicit, variational and computational-graph derivatives.
- ODE-01/03/06/14/17/49: boundary, periodic, delay, DAE, reset and arbitrary-order compilers.
- PDE-02/03/13/33/45: mixed constraints, local flux conservation, curved geometry, inequalities and mixed leading derivative data.
- VEC-01/02/05/06/15/26: dimensions, inner products, projections, exterior products, dual bases and geometric transformations.

## Admission test before marking a target covered

The generalized problem must parse or have an explicit supported input adapter; satisfy the specified domain/BC/initial-data assumptions; compute the requested object; produce its certificate or declared error model; draw only mathematically justified objects; preserve typing, save/load, undo/redo and disable behavior; and pass the boundary/exception tests. A renderer alone does not complete the problem.
