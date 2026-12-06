import type { IntegrationResult, Method, TabulatedPoint } from "./types";
import {
  integrateTrapezoid,
  integrateTrapezoidTabulated,
  type IntegrateOptions,
} from "./trapezoid";
import { integrateSimpson13, integrateSimpson13Tabulated } from "./simpson13";
import { integrateSimpson38, integrateSimpson38Tabulated } from "./simpson38";

export function integrate(
  method: Method,
  f: (x: number) => number,
  a: number,
  b: number,
  n: number,
  options: IntegrateOptions = {}
): IntegrationResult {
  switch (method) {
    case "trapezoid":
      return integrateTrapezoid(f, a, b, n, options);
    case "simpson13":
      return integrateSimpson13(f, a, b, n, options);
    case "simpson38":
      return integrateSimpson38(f, a, b, n, options);
  }
}

export function integrateTabulated(
  method: Method,
  points: TabulatedPoint[]
): IntegrationResult {
  switch (method) {
    case "trapezoid":
      return integrateTrapezoidTabulated(points);
    case "simpson13":
      return integrateSimpson13Tabulated(points);
    case "simpson38":
      return integrateSimpson38Tabulated(points);
  }
}
