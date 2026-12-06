# Interactive Numerical Integration Calculator and Visualizer

Course: CSE 4746 Numerical Methods Lab, Project 06 (IIUC, Dept. of CSE)

## 1. Goal

Build an interactive web app that approximates definite integrals, visualizes the approximation, compares methods, and analyzes error and convergence. Only three algorithms are used, as required:

1. Trapezoidal Rule (any n >= 1)
2. Simpson's 1/3 Rule (n must be even)
3. Simpson's 3/8 Rule (n must be a multiple of 3)

No other numerical methods and no optional advanced features. All three rules are implemented from scratch (libraries only for parsing, plotting, CSV).

## 2. Tech Stack

| Part | Choice | Reason |
|---|---|---|
| App | Next.js + TypeScript + Tailwind | Familiar stack, fast to build |
| Backend | None (runs in browser) | Instant updates when inputs change |
| Expression parsing | math.js (parse and compile only) | Safe, no `eval` |
| Algorithms | Own TypeScript functions | Required by the spec |
| Plots | Plotly.js | Zoom, pan, legend, log axes, PNG export |
| CSV | PapaParse | Import and export |
| Tests | Vitest | Automates the spec test table |
| Deploy | Vercel | Live demo link |

## 3. Formulas (from the spec)

With h = (b - a)/n, x_i = a + i*h, f_i = f(x_i):

- Trapezoidal: T = h * [ (f0 + fn)/2 + sum(f_i), i = 1..n-1 ]
- Simpson 1/3: S = (h/3) * [ f0 + fn + 4*sum(f_i, odd i) + 2*sum(f_i, even interior i) ]
- Simpson 3/8: S = (3h/8) * [ f0 + fn + 3*sum(f_i, i not divisible by 3) + 2*sum(f_i, interior i divisible by 3) ]

Global truncation order (smooth functions): O(h^2) for trapezoidal, O(h^4) for both Simpson rules.

## 4. Code Structure

```
src/
  lib/
    parser.ts        safe expression parsing, allowed functions
    validate.ts      limits, n rules, reversed/equal limits, CSV spacing
    trapezoid.ts
    simpson13.ts
    simpson38.ts
    reference.ts     analytical presets + estimated reference
    errors.ts        absolute, relative, percentage, observed order, refinement estimate
    experiments.ts   refinement runs (n = 6, 12, 24, 48, 96), method comparison
    export.ts        CSV and PNG export
  components/
    Calculator, Plot, Compare, Convergence, TabulatedData, Learn
tests/
  one test file per case in the spec table
```

Each algorithm returns one result object:
`{ value, nodes, fValues, weights, contributions, evals, status }`

## 5. Pages

1. **Calculator**
   - Inputs: function, a, b, method, n (or desired h, show the adjusted h)
   - Output: h, nodes, f values, weights, weighted contributions, result, reference, errors, evaluation count, time, status
   - Step-by-step calculation view
2. **Plot**
   - Function curve with labeled axes, interval and nodes
   - Shaded trapezoids, quadratic segments (1/3), cubic segments (3/8)
   - Positive and negative contributions in different colors
   - Integral of |f(x)| computed separately if geometric area is shown
   - Zoom, pan, legend, slider for n that updates live
3. **Compare and Convergence**
   - All three methods on the same grid: n = 6, 12, 24, 48, 96 (all divisible by 2 and 3)
   - Comparison table: result, errors, evaluations, time
   - Plots of approximation and absolute error vs n and vs h (log axes)
   - Observed order and refinement estimate
4. **Tabulated Data**
   - CSV import of uniformly spaced values
   - Use actual spacing, never invent points
   - Reject incompatible Simpson rules, or offer a valid option that the user must confirm
5. **Learn and Application**
   - Formulas, geometric meaning, assumptions, advantages, limits of each rule
   - One practical application: work from a force-distance function (state units and assumptions)
   - Short worked examples

