import type { IntegrationResult, IntegrationStatus, TabulatedPoint } from "./types";
import type { IntegrateOptions } from "./trapezoid";
import {
  detectSingularity,
  validateLimits,
  validateSubintervals,
  validateTabulatedData,
} from "./validate";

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
    method: "simpson38",
    n,
    a,
    b,
    swapped: false,
  };
}

/**
 * Composite Simpson's 3/8 Rule (implemented from scratch):
 * S = (3h/8) * [ f0 + fn + 3*sum(f_i, i not divisible by 3) + 2*sum(f_i, interior i divisible by 3) ]
 * Requires n to be a positive multiple of 3.
 */
export function integrateSimpson38(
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

  const nCheck = validateSubintervals(n, "simpson38");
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
      method: "simpson38",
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
  const coeff = (sign * 3 * h) / 8;
  const lightweight = Boolean(options.lightweight);

  const nodes: number[] = lightweight ? [] : new Array(n + 1);
  const fValues: number[] = lightweight ? [] : new Array(n + 1);
  const weights: number[] = lightweight ? [] : new Array(n + 1);
  const contributions: number[] = lightweight ? [] : new Array(n + 1);

  let weightedSum = 0;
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

    const w = i === 0 || i === n ? 1 : i % 3 === 0 ? 2 : 3;
    weightedSum += w * fx;

    if (!lightweight) {
      nodes[i] = x;
      fValues[i] = fx;
      weights[i] = w;
      contributions[i] = coeff * w * fx;
    }
  }
  const value = coeff * weightedSum;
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
        message: "Computed successfully using Composite Simpson's 3/8 Rule.",
      };

  return {
    value,
    h,
    nodes,
    fValues,
    weights,
    contributions,
    evals,
    durationMs,
    status,
    method: "simpson38",
    n,
    a,
    b,
    swapped,
  };
}

/**
 * Composite Simpson's 3/8 Rule for uniformly spaced tabulated (x, y) data.
 */
export function integrateSimpson38Tabulated(
  rawPoints: TabulatedPoint[]
): IntegrationResult {
  const check = validateTabulatedData(rawPoints, "simpson38");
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
  const coeff = (sign * 3 * h) / 8;
  const nodes: number[] = new Array(n + 1);
  const fValues: number[] = new Array(n + 1);
  const weights: number[] = new Array(n + 1);
  const contributions: number[] = new Array(n + 1);

  let weightedSum = 0;
  const t0 = performance.now();
  for (let i = 0; i <= n; i++) {
    const w = i === 0 || i === n ? 1 : i % 3 === 0 ? 2 : 3;
    weightedSum += w * points[i].y;
    nodes[i] = points[i].x;
    fValues[i] = points[i].y;
    weights[i] = w;
    contributions[i] = coeff * w * points[i].y;
  }
  const value = coeff * weightedSum;
  const durationMs = performance.now() - t0;

  return {
    value,
    h,
    nodes,
    fValues,
    weights,
    contributions,
    evals: n + 1,
    durationMs,
    status: check.status,
    method: "simpson38",
    n,
    a: rawPoints[0].x,
    b: rawPoints[rawPoints.length - 1].x,
    swapped,
  };
}
