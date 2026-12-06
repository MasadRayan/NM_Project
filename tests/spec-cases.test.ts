import { describe, expect, it } from "vitest";
import { parseFunctionExpression } from "@/lib/parser";
import { integrateTrapezoid } from "@/lib/trapezoid";
import { integrateSimpson13 } from "@/lib/simpson13";
import { integrateSimpson38 } from "@/lib/simpson38";
import { computeErrorMetrics } from "@/lib/errors";
import { runComparisonExperiment } from "@/lib/experiments";

function evalExpr(expr: string): (x: number) => number {
  const parsed = parseFunctionExpression(expr);
  if (!parsed.ok) throw new Error(parsed.error);
  return parsed.evaluate;
}

describe("Spec Test Table — Analytical & Convergence Cases", () => {
  it("x^2 on [0, 1] -> 1/3 (polynomial accuracy)", () => {
    const f = evalExpr("x^2");
    const exact = 1 / 3;

    const trap = integrateTrapezoid(f, 0, 1, 12);
    const s13 = integrateSimpson13(f, 0, 1, 2);
    const s38 = integrateSimpson38(f, 0, 1, 3);

    expect(trap.status.code).toBe("OK");
    expect(trap.evals).toBe(13);
    expect(Math.abs(trap.value! - exact)).toBeLessThan(2e-3);

    // Simpson's rules are exact for quadratics
    expect(Math.abs(s13.value! - exact)).toBeLessThan(1e-14);
    expect(Math.abs(s38.value! - exact)).toBeLessThan(1e-14);
  });

  it("x^3 on [0, 2] -> 4 (Simpson 1/3 and 3/8 exact for cubics)", () => {
    const f = evalExpr("x^3");
    const exact = 4;

    const s13 = integrateSimpson13(f, 0, 2, 2);
    const s38 = integrateSimpson38(f, 0, 2, 3);
    const trap = integrateTrapezoid(f, 0, 2, 100);

    expect(Math.abs(s13.value! - exact)).toBeLessThan(1e-13);
    expect(Math.abs(s38.value! - exact)).toBeLessThan(1e-13);
    expect(Math.abs(trap.value! - exact)).toBeLessThan(1e-3);
  });

  it("sin(x) on [0, pi] -> 2 (smooth trigonometric)", () => {
    const f = evalExpr("sin(x)");
    const exact = 2;

    const trap = integrateTrapezoid(f, 0, Math.PI, 48);
    const s13 = integrateSimpson13(f, 0, Math.PI, 48);
    const s38 = integrateSimpson38(f, 0, Math.PI, 48);

    expect(Math.abs(trap.value! - exact)).toBeLessThan(1e-3);
    expect(Math.abs(s13.value! - exact)).toBeLessThan(1e-6);
    expect(Math.abs(s38.value! - exact)).toBeLessThan(1e-6);
  });

  it("exp(x) on [0, 1] -> e - 1 (convergence study: O(h^2) vs O(h^4))", () => {
    const f = evalExpr("exp(x)");
    const exact = Math.E - 1;

    const exp = runComparisonExperiment(
      f,
      0,
      1,
      exact,
      "true",
      "e - 1",
      undefined,
      [6, 12, 24, 48, 96]
    );

    // Observed order for Trapezoidal should be close to 2
    const trapOrder = exp.results.trapezoid[4].observedOrder!;
    expect(trapOrder).toBeGreaterThan(1.95);
    expect(trapOrder).toBeLessThan(2.05);

    // Observed order for Simpson 1/3 and 3/8 should be close to 4
    const s13Order = exp.results.simpson13[3].observedOrder!;
    const s38Order = exp.results.simpson38[3].observedOrder!;
    expect(s13Order).toBeGreaterThan(3.9);
    expect(s13Order).toBeLessThan(4.1);
    expect(s38Order).toBeGreaterThan(3.9);
    expect(s38Order).toBeLessThan(4.1);

    // All three methods use n + 1 evaluations on the same grid
    for (let i = 0; i < exp.grid.length; i++) {
      const n = exp.grid[i];
      expect(exp.results.trapezoid[i].evals).toBe(n + 1);
      expect(exp.results.simpson13[i].evals).toBe(n + 1);
      expect(exp.results.simpson38[i].evals).toBe(n + 1);
    }
  });

  it("1/(1+x^2) on [0, 1] -> pi/4 (rational function)", () => {
    const f = evalExpr("1 / (1 + x^2)");
    const exact = Math.PI / 4;

    const s13 = integrateSimpson13(f, 0, 1, 24);
    const s38 = integrateSimpson38(f, 0, 1, 24);

    expect(Math.abs(s13.value! - exact)).toBeLessThan(1e-7);
    expect(Math.abs(s38.value! - exact)).toBeLessThan(1e-7);
  });

  it("x on [-1, 1] -> 0 (cancellation, zero reference -> relative error unavailable)", () => {
    const f = evalExpr("x");
    const res = integrateTrapezoid(f, -1, 1, 6);
    expect(Math.abs(res.value!)).toBeLessThan(1e-14);

    const err = computeErrorMetrics(res.value, 0, "true", "0");
    expect(err.absoluteError).toBeLessThan(1e-14);
    expect(err.relativeError).toBeNull();
    expect(err.percentageError).toBeNull();
    expect(err.relativeNote).toMatch(/zero/i);
  });

  it("sin(50*x) on [0, 1] -> (1 - cos(50))/50 (oscillation, coarse vs fine)", () => {
    const f = evalExpr("sin(50*x)");
    const exact = (1 - Math.cos(50)) / 50;

    const coarse = integrateSimpson13(f, 0, 1, 6);
    const fine = integrateSimpson13(f, 0, 1, 600);

    // Coarse grid misses oscillations badly (relative error > 100%)
    expect(Math.abs(coarse.value! - exact) / Math.abs(exact)).toBeGreaterThan(1);
    // Fine grid resolves oscillations accurately
    expect(Math.abs(fine.value! - exact)).toBeLessThan(1e-5);
  });

  it("Step function (0 for x < 0.3, 1 otherwise) on [0, 1] -> 0.7 (reduced convergence)", () => {
    const f = evalExpr("x < 0.3 ? 0 : 1");
    const exact = 0.7;

    const fine = integrateTrapezoid(f, 0, 1, 1000);
    expect(Math.abs(fine.value! - exact)).toBeLessThan(2e-3);

    const s13Fine = integrateSimpson13(f, 0, 1, 1000);
    expect(Math.abs(s13Fine.value! - exact)).toBeLessThan(2e-3);
  });

  it("1/x on [-1, 1] -> MUST flag singularity, NEVER return 0 (both even and odd n)", () => {
    const f = evalExpr("1 / x");

    // Even n hits x = 0 directly
    const evenTrap = integrateTrapezoid(f, -1, 1, 6);
    expect(evenTrap.value).toBeNull();
    expect(evenTrap.status.code).toBe("SINGULARITY_DETECTED");

    // Odd n skips x = 0 and would symmetrically cancel to 0 if not caught
    const oddTrap = integrateTrapezoid(f, -1, 1, 5);
    expect(oddTrap.value).toBeNull();
    expect(oddTrap.status.code).toBe("SINGULARITY_DETECTED");

    const s13 = integrateSimpson13(f, -1, 1, 6);
    expect(s13.value).toBeNull();
    expect(s13.status.code).toBe("SINGULARITY_DETECTED");

    const s38 = integrateSimpson38(f, -1, 1, 9);
    expect(s38.value).toBeNull();
    expect(s38.status.code).toBe("SINGULARITY_DETECTED");
  });
});
