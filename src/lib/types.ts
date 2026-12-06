export type Method = "trapezoid" | "simpson13" | "simpson38";

export type StatusLevel = "ok" | "warning" | "error";

export interface IntegrationStatus {
  level: StatusLevel;
  code:
    | "OK"
    | "EQUAL_LIMITS"
    | "SWAPPED_LIMITS"
    | "INVALID_EXPRESSION"
    | "INVALID_LIMITS"
    | "INVALID_N"
    | "MAX_N_EXCEEDED"
    | "SINGULARITY_DETECTED"
    | "NON_FINITE_EVAL"
    | "NON_UNIFORM_DATA"
    | "INSUFFICIENT_DATA";
  message: string;
  suggestedN?: number;
  swappedLimits?: boolean;
  equalLimits?: boolean;
}

export interface IntegrationResult {
  value: number | null;
  h: number;
  nodes: number[];
  fValues: number[];
  weights: number[];
  contributions: number[];
  evals: number;
  durationMs: number;
  status: IntegrationStatus;
  method: Method;
  n: number;
  a: number;
  b: number;
  swapped: boolean;
}

export interface ReferenceMeta {
  method: string;
  n: number;
  tolerance: number;
}

export interface ErrorMetrics {
  reference: number | null;
  referenceType: "true" | "estimated" | "none";
  referenceLabel: string;
  referenceMeta?: ReferenceMeta;
  absoluteError: number | null;
  relativeError: number | null;
  percentageError: number | null;
  relativeNote?: string;
}

export interface ConvergenceRow {
  n: number;
  h: number;
  value: number | null;
  evals: number;
  durationMs: number;
  absoluteError: number | null;
  relativeError: number | null;
  percentageError: number | null;
  observedOrder: number | null;
  refinementEstimate: number | null;
  status: IntegrationStatus;
}

export interface PresetFunction {
  id: string;
  name: string;
  expression: string;
  aExpr: string;
  bExpr: string;
  a: number;
  b: number;
  analyticalValue: number | null;
  analyticalLabel: string;
  purpose: string;
  category: "spec" | "application";
  notes?: string;
}

export interface TabulatedPoint {
  x: number;
  y: number;
}

export const METHOD_LABELS: Record<Method, string> = {
  trapezoid: "Trapezoidal Rule",
  simpson13: "Simpson's 1/3 Rule",
  simpson38: "Simpson's 3/8 Rule",
};

export const METHOD_SHORT_LABELS: Record<Method, string> = {
  trapezoid: "Trapezoidal",
  simpson13: "Simpson 1/3",
  simpson38: "Simpson 3/8",
};
