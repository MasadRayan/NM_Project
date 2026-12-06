import type { ErrorMetrics, Method, ReferenceMeta } from "./types";

const ZERO_REF_THRESHOLD = 1e-12;
const ROUNDOFF_ERROR_FLOOR = 1e-14;

/**
 * Computes absolute, relative, and percentage errors against a true or estimated reference.
 * Relative and percentage errors are marked unavailable when |reference| <= 1e-12.
 */
export function computeErrorMetrics(
  approx: number | null,
  reference: number | null,
  referenceType: "true" | "estimated" | "none",
  referenceLabel: string,
  referenceMeta?: ReferenceMeta
): ErrorMetrics {
  if (approx === null || reference === null || !Number.isFinite(approx) || !Number.isFinite(reference)) {
    return {
      reference,
      referenceType,
      referenceLabel,
      referenceMeta,
      absoluteError: null,
      relativeError: null,
      percentageError: null,
      relativeNote: reference === null ? "No reference value available" : undefined,
    };
  }

  const absoluteError = Math.abs(approx - reference);
  if (Math.abs(reference) <= ZERO_REF_THRESHOLD) {
    return {
      reference,
      referenceType,
      referenceLabel,
      referenceMeta,
      absoluteError,
      relativeError: null,
      percentageError: null,
      relativeNote: "Unavailable (reference value is zero or near zero)",
    };
  }

  const relativeError = absoluteError / Math.abs(reference);
  const percentageError = 100 * relativeError;

  return {
    reference,
    referenceType,
    referenceLabel,
    referenceMeta,
    absoluteError,
    relativeError,
    percentageError,
  };
}

/**
 * Observed order of convergence between grid spacing h and h/2:
 * p = log(E(h) / E(h/2)) / log(2)
 * Only valid when both errors are strictly positive and above floating-point round-off.
 */
export function computeObservedOrder(
  errorH: number | null,
  errorH2: number | null
): number | null {
  if (
    errorH === null ||
    errorH2 === null ||
    !Number.isFinite(errorH) ||
    !Number.isFinite(errorH2) ||
    errorH <= ROUNDOFF_ERROR_FLOOR ||
    errorH2 <= ROUNDOFF_ERROR_FLOOR
  ) {
    return null;
  }

  const p = Math.log(errorH / errorH2) / Math.LN2;
  return Number.isFinite(p) ? p : null;
}

/**
 * Richardson refinement error estimate between Q(h) and Q(h/2):
 * |Q(h/2) - Q(h)| / (2^p - 1), where p = 2 for Trapezoidal and p = 4 for Simpson's rules.
 * Note: This is an asymptotic estimate, NEVER a guaranteed error bound.
 */
export function computeRefinementEstimate(
  qH: number | null,
  qH2: number | null,
  method: Method
): number | null {
  if (qH === null || qH2 === null || !Number.isFinite(qH) || !Number.isFinite(qH2)) {
    return null;
  }
  const p = method === "trapezoid" ? 2 : 4;
  const denom = Math.pow(2, p) - 1; // 3 for trapezoid, 15 for Simpson
  return Math.abs(qH2 - qH) / denom;
}

/**
 * Formats numbers cleanly for scientific / fixed display.
 */
export function formatNumber(value: number | null, digits = 8): string {
  if (value === null || !Number.isFinite(value)) return "—";
  if (value === 0) return "0";
  const abs = Math.abs(value);
  if (abs < 1e-4 || abs >= 1e7) {
    return value.toExponential(Math.min(digits, 6));
  }
  return Number(value.toPrecision(digits)).toString();
}

export function formatError(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "—";
  if (value === 0) return "0";
  return value.toExponential(3);
}
