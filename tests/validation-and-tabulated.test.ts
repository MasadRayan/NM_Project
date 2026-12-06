import { describe, expect, it } from "vitest";
import { parseFunctionExpression, parseConstantExpression } from "@/lib/parser";
import { integrateTrapezoid, integrateTrapezoidTabulated } from "@/lib/trapezoid";
import { integrateSimpson13, integrateSimpson13Tabulated } from "@/lib/simpson13";
import { integrateSimpson38, integrateSimpson38Tabulated } from "@/lib/simpson38";
import { MAX_N } from "@/lib/validate";

describe("Validation, Edge Cases, and Tabulated Data", () => {
  it("handles n = 1 for Trapezoidal Rule", () => {
    const res = integrateTrapezoid((x) => x * x, 0, 1, 1);
    expect(res.status.code).toBe("OK");
    expect(res.value).toBeCloseTo(0.5, 12);
    expect(res.evals).toBe(2);
  });

  it("rejects odd n for Simpson 1/3 and suggests an even n", () => {
    const res = integrateSimpson13((x) => x * x, 0, 1, 5);
    expect(res.value).toBeNull();
    expect(res.status.code).toBe("INVALID_N");
    expect(res.status.suggestedN).toBe(6);
  });

  it("rejects n = 4 for Simpson 3/8 and suggests a multiple of 3", () => {
    const res = integrateSimpson38((x) => x * x, 0, 1, 4);
    expect(res.value).toBeNull();
    expect(res.status.code).toBe("INVALID_N");
    expect(res.status.suggestedN).toBe(6);
  });

  it("rejects n <= 0, non-integer n, and n > MAX_N", () => {
    expect(integrateTrapezoid((x) => x, 0, 1, 0).status.code).toBe("INVALID_N");
    expect(integrateTrapezoid((x) => x, 0, 1, -4).status.code).toBe("INVALID_N");
    expect(integrateTrapezoid((x) => x, 0, 1, 2.5).status.code).toBe("INVALID_N");
    expect(integrateTrapezoid((x) => x, 0, 1, MAX_N + 1).status.code).toBe("MAX_N_EXCEEDED");
  });

  it("handles very large n up to MAX_N accurately", () => {
    const res = integrateSimpson13((x) => Math.exp(x), 0, 1, MAX_N, {
      lightweight: true,
    });
    expect(res.status.code).toBe("OK");
    expect(res.evals).toBe(MAX_N + 1);
    expect(Math.abs(res.value! - (Math.E - 1))).toBeLessThan(1e-12);
  });

  it("handles reversed limits by swapping and negating the integral", () => {
    const forward = integrateSimpson13((x) => x * x, 0, 2, 6);
    const reversed = integrateSimpson13((x) => x * x, 2, 0, 6);

    expect(reversed.status.code).toBe("SWAPPED_LIMITS");
    expect(reversed.swapped).toBe(true);
    expect(reversed.value).toBeCloseTo(-forward.value!, 12);
  });

  it("handles equal limits by returning 0", () => {
    const res = integrateSimpson13((x) => Math.sin(x), 1.5, 1.5, 6);
    expect(res.status.code).toBe("EQUAL_LIMITS");
    expect(res.value).toBe(0);
    expect(res.evals).toBe(0);
  });

  it("rejects invalid and unsafe expressions", () => {
    expect(parseFunctionExpression("").ok).toBe(false);
    expect(parseFunctionExpression("x = 5").ok).toBe(false);
    expect(parseFunctionExpression("unknownFn(x)").ok).toBe(false);
    expect(parseFunctionExpression("y + 2").ok).toBe(false);
    expect(parseFunctionExpression("sin(").ok).toBe(false);
  });

  it("parses constant expressions like pi, pi/4, and e - 1", () => {
    const piRes = parseConstantExpression("pi");
    expect(piRes.ok && Math.abs(piRes.value - Math.PI) < 1e-15).toBe(true);

    const eRes = parseConstantExpression("e - 1");
    expect(eRes.ok && Math.abs(eRes.value - (Math.E - 1)) < 1e-15).toBe(true);

    const badRes = parseConstantExpression("x + 1");
    expect(badRes.ok).toBe(false);
  });

  it("integrates uniformly spaced tabulated data and rejects incompatible or non-uniform grids", () => {
    // 7 points => n = 6 intervals, compatible with all 3 rules; f(x) = x^2 on [0, 3] => exact 9
    const uniformPoints = [0, 0.5, 1, 1.5, 2, 2.5, 3].map((x) => ({
      x,
      y: x * x,
    }));

    const trap = integrateTrapezoidTabulated(uniformPoints);
    const s13 = integrateSimpson13Tabulated(uniformPoints);
    const s38 = integrateSimpson38Tabulated(uniformPoints);

    expect(trap.status.code).toBe("OK");
    expect(s13.status.code).toBe("OK");
    expect(s38.status.code).toBe("OK");
    expect(s13.value).toBeCloseTo(9, 12);
    expect(s38.value).toBeCloseTo(9, 12);

    // 5 points => n = 4 intervals: valid for Trapezoid & Simpson 1/3, INVALID for Simpson 3/8
    const fourIntervals = [0, 0.5, 1, 1.5, 2].map((x) => ({ x, y: x * x }));
    expect(integrateSimpson13Tabulated(fourIntervals).status.code).toBe("OK");
    expect(integrateSimpson38Tabulated(fourIntervals).status.code).toBe("INVALID_N");

    // Non-uniform spacing must be rejected (never invent points)
    const nonUniform = [
      { x: 0, y: 0 },
      { x: 0.5, y: 0.25 },
      { x: 1.2, y: 1.44 },
      { x: 2.0, y: 4.0 },
    ];
    expect(integrateTrapezoidTabulated(nonUniform).status.code).toBe("NON_UNIFORM_DATA");
  });
});
