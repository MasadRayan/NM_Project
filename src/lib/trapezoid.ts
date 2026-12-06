import type { IntegrationResult, IntegrationStatus, TabulatedPoint } from "./types";
import {
  detectSingularity,
  validateLimits,
  validateSubintervals,
  validateTabulatedData,
} from "./validate";

export interface IntegrateOptions {
  /** Skip pre-probe singularity detection (e.g. when already validated). Default: false. */
  skipSingularityProbe?: boolean;
  /** Omit detailed per-node arrays for very large n (e.g. reference estimation). Default: false. */
  lightweight?: boolean;
}

function makeErrorResult(
  a: number,
  b: number,
  n: number,
  status: IntegrationStatus
): IntegrationResult {
  return {
    value: null,
    h: 0,
    nodes: [],
    fValues: [],
    weights: [],
    contributions: [],
    evals: 0,
    durationMs: 0,
    status,
    method: "trapezoid",
    n,
    a,
    b,
    swapped: false,
  };
}

/**
 * Composite Trapezoidal Rule (implemented from scratch):
 * T = h * [ (f0 + fn)/2 + sum_{i=1}^{n-1} f(x_i) ]
 */
export function integrateTrapezoid(
  f: (x: number) => number,
  a: number,
  b: number,
  n: number,
  options: IntegrateOptions = {}
): IntegrationResult {
  const lim = validateLimits(a, b);
  if (!lim.valid) {
    return makeErrorResult(a, b, n, lim.status);
  }

  const nCheck = validateSubintervals(n, "trapezoid");
  if (!nCheck.valid) {
    return makeErrorResult(a, b, n, nCheck.status);
  }

  if (lim.equal) {
    return {
      value: 0,
      h: 0,
      nodes: [a],
      fValues: [],
      weights: [],
      contributions: [],
      evals: 0,
      durationMs: 0,
      status: {
        level: "warning",
        code: "EQUAL_LIMITS",
        message: "Lower and upper limits are equal (a = b); definite integral is 0.",
        equalLimits: true,
      },
      method: "trapezoid",
      n,
      a,
      b,
      swapped: false,
    };
  }

  if (!options.skipSingularityProbe) {
    const sing = detectSingularity(f, lim.lower, lim.upper);
    if (sing.detected) {
      return makeErrorResult(a, b, n, {
        level: "error",
        code: "SINGULARITY_DETECTED",
        message: sing.reason ?? "Suspected singularity detected in the integration interval.",
      });
    }
  }

  const { lower, upper, sign, swapped } = lim;
  const h = (upper - lower) / n;
  const lightweight = Boolean(options.lightweight);

  const nodes: number[] = lightweight ? [] : new Array(n + 1);
  const fValues: number[] = lightweight ? [] : new Array(n + 1);
  const weights: number[] = lightweight ? [] : new Array(n + 1);
  const contributions: number[] = lightweight ? [] : new Array(n + 1);

  let sum = 0;
  let evals = 0;
  let badIndex = -1;
  let badX = 0;
  let badVal = 0;

  // Measure strictly around the quadrature loop
  const t0 = performance.now();
  for (let i = 0; i <= n; i++) {
    const x = i === n ? upper : lower + i * h;
    const fx = f(x);
    evals++;

    if (!Number.isFinite(fx)) {
      badIndex = i;
      badX = x;
      badVal = fx;
      break;
    }

    const w = i === 0 || i === n ? 0.5 : 1.0;
    const contrib = sign * h * w * fx;
    sum += contrib;

    if (!lightweight) {
      nodes[i] = x;
      fValues[i] = fx;
      weights[i] = w;
      contributions[i] = contrib;
    }
  }
  const durationMs = performance.now() - t0;

  if (badIndex !== -1) {
    return makeErrorResult(a, b, n, {
      level: "error",
      code: "NON_FINITE_EVAL",
      message: `Function evaluated to ${String(badVal)} at node x_${badIndex} = ${badX}.`,
    });
  }

  const status: IntegrationStatus = swapped
    ? {
        level: "warning",
        code: "SWAPPED_LIMITS",
        message: `Limits were reversed (a > b); integrated on [${lower}, ${upper}] and negated the result.`,
        swappedLimits: true,
      }
    : {
        level: "ok",
        code: "OK",
        message: "Computed successfully using Composite Trapezoidal Rule.",
      };

  return {
    value: sum,
    h,
    nodes,
    fValues,
    weights,
    contributions,
    evals,
    durationMs,
    status,
    method: "trapezoid",
    n,
    a,
    b,
    swapped,
  };
}

/**
 * Composite Trapezoidal Rule for uniformly spaced tabulated (x, y) data.
 */
export function integrateTrapezoidTabulated(
  rawPoints: TabulatedPoint[]
): IntegrationResult {
  const check = validateTabulatedData(rawPoints, "trapezoid");
  if (!check.valid) {
    return makeErrorResult(
      rawPoints[0]?.x ?? 0,
      rawPoints[rawPoints.length - 1]?.x ?? 0,
      check.n,
      check.status
    );
  }

  const { points, h, n, swapped } = check;
  const sign = swapped ? -1 : 1;
  const nodes: number[] = new Array(n + 1);
  const fValues: number[] = new Array(n + 1);
  const weights: number[] = new Array(n + 1);
  const contributions: number[] = new Array(n + 1);

  let sum = 0;
  const t0 = performance.now();
  for (let i = 0; i <= n; i++) {
    const w = i === 0 || i === n ? 0.5 : 1.0;
    const contrib = sign * h * w * points[i].y;
    sum += contrib;
    nodes[i] = points[i].x;
    fValues[i] = points[i].y;
    weights[i] = w;
    contributions[i] = contrib;
  }
  const durationMs = performance.now() - t0;

  return {
    value: sum,
    h,
    nodes,
    fValues,
    weights,
    contributions,
    evals: n + 1,
    durationMs,
    status: check.status,
    method: "trapezoid",
    n,
    a: rawPoints[0].x,
    b: rawPoints[rawPoints.length - 1].x,
    swapped,
  };
}
