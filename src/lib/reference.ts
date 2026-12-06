import type { PresetFunction, ReferenceMeta } from "./types";
import { integrateSimpson13 } from "./simpson13";

export const PRESET_FUNCTIONS: PresetFunction[] = [
  {
    id: "x2",
    name: "x^2 on [0, 1]",
    expression: "x^2",
    aExpr: "0",
    bExpr: "1",
    a: 0,
    b: 1,
    analyticalValue: 1 / 3,
    analyticalLabel: "1/3",
    purpose: "Polynomial accuracy (exact for Simpson's rules)",
    category: "spec",
  },
  {
    id: "x3",
    name: "x^3 on [0, 2]",
    expression: "x^3",
    aExpr: "0",
    bExpr: "2",
    a: 0,
    b: 2,
    analyticalValue: 4,
    analyticalLabel: "4",
    purpose: "Simpson's rules are exact for cubics",
    category: "spec",
  },
  {
    id: "sinx",
    name: "sin(x) on [0, pi]",
    expression: "sin(x)",
    aExpr: "0",
    bExpr: "pi",
    a: 0,
    b: Math.PI,
    analyticalValue: 2,
    analyticalLabel: "2",
    purpose: "Smooth trigonometric function",
    category: "spec",
  },
  {
    id: "expx",
    name: "exp(x) on [0, 1]",
    expression: "exp(x)",
    aExpr: "0",
    bExpr: "1",
    a: 0,
    b: 1,
    analyticalValue: Math.E - 1,
    analyticalLabel: "e - 1",
    purpose: "Classic convergence study",
    category: "spec",
  },
  {
    id: "rational",
    name: "1/(1 + x^2) on [0, 1]",
    expression: "1 / (1 + x^2)",
    aExpr: "0",
    bExpr: "1",
    a: 0,
    b: 1,
    analyticalValue: Math.PI / 4,
    analyticalLabel: "pi/4",
    purpose: "Smooth rational function (approximating pi/4)",
    category: "spec",
  },
  {
    id: "odd_cancel",
    name: "x on [-1, 1]",
    expression: "x",
    aExpr: "-1",
    bExpr: "1",
    a: -1,
    b: 1,
    analyticalValue: 0,
    analyticalLabel: "0",
    purpose: "Signed cancellation & zero reference (relative error unavailable)",
    category: "spec",
  },
  {
    id: "oscillatory",
    name: "sin(50*x) on [0, 1]",
    expression: "sin(50*x)",
    aExpr: "0",
    bExpr: "1",
    a: 0,
    b: 1,
    analyticalValue: (1 - Math.cos(50)) / 50,
    analyticalLabel: "(1 - cos(50))/50",
    purpose: "High-frequency oscillation & coarse sampling failure",
    category: "spec",
  },
  {
    id: "step",
    name: "Step at x = 0.3 on [0, 1]",
    expression: "x < 0.3 ? 0 : 1",
    aExpr: "0",
    bExpr: "1",
    a: 0,
    b: 1,
    analyticalValue: 0.7,
    analyticalLabel: "0.7",
    purpose: "Discontinuity & reduced convergence order",
    category: "spec",
  },
  {
    id: "singularity",
    name: "1/x on [-1, 1] (Singularity)",
    expression: "1 / x",
    aExpr: "-1",
    bExpr: "1",
    a: -1,
    b: 1,
    analyticalValue: null,
    analyticalLabel: "Diverges",
    purpose: "Must flag singularity, never report 0",
    category: "spec",
    notes: "Even n hits x = 0 directly; odd n cancels symmetrically. Both are invalid because the integral diverges.",
  },
  {
    id: "work_force",
    name: "Work: F(x) = 20 + 15*sin(0.5*x) + 2*x on [0, 10]",
    expression: "20 + 15*sin(0.5*x) + 2*x",
    aExpr: "0",
    bExpr: "10",
    a: 0,
    b: 10,
    analyticalValue: 330 - 30 * Math.cos(5),
    analyticalLabel: "330 - 30*cos(5) J",
    purpose: "Practical application: mechanical work (Joules) from variable force F(x) in Newtons over distance x in meters",
    category: "application",
  },
];

export function findMatchingPreset(
  expression: string,
  a: number,
  b: number
): PresetFunction | undefined {
  const norm = expression.replace(/\s+/g, "").toLowerCase();
  return PRESET_FUNCTIONS.find(
    (p) =>
      p.expression.replace(/\s+/g, "").toLowerCase() === norm &&
      Math.abs(p.a - a) < 1e-9 &&
      Math.abs(p.b - b) < 1e-9
  );
}

/**
 * Computes an estimated reference integral using Composite Simpson's 1/3 Rule
 * with very large n (n = 20,000), comparing against n = 10,000 for tolerance.
 * Always clearly labeled as an estimated reference.
 */
export function computeEstimatedReference(
  f: (x: number) => number,
  a: number,
  b: number
): { value: number; meta: ReferenceMeta } | null {
  const coarse = integrateSimpson13(f, a, b, 10_000, {
    lightweight: true,
    skipSingularityProbe: false,
  });
  if (coarse.value === null) {
    return null;
  }

  const fine = integrateSimpson13(f, a, b, 20_000, {
    lightweight: true,
    skipSingularityProbe: true,
  });
  if (fine.value === null) {
    return null;
  }

  const tolerance = Math.abs(fine.value - coarse.value) / 15; // Richardson error indicator for O(h^4)
  return {
    value: fine.value,
    meta: {
      method: "Simpson's 1/3",
      n: 20_000,
      tolerance,
    },
  };
}
