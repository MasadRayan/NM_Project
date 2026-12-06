import type { ConvergenceRow, Method, ReferenceMeta } from "./types";
import { integrate } from "./integrate";
import {
  computeErrorMetrics,
  computeObservedOrder,
  computeRefinementEstimate,
} from "./errors";
import { detectSingularity, validateLimits } from "./validate";

export const DEFAULT_COMPARE_GRID = [6, 12, 24, 48, 96];

export interface ComparisonExperiment {
  grid: number[];
  a: number;
  b: number;
  reference: number | null;
  referenceType: "true" | "estimated" | "none";
  referenceLabel: string;
  referenceMeta?: ReferenceMeta;
  errorMessage?: string;
  results: Record<Method, ConvergenceRow[]>;
}

/**
 * Runs Trapezoidal, Simpson 1/3, and Simpson 3/8 on the same sequence of grids
 * (default n = 6, 12, 24, 48, 96 — all divisible by 2 and 3).
 */
export function runComparisonExperiment(
  f: (x: number) => number,
  a: number,
  b: number,
  reference: number | null,
  referenceType: "true" | "estimated" | "none",
  referenceLabel: string,
  referenceMeta?: ReferenceMeta,
  grid: number[] = DEFAULT_COMPARE_GRID
): ComparisonExperiment {
  const emptyResults: Record<Method, ConvergenceRow[]> = {
    trapezoid: [],
    simpson13: [],
    simpson38: [],
  };

  const lim = validateLimits(a, b);
  if (!lim.valid) {
    return {
      grid,
      a,
      b,
      reference,
      referenceType,
      referenceLabel,
      referenceMeta,
      errorMessage: lim.status.message,
      results: emptyResults,
    };
  }

  if (!lim.equal) {
    const sing = detectSingularity(f, lim.lower, lim.upper);
    if (sing.detected) {
      return {
        grid,
        a,
        b,
        reference: null,
        referenceType: "none",
        referenceLabel: "Diverges",
        errorMessage: sing.reason ?? "Singularity detected on interval.",
        results: emptyResults,
      };
    }
  }

  const methods: Method[] = ["trapezoid", "simpson13", "simpson38"];

  for (const method of methods) {
    const rows: ConvergenceRow[] = [];
    for (let i = 0; i < grid.length; i++) {
      const n = grid[i];
      const res = integrate(method, f, a, b, n, {
        skipSingularityProbe: true,
        lightweight: true,
      });
      const err = computeErrorMetrics(
        res.value,
        reference,
        referenceType,
        referenceLabel,
        referenceMeta
      );

      let observedOrder: number | null = null;
      let refinementEstimate: number | null = null;

      if (i > 0 && grid[i] === grid[i - 1] * 2) {
        const prev = rows[i - 1];
        observedOrder = computeObservedOrder(prev.absoluteError, err.absoluteError);
        refinementEstimate = computeRefinementEstimate(prev.value, res.value, method);
      }

      rows.push({
        n,
        h: res.h,
        value: res.value,
        evals: res.evals,
        durationMs: res.durationMs,
        absoluteError: err.absoluteError,
        relativeError: err.relativeError,
        percentageError: err.percentageError,
        observedOrder,
        refinementEstimate,
        status: res.status,
      });
    }
    emptyResults[method] = rows;
  }

  return {
    grid,
    a,
    b,
    reference,
    referenceType,
    referenceLabel,
    referenceMeta,
    results: emptyResults,
  };
}
