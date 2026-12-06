import type { IntegrationStatus, Method, TabulatedPoint } from "./types";

export const MAX_N = 100_000;

export function getSuggestedValidN(n: number, method: Method): number {
  const base = Math.max(1, Math.round(Number.isFinite(n) ? n : 1));
  if (method === "trapezoid") {
    return Math.min(MAX_N, base);
  }
  if (method === "simpson13") {
    const even = base % 2 === 0 ? base : base + 1;
    return Math.min(MAX_N - (MAX_N % 2), Math.max(2, even));
  }
  // simpson38
  const rem = base % 3;
  const mult3 = rem === 0 ? base : base + (3 - rem);
  return Math.min(MAX_N - (MAX_N % 3), Math.max(3, mult3));
}

export function validateSubintervals(
  n: number,
  method: Method
): { valid: true } | { valid: false; status: IntegrationStatus } {
  if (!Number.isFinite(n) || !Number.isInteger(n) || n < 1) {
    return {
      valid: false,
      status: {
        level: "error",
        code: "INVALID_N",
        message: "Number of subintervals n must be a positive integer (n >= 1).",
        suggestedN: getSuggestedValidN(1, method),
      },
    };
  }

  if (n > MAX_N) {
    return {
      valid: false,
      status: {
        level: "error",
        code: "MAX_N_EXCEEDED",
        message: `Maximum supported subintervals is n = ${MAX_N.toLocaleString()}. Please use a smaller n.`,
        suggestedN: getSuggestedValidN(MAX_N, method),
      },
    };
  }

  if (method === "simpson13" && n % 2 !== 0) {
    const suggested = getSuggestedValidN(n, "simpson13");
    return {
      valid: false,
      status: {
        level: "error",
        code: "INVALID_N",
        message: `Simpson's 1/3 Rule requires an even number of subintervals (got n = ${n}).`,
        suggestedN: suggested,
      },
    };
  }

  if (method === "simpson38" && n % 3 !== 0) {
    const suggested = getSuggestedValidN(n, "simpson38");
    return {
      valid: false,
      status: {
        level: "error",
        code: "INVALID_N",
        message: `Simpson's 3/8 Rule requires n to be a multiple of 3 (got n = ${n}).`,
        suggestedN: suggested,
      },
    };
  }

  return { valid: true };
}

export function validateLimits(
  a: number,
  b: number
):
  | {
      valid: true;
      lower: number;
      upper: number;
      sign: 1 | -1;
      swapped: boolean;
      equal: boolean;
    }
  | { valid: false; status: IntegrationStatus } {
  if (!Number.isFinite(a) || !Number.isFinite(b)) {
    return {
      valid: false,
      status: {
        level: "error",
        code: "INVALID_LIMITS",
        message: "Integration limits a and b must be finite real numbers.",
      },
    };
  }

  if (a === b) {
    return {
      valid: true,
      lower: a,
      upper: b,
      sign: 1,
      swapped: false,
      equal: true,
    };
  }

  if (a > b) {
    return {
      valid: true,
      lower: b,
      upper: a,
      sign: -1,
      swapped: true,
      equal: false,
    };
  }

  return {
    valid: true,
    lower: a,
    upper: b,
    sign: 1,
    swapped: false,
    equal: false,
  };
}

/**
 * Given a desired step size h, calculates the closest valid integer n for the
 * chosen method and returns the adjusted actual h.
 */
export function computeNFromStepSize(
  a: number,
  b: number,
  desiredH: number,
  method: Method
): { n: number; actualH: number; adjusted: boolean } | null {
  if (!Number.isFinite(a) || !Number.isFinite(b) || !Number.isFinite(desiredH) || desiredH <= 0) {
    return null;
  }
  const span = Math.abs(b - a);
  if (span === 0) {
    return { n: getSuggestedValidN(1, method), actualH: 0, adjusted: true };
  }

  const rawN = Math.max(1, Math.round(span / desiredH));
  const clampedRaw = Math.min(MAX_N, rawN);
  const validN = getSuggestedValidN(clampedRaw, method);
  const actualH = span / validN;
  const adjusted = Math.abs(actualH - desiredH) > 1e-12 * Math.max(1, desiredH);

  return { n: validN, actualH, adjusted };
}

