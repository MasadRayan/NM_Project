import Papa from "papaparse";
import type { ConvergenceRow, IntegrationResult, Method } from "./types";
import { METHOD_LABELS } from "./types";

export function downloadCsv(filename: string, rows: Record<string, unknown>[]): void {
  const csv = Papa.unparse(rows);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportStepTableCsv(result: IntegrationResult): void {
  const rows = result.nodes.map((x, i) => ({
    index: i,
    x,
    f_x: result.fValues[i],
    weight: result.weights[i],
    weighted_contribution: result.contributions[i],
  }));
  downloadCsv(`integration_${result.method}_n${result.n}.csv`, rows);
}

export function exportComparisonCsv(
  results: Record<Method, ConvergenceRow[]>,
  referenceType: string
): void {
  const rows: Record<string, unknown>[] = [];
  const methods: Method[] = ["trapezoid", "simpson13", "simpson38"];

  for (const method of methods) {
    for (const row of results[method]) {
      rows.push({
        method: METHOD_LABELS[method],
        n: row.n,
        h: row.h,
        approximation: row.value ?? "",
        error_type: referenceType,
        absolute_error: row.absoluteError ?? "",
        relative_error: row.relativeError ?? "",
        percentage_error: row.percentageError ?? "",
        observed_order: row.observedOrder ?? "",
        refinement_estimate_not_bound: row.refinementEstimate ?? "",
        evaluations: row.evals,
        time_ms: row.durationMs,
      });
    }
  }

  downloadCsv("numerical_integration_comparison.csv", rows);
}