Export: results as CSV, graphs as PNG.

## 6. Error Metrics

- Absolute error: E = |Q - I|
- Relative error: |Q - I| / |I| (only when I is far from zero)
- Percentage error: 100 * relative error
- Observed order: p = log(E(h)/E(h/2)) / log(2) (only when both errors are positive and above round-off)
- Refinement estimate: |Q(h/2) - Q(h)| / (2^p - 1), with p = 2 (trapezoidal) or p = 4 (Simpson)

Reference value:
- True error: analytical value (presets for test functions, or typed by the user)
- Estimated error: Simpson 1/3 with a very large n, clearly labeled "estimated reference" with method, n and tolerance
- Refinement estimates are never presented as guaranteed bounds

## 7. Must-Have Rules

- Reversed limits: swap and change the sign. Equal limits: return 0.
- Reject invalid n (Simpson 1/3 needs even n, Simpson 3/8 needs multiple of 3, n must be a positive integer) or offer a valid n with explicit confirmation.
- Flag NaN, Infinity, undefined values and suspected singularities. Never replace them silently.
- 1/x on [-1, 1] must be flagged as a singularity, never shown as 0. (Even n puts a node at x = 0, odd n cancels symmetrically, both are misleading.)
- Zero error: handle separately on log plots, observed order unavailable.
- Reference near zero: show absolute error, mark relative error unavailable.
- Label every error as true (analytical) or estimated.
- Keep quadrature n separate from plot resolution.
- Set a maximum n and show a message when the limit is reached.
- Use double precision. Measure evaluations and time only around the quadrature, not plotting or I/O.

## 8. Test Table

| Function and interval | Expected | Purpose |
|---|---|---|
| x^2 on [0, 1] | 1/3 | Polynomial accuracy |
| x^3 on [0, 2] | 4 | Simpson exact for cubics |
| sin(x) on [0, pi] | 2 | Smooth trigonometric |
| exp(x) on [0, 1] | e - 1 | Convergence study |
| 1/(1+x^2) on [0, 1] | pi/4 | Rational function |
| x on [-1, 1] | 0 | Cancellation, zero reference |
| sin(50x) on [0, 1] | (1 - cos(50))/50 | Oscillation, coarse sampling |
| Step: 0 for x < 0.3, 1 otherwise, on [0, 1] | 0.7 | Discontinuity, reduced convergence |
| 1/x on [-1, 1] | Diverges | Flag singularity, not 0 |
| Invalid n, reversed/equal limits, invalid expression | Proper status | Validation |

Also test: tabulated data cases, n = 1, odd n for Simpson 1/3, n = 4 for Simpson 3/8, very large n.
For each test record: input, expected result, actual result, tolerance, observation.

## 9. Build Order

1. Setup project, parser, validation, three algorithms, unit tests for all spec cases
2. Error metrics, reference values, evaluation counter, timing
3. Calculator page and plot
4. Compare and convergence page
5. Tabulated data page, learn page, application, CSV/PNG export
6. Polish and deploy
7. Report, user guide, slides, demo rehearsal

Finish steps 1 and 2 completely first. They carry most of the marks.

## 10. Deliverables

- Functional software (deployed link)
- Source code (organized, documented, dependencies listed)
- Project report (math foundations, design, implementation, experiments, limitations)
- Testing results (cases, reference values, error and performance comparison)
- User documentation (installation, usage, examples)
- Presentation and live demo

## 11. Likely Viva Questions

- Why is Simpson's rule exact for cubics even though it fits quadratics?
- Why is the global error O(h^4) but the local error O(h^5)?
- Why does the observed order drop for the step function and sin(50x)?
- Why does the error stop decreasing at very large n?
- Why is a refinement estimate not a guaranteed bound?
- Why must n be even for Simpson 1/3 and a multiple of 3 for Simpson 3/8?
- Why do all three methods use n + 1 function evaluations on the same grid?