/**
 * Detects suspected singularities, poles, or undefined evaluations on [lower, upper].
 * Run outside the timed quadrature loop so eval counts and timing stay pure.
 * Guarantees 1/x on [-1, 1] is caught regardless of whether n is even or odd.
 */
export function detectSingularity(
  f: (x: number) => number,
  lower: number,
  upper: number
): { detected: boolean; x?: number; reason?: string } {
  if (lower === upper) {
    const v = safeEval(f, lower);
    if (!Number.isFinite(v)) {
      return {
        detected: true,
        x: lower,
        reason: `Function is undefined or non-finite at x = ${lower}.`,
      };
    }
    return { detected: false };
  }

  // Probe key points: endpoints, midpoint, 0 if inside interval, and dense grid
  const probeCount = 256;
  const step = (upper - lower) / probeCount;
  const probeXs: number[] = [];

  for (let i = 0; i <= probeCount; i++) {
    probeXs.push(lower + i * step);
  }
  if (lower < 0 && upper > 0) {
    probeXs.push(0);
  }

  // Sort probes to inspect adjacent behavior
  probeXs.sort((u, v) => u - v);

  let prevX = probeXs[0];
  let prevY = safeEval(f, prevX);
  if (!Number.isFinite(prevY)) {
    return {
      detected: true,
      x: prevX,
      reason: `Non-finite value (${String(prevY)}) detected at x = ${formatShort(prevX)}.`,
    };
  }

  const BLOWUP_THRESHOLD = 1e8;
  if (Math.abs(prevY) > BLOWUP_THRESHOLD) {
    return {
      detected: true,
      x: prevX,
      reason: `Suspected singularity near x = ${formatShort(prevX)} (|f(x)| = ${prevY.toExponential(2)}).`,
    };
  }

  for (let i = 1; i < probeXs.length; i++) {
    const x = probeXs[i];
    if (x === prevX) continue;
    const y = safeEval(f, x);

    if (!Number.isFinite(y)) {
      return {
        detected: true,
        x,
        reason: `Non-finite value (${String(y)}) detected at x = ${formatShort(x)} (suspected singularity or domain error).`,
      };
    }

    if (Math.abs(y) > BLOWUP_THRESHOLD) {
      return {
        detected: true,
        x,
        reason: `Suspected singularity near x = ${formatShort(x)} (|f(x)| = ${y.toExponential(2)}).`,
      };
    }

    // Check for odd-pole sign-flip blowup between prevX and x by zooming in via bisection
    const oppositeSign = (prevY > 0 && y < 0) || (prevY < 0 && y > 0);
    const largeJump = Math.abs(y - prevY) > 50 && (Math.abs(y) > 25 || Math.abs(prevY) > 25);
    if (oppositeSign && largeJump) {
      const pole = zoomCheckPole(f, prevX, x, prevY, y);
      if (pole.detected) {
        return pole;
      }
    }

    prevX = x;
    prevY = y;
  }

  return { detected: false };
}

function zoomCheckPole(
  f: (x: number) => number,
  leftX: number,
  rightX: number,
  leftY: number,
  rightY: number
): { detected: boolean; x?: number; reason?: string } {
  let lo = leftX;
  let hi = rightX;
  let fLo = leftY;
  let fHi = rightY;
  const initialMax = Math.max(Math.abs(fLo), Math.abs(fHi));
  let maxSeen = initialMax;

  for (let iter = 0; iter < 16; iter++) {
    const mid = 0.5 * (lo + hi);
    const fMid = safeEval(f, mid);
    if (!Number.isFinite(fMid)) {
      return {
        detected: true,
        x: mid,
        reason: `Singularity detected at x = ${formatShort(mid)} (function diverges).`,
      };
    }
    const absMid = Math.abs(fMid);
    if (absMid > maxSeen) {
      maxSeen = absMid;
    }
    if (absMid > 1e6 && maxSeen > initialMax * 20) {
      return {
        detected: true,
        x: mid,
        reason: `Suspected pole/singularity near x = ${formatShort(mid)} (|f(x)| grows to ${absMid.toExponential(2)}).`,
      };
    }

    // Narrow toward the side that preserves the sign flip
    if ((fLo > 0 && fMid < 0) || (fLo < 0 && fMid > 0)) {
      hi = mid;
      fHi = fMid;
    } else {
      lo = mid;
      fLo = fMid;
    }
  }

  return { detected: false };
}

