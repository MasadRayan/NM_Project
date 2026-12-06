"use client";

import React, { useMemo } from "react";
import { AlertTriangle, Download, Info } from "lucide-react";
import type { Method } from "@/lib/types";
import { METHOD_SHORT_LABELS } from "@/lib/types";
import { parseConstantExpression, parseFunctionExpression } from "@/lib/parser";
import {
  computeEstimatedReference,
  findMatchingPreset,
  PRESET_FUNCTIONS,
} from "@/lib/reference";
import {
  DEFAULT_COMPARE_GRID,
  runComparisonExperiment,
} from "@/lib/experiments";
import { formatError, formatNumber } from "@/lib/errors";
import { exportComparisonCsv } from "@/lib/export";
import PlotlyChart from "./PlotlyChart";
import type { SharedCalculatorState } from "./Calculator";

interface CompareProps {
  state: SharedCalculatorState;
  onChange: (next: Partial<SharedCalculatorState>) => void;
}

const METHOD_COLORS: Record<Method, string> = {
  trapezoid: "#2563eb",
  simpson13: "#059669",
  simpson38: "#d97706",
};

const ZERO_ERROR_LOG_FLOOR = 1e-16;

export default function Compare({ state, onChange }: CompareProps) {
  const { expression, aExpr, bExpr, customRefExpr, useEstimatedRef } = state;

  const parsedFn = useMemo(() => parseFunctionExpression(expression), [expression]);
  const parsedA = useMemo(() => parseConstantExpression(aExpr), [aExpr]);
  const parsedB = useMemo(() => parseConstantExpression(bExpr), [bExpr]);

  const experiment = useMemo(() => {
    if (!parsedFn.ok || !parsedA.ok || !parsedB.ok) return null;

    let refVal: number | null = null;
    let refType: "true" | "estimated" | "none" = "none";
    let refLabel = "Unavailable";
    let refMeta: { method: string; n: number; tolerance: number } | undefined;

    const swapped = parsedA.value > parsedB.value;

    if (!useEstimatedRef && customRefExpr.trim() !== "") {
      const parsedRef = parseConstantExpression(customRefExpr);
      if (parsedRef.ok) {
        refVal = parsedRef.value;
        refType = "true";
        refLabel = `True (Analytical: ${customRefExpr.trim()})`;
      }
    }

    if (refType === "none" && !useEstimatedRef) {
      const lower = Math.min(parsedA.value, parsedB.value);
      const upper = Math.max(parsedA.value, parsedB.value);
      const preset = findMatchingPreset(expression, lower, upper);
      if (preset && preset.analyticalValue !== null) {
        refVal = swapped ? -preset.analyticalValue : preset.analyticalValue;
        refType = "true";
        refLabel = swapped
          ? `True (Analytical: -(${preset.analyticalLabel}))`
          : `True (Analytical: ${preset.analyticalLabel})`;
      }
    }

    if (refType === "none") {
      const est = computeEstimatedReference(
        parsedFn.evaluate,
        parsedA.value,
        parsedB.value
      );
      if (est) {
        refVal = est.value;
        refType = "estimated";
        refLabel = `Estimated (${est.meta.method}, n = ${est.meta.n.toLocaleString()})`;
        refMeta = est.meta;
      }
    }

    return runComparisonExperiment(
      parsedFn.evaluate,
      parsedA.value,
      parsedB.value,
      refVal,
      refType,
      refLabel,
      refMeta,
      DEFAULT_COMPARE_GRID
    );
  }, [parsedFn, parsedA, parsedB, expression, customRefExpr, useEstimatedRef]);

  const { approxTraces, errNTraces, errHTraces, hasZeroErrors } = useMemo(() => {
    if (!experiment || experiment.errorMessage) {
      return {
        approxTraces: [],
        errNTraces: [],
        errHTraces: [],
        hasZeroErrors: false,
      };
    }

    const methods: Method[] = ["trapezoid", "simpson13", "simpson38"];
    const aTraces: Record<string, unknown>[] = [];
    const eNTraces: Record<string, unknown>[] = [];
    const eHTraces: Record<string, unknown>[] = [];
    let zeroFound = false;

    for (const m of methods) {
      const rows = experiment.results[m];
      aTraces.push({
        x: rows.map((r) => r.n),
        y: rows.map((r) => r.value),
        type: "scatter",
        mode: "lines+markers",
        name: METHOD_SHORT_LABELS[m],
        line: { color: METHOD_COLORS[m], width: 2.2 },
        marker: { size: 7 },
      });

      const validErrRows = rows.filter((r) => {
        if (r.absoluteError === null) return false;
        if (r.absoluteError <= ZERO_ERROR_LOG_FLOOR) {
          zeroFound = true;
          return false;
        }
        return true;
      });

      if (validErrRows.length > 0) {
        eNTraces.push({
          x: validErrRows.map((r) => r.n),
          y: validErrRows.map((r) => r.absoluteError),
          type: "scatter",
          mode: "lines+markers",
          name: METHOD_SHORT_LABELS[m],
          line: { color: METHOD_COLORS[m], width: 2.2 },
          marker: { size: 7 },
        });

        eHTraces.push({
          x: validErrRows.map((r) => r.h),
          y: validErrRows.map((r) => r.absoluteError),
          type: "scatter",
          mode: "lines+markers",
          name: METHOD_SHORT_LABELS[m],
          line: { color: METHOD_COLORS[m], width: 2.2 },
          marker: { size: 7 },
        });
      }
    }

    if (experiment.reference !== null) {
      aTraces.push({
        x: [experiment.grid[0], experiment.grid[experiment.grid.length - 1]],
        y: [experiment.reference, experiment.reference],
        type: "scatter",
        mode: "lines",
        name:
          experiment.referenceType === "true"
            ? "True Reference"
            : "Estimated Reference",
        line: { color: "#0f172a", width: 1.5, dash: "dash" },
      });
    }

    return {
      approxTraces: aTraces,
      errNTraces: eNTraces,
      errHTraces: eHTraces,
      hasZeroErrors: zeroFound,
    };
  }, [experiment]);

  return (
    <div className="space-y-6">
      {/* Header & Preset Selector */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Method Comparison &amp; Convergence Analysis
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Comparing Trapezoidal, Simpson&apos;s 1/3, and Simpson&apos;s 3/8 on identical grids{" "}
              <span className="font-mono font-semibold text-slate-700">
                n = {DEFAULT_COMPARE_GRID.join(", ")}
              </span>{" "}
              (all divisible by 2 and 3).
            </p>
          </div>
          {experiment && !experiment.errorMessage && (
            <button
              type="button"
              onClick={() =>
                exportComparisonCsv(experiment.results, experiment.referenceType)
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              <Download className="h-3.5 w-3.5" />
              Export Table CSV
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 text-xs">
          <span className="font-semibold text-slate-600">Active Integral:</span>
          <span className="rounded-md bg-slate-100 px-2.5 py-1 font-mono text-slate-800">
            ∫[{aExpr}, {bExpr}] ({expression}) dx
          </span>
          {experiment && experiment.reference !== null && (
            <span
              className={`rounded-md px-2.5 py-1 font-mono ${
                experiment.referenceType === "true"
                  ? "bg-emerald-50 text-emerald-800"
                  : "bg-amber-50 text-amber-800"
              }`}
            >
              {experiment.referenceLabel} = {formatNumber(experiment.reference, 9)}
            </span>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5 pt-1">
          {PRESET_FUNCTIONS.filter((p) => p.category === "spec").map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() =>
                onChange({
                  expression: p.expression,
                  aExpr: p.aExpr,
                  bExpr: p.bExpr,
                  customRefExpr:
                    p.analyticalValue !== null
                      ? p.analyticalLabel.replace(/\s*J$/, "")
                      : "",
                  useEstimatedRef: p.analyticalValue === null,
                })
              }
              className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                p.expression === expression && p.aExpr === aExpr && p.bExpr === bExpr
                  ? "border-indigo-600 bg-indigo-50 text-indigo-700"
                  : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
              }`}
            >
              {p.name}
            </button>
          ))}
        </div>
      </div>

      {/* Error State (e.g. 1/x singularity) */}
      {(!parsedFn.ok || !parsedA.ok || !parsedB.ok || experiment?.errorMessage) && (
        <div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
          <div>
            <div className="font-semibold">Cannot run convergence comparison</div>
            <p className="mt-0.5 text-xs">
              {!parsedFn.ok
                ? parsedFn.error
                : !parsedA.ok
                ? parsedA.error
                : !parsedB.ok
                ? parsedB.error
                : experiment?.errorMessage}
            </p>
          </div>
        </div>
      )}

      {/* Results Table & Plots */}
      {experiment && !experiment.errorMessage && (
        <>
          {hasZeroErrors && (
            <div className="flex items-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50/70 px-3.5 py-2 text-xs text-indigo-900">
              <Info className="h-4 w-4 shrink-0 text-indigo-600" />
              <span>
                <strong>Exact / Zero Error Detected:</strong> One or more methods achieved zero error
                (below machine round-off 10⁻¹⁶). Zero-error points are omitted from log-scale plots,
                and observed convergence order <span className="font-mono">p</span> is marked unavailable.
              </span>
            </div>
          )}

          {/* Charts */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <PlotlyChart
              title="Approximation vs Subintervals (n)"
              exportFilename="convergence_approx_vs_n"
              height={360}
              data={approxTraces}
              layout={{
                xaxis: { title: { text: "Subintervals (n)" }, gridcolor: "#e2e8f0" },
                yaxis: { title: { text: "Integral Approximation Q" }, gridcolor: "#e2e8f0" },
                legend: { orientation: "h", yanchor: "top", y: -0.22, x: 0.5, xanchor: "center" },
              }}
            />
            <PlotlyChart
              title={`Absolute Error vs n (Log-Log, ${
                experiment.referenceType === "true" ? "True Error" : "Estimated Error"
              })`}
              exportFilename="convergence_error_vs_n"
              height={360}
              data={errNTraces}
              layout={{
                xaxis: {
                  title: { text: "Subintervals (n) [log]" },
                  type: "log",
                  gridcolor: "#e2e8f0",
                },
                yaxis: {
                  title: { text: "Absolute Error |Q - I| [log]" },
                  type: "log",
                  gridcolor: "#e2e8f0",
                },
                legend: { orientation: "h", yanchor: "top", y: -0.22, x: 0.5, xanchor: "center" },
              }}
            />
          </div>

          <PlotlyChart
            title={`Absolute Error vs Step Size h (Log-Log, ${
              experiment.referenceType === "true" ? "True Error" : "Estimated Error"
            })`}
            exportFilename="convergence_error_vs_h"
            height={360}
            data={errHTraces}
            layout={{
              xaxis: {
                title: { text: "Step Size h = (b - a)/n [log]" },
                type: "log",
                gridcolor: "#e2e8f0",
              },
              yaxis: {
                title: { text: "Absolute Error |Q - I| [log]" },
                type: "log",
                gridcolor: "#e2e8f0",
              },
              legend: { orientation: "h", yanchor: "top", y: -0.22, x: 0.5, xanchor: "center" },
            }}
          />

          {/* Detailed Comparison Table */}
          <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
            <div className="border-b border-slate-100 px-5 py-3.5">
              <h3 className="text-sm font-semibold text-slate-900">
                Refinement &amp; Performance Table
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Observed order <span className="font-mono">p = log(E(h)/E(h/2))/log(2)</span>.
                Refinement estimate <span className="font-mono">|Q(h/2) - Q(h)| / (2ᵖ - 1)</span>{" "}
                is an asymptotic indicator, <strong>never a guaranteed error bound</strong>.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Method</th>
                    <th className="px-3 py-2.5">n</th>
                    <th className="px-3 py-2.5">h</th>
                    <th className="px-3 py-2.5">Result Q</th>
                    <th className="px-3 py-2.5">
                      {experiment.referenceType === "true" ? "True Abs Error" : "Est. Abs Error"}
                    </th>
                    <th className="px-3 py-2.5">Rel %</th>
                    <th className="px-3 py-2.5">Observed p</th>
                    <th className="px-3 py-2.5">Refinement Est.*</th>
                    <th className="px-3 py-2.5">Evals</th>
                    <th className="px-3 py-2.5">Time (ms)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                  {(["trapezoid", "simpson13", "simpson38"] as Method[]).map((m) =>
                    experiment.results[m].map((row, idx) => (
                      <tr
                        key={`${m}-${row.n}`}
                        className={
                          idx === 0
                            ? "border-t-2 border-slate-200 hover:bg-slate-50"
                            : "hover:bg-slate-50"
                        }
                      >
                        <td className="px-4 py-2 font-sans font-semibold text-slate-800">
                          <span
                            className="mr-2 inline-block h-2 w-2 rounded-full"
                            style={{ backgroundColor: METHOD_COLORS[m] }}
                          />
                          {METHOD_SHORT_LABELS[m]}
                        </td>
                        <td className="px-3 py-2 text-slate-700">{row.n}</td>
                        <td className="px-3 py-2 text-slate-600">{formatNumber(row.h, 4)}</td>
                        <td className="px-3 py-2 text-slate-900">
                          {formatNumber(row.value, 9)}
                        </td>
                        <td className="px-3 py-2 text-indigo-700">
                          {formatError(row.absoluteError)}
                        </td>
                        <td className="px-3 py-2 text-slate-600">
                          {row.percentageError !== null
                            ? `${row.percentageError.toExponential(2)}%`
                            : "N/A"}
                        </td>
                        <td className="px-3 py-2 font-semibold text-emerald-700">
                          {row.observedOrder !== null
                            ? row.observedOrder.toFixed(2)
                            : "—"}
                        </td>
                        <td className="px-3 py-2 text-slate-600">
                          {formatError(row.refinementEstimate)}
                        </td>
                        <td className="px-3 py-2 text-slate-700">{row.evals}</td>
                        <td
                          suppressHydrationWarning
                          className="px-3 py-2 text-slate-500"
                        >
                          {row.durationMs.toFixed(3)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
