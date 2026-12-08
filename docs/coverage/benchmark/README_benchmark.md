# 40-case symbolic solver benchmark

- symbolic_benchmark_40.md: full mathematical documentation and worked solutions.
- benchmark_cases.json: machine-readable case index, input and expected LaTeX blocks, complete derivations and rule specifications. These are not executable ASTs.
- verify_symbolic_benchmark.py: independent numerical regression script (Python 3, mpmath).
- verification_report.json: actual per-case results.

Run: python -m pip install mpmath
Then: python verify_symbolic_benchmark.py

All 40 primary cases passed 155 numerical checks with 50-digit working precision. The code evaluates antiderivative derivatives, reduced definite quadratures, ODE/PDE residuals and initial/boundary conditions. It does not run DesModder, automatically discover the solutions, validate every possible parameter, or prove identities symbolically. The mathematical derivations are in the Markdown file.