function safeEval(f: (x: number) => number, x: number): number {
  try {
    return f(x);
  } catch {
    return Number.NaN;
  }
}

function formatShort(x: number): string {
  if (Math.abs(x) < 1e-12) return "0";
  return Number(x.toPrecision(6)).toString();
}

export interface TabulatedValidationResult {
  valid: boolean;
  points: TabulatedPoint[];
  h: number;
  n: number;
  swapped: boolean;
  status: IntegrationStatus;
}

/**
 * Validates tabulated (x, y) data for uniform spacing and method compatibility.
 * Never invents or interpolates missing points.
 */
export function validateTabulatedData(
  rawPoints: TabulatedPoint[],
  method: Method
): TabulatedValidationResult {
  if (!rawPoints || rawPoints.length < 2) {
    return {
      valid: false,
      points: [],
      h: 0,
      n: 0,
      swapped: false,
      status: {
        level: "error",
        code: "INSUFFICIENT_DATA",
        message: "At least 2 data points (x, y) are required.",
      },
    };
  }

  for (let i = 0; i < rawPoints.length; i++) {
    const p = rawPoints[i];
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) {
      return {
        valid: false,
        points: [],
        h: 0,
        n: 0,
        swapped: false,
        status: {
          level: "error",
          code: "NON_FINITE_EVAL",
          message: `Non-finite value at row ${i + 1} (x = ${p.x}, y = ${p.y}).`,
        },
      };
    }
  }

  // Detect strictly increasing or strictly decreasing x
  const firstDiff = rawPoints[1].x - rawPoints[0].x;
  if (firstDiff === 0) {
    return {
      valid: false,
      points: [],
      h: 0,
      n: 0,
      swapped: false,
      status: {
        level: "error",
        code: "NON_UNIFORM_DATA",
        message: "Duplicate x values detected. x values must be strictly monotonic and uniformly spaced.",
      },
    };
  }

  const swapped = firstDiff < 0;
  const points = swapped ? [...rawPoints].reverse() : [...rawPoints];
  const n = points.length - 1;
  const expectedH = points[1].x - points[0].x;
  const tol = 1e-6 * Math.max(1, Math.abs(expectedH));

  for (let i = 1; i < points.length; i++) {
    const dx = points[i].x - points[i - 1].x;
    if (dx <= 0) {
      return {
        valid: false,
        points: [],
        h: 0,
        n,
        swapped,
        status: {
          level: "error",
          code: "NON_UNIFORM_DATA",
          message: "x values must be strictly increasing (or strictly decreasing) without duplicates.",
        },
      };
    }
    if (Math.abs(dx - expectedH) > tol) {
      return {
        valid: false,
        points: [],
        h: expectedH,
        n,
        swapped,
        status: {
          level: "error",
          code: "NON_UNIFORM_DATA",
          message: `Data is not uniformly spaced: expected h ≈ ${expectedH.toPrecision(6)}, but found Δx = ${dx.toPrecision(6)} between x = ${points[i - 1].x} and x = ${points[i].x}. Points are never invented or interpolated.`,
        },
      };
    }
  }

  const nCheck = validateSubintervals(n, method);
  if (!nCheck.valid) {
    return {
      valid: false,
      points,
      h: expectedH,
      n,
      swapped,
      status: {
        ...nCheck.status,
        message: `${nCheck.status.message} Your dataset has ${points.length} points (n = ${n} intervals).`,
      },
    };
  }

  return {
    valid: true,
    points,
    h: expectedH,
    n,
    swapped,
    status: swapped
      ? {
          level: "warning",
          code: "SWAPPED_LIMITS",
          message: "x values were in descending order; limits were reversed and the integral sign was negated.",
          swappedLimits: true,
        }
      : {
          level: "ok",
          code: "OK",
          message: `Valid uniform grid: ${points.length} points, n = ${n} subintervals, h = ${expectedH.toPrecision(6)}.`,
        },
  };
}
