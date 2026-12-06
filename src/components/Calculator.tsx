"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Info,
  Sliders,
  XCircle,
} from "lucide-react";
import type { Method, PresetFunction } from "@/lib/types";
import { METHOD_LABELS } from "@/lib/types";
import { parseConstantExpression, parseFunctionExpression } from "@/lib/parser";
import { computeNFromStepSize, MAX_N } from "@/lib/validate";
import { integrate } from "@/lib/integrate";
import {
  computeEstimatedReference,
  findMatchingPreset,
  PRESET_FUNCTIONS,
} from "@/lib/reference";
import { computeErrorMetrics, formatError, formatNumber } from "@/lib/errors";
import { exportStepTableCsv } from "@/lib/export";
import Plot from "./Plot";

export interface SharedCalculatorState {
  expression: string;
  aExpr: string;
  bExpr: string;
  method: Method;
  n: number;
  customRefExpr: string;
  useEstimatedRef: boolean;
}

interface CalculatorProps {
  state: SharedCalculatorState;
  onChange: (next: Partial<SharedCalculatorState>) => void;
}

export default function Calculator({ state, onChange }: CalculatorProps) {
  const { expression, aExpr, bExpr, method, n, customRefExpr, useEstimatedRef } = state;

  const [stepMode, setStepMode] = useState<"n" | "h">("n");
  const [desiredHInput, setDesiredHInput] = useState("0.1");
  const [nInputText, setNInputText] = useState(String(n));
  const [showGeometricArea, setShowGeometricArea] = useState(false);
  const [showAllSteps, setShowAllSteps] = useState(false);

  // Sync nInputText when n changes externally (e.g. slider or preset)
  const syncN = (newN: number) => {
    onChange({ n: newN });
    setNInputText(String(newN));
  };

  const parsedFn = useMemo(() => parseFunctionExpression(expression), [expression]);
  const parsedA = useMemo(() => parseConstantExpression(aExpr), [aExpr]);
  const parsedB = useMemo(() => parseConstantExpression(bExpr), [bExpr]);

  const stepAdjustment = useMemo(() => {
    if (stepMode !== "h" || !parsedA.ok || !parsedB.ok) return null;
    const hVal = Number(desiredHInput);
    if (!Number.isFinite(hVal) || hVal <= 0) return null;
    return computeNFromStepSize(parsedA.value, parsedB.value, hVal, method);
  }, [stepMode, desiredHInput, parsedA, parsedB, method]);

  const activeN = stepMode === "h" && stepAdjustment ? stepAdjustment.n : n;

  // Compute primary signed integral
  const result = useMemo(() => {
    if (!parsedFn.ok || !parsedA.ok || !parsedB.ok) return null;
    return integrate(method, parsedFn.evaluate, parsedA.value, parsedB.value, activeN, {
      lightweight: activeN > 20_000,
    });
  }, [parsedFn, parsedA, parsedB, method, activeN]);

  // Compute geometric area separately if toggled
  const geometricResult = useMemo(() => {
    if (!showGeometricArea || !parsedFn.ok || !parsedA.ok || !parsedB.ok) return null;
    if (!result || result.value === null) return null;
    return integrate(
      method,
      (x) => Math.abs(parsedFn.evaluate(x)),
      parsedA.value,
      parsedB.value,
      activeN,
      { skipSingularityProbe: true, lightweight: true }
    );
  }, [showGeometricArea, parsedFn, parsedA, parsedB, method, activeN, result]);

  // Determine reference value (True analytical preset/custom vs Estimated reference)
  const errorMetrics = useMemo(() => {
    if (!result || result.value === null || !parsedFn.ok || !parsedA.ok || !parsedB.ok) {
      return null;
    }

    // 1. User-supplied analytical reference expression
    if (!useEstimatedRef && customRefExpr.trim() !== "") {
      const parsedRef = parseConstantExpression(customRefExpr);
      if (parsedRef.ok) {
        return computeErrorMetrics(
          result.value,
          parsedRef.value,
          "true",
          `True (Analytical: ${customRefExpr.trim()})`
        );
      }
    }

    // 2. Preset analytical match (respecting swapped limits)
    if (!useEstimatedRef) {
      const lower = Math.min(parsedA.value, parsedB.value);
      const upper = Math.max(parsedA.value, parsedB.value);
      const preset = findMatchingPreset(expression, lower, upper);
      if (preset && preset.analyticalValue !== null) {
        const refVal = result.swapped ? -preset.analyticalValue : preset.analyticalValue;
        const label = result.swapped
          ? `True (Analytical: -(${preset.analyticalLabel}))`
          : `True (Analytical: ${preset.analyticalLabel})`;
        return computeErrorMetrics(result.value, refVal, "true", label);
      }
    }

    // 3. Estimated reference using Simpson 1/3 with n = 20,000
    const est = computeEstimatedReference(parsedFn.evaluate, parsedA.value, parsedB.value);
    if (!est) {
      return computeErrorMetrics(result.value, null, "none", "Unavailable");
    }
    return computeErrorMetrics(
      result.value,
      est.value,
      "estimated",
      `Estimated (${est.meta.method}, n = ${est.meta.n.toLocaleString()})`,
      est.meta
    );
  }, [result, parsedFn, parsedA, parsedB, expression, customRefExpr, useEstimatedRef]);

  const applyPreset = (preset: PresetFunction) => {
    onChange({
      expression: preset.expression,
      aExpr: preset.aExpr,
      bExpr: preset.bExpr,
      customRefExpr:
        preset.analyticalValue !== null ? preset.analyticalLabel.replace(/\s*J$/, "") : "",
      useEstimatedRef: preset.analyticalValue === null,
    });
  };

  const sliderStep = method === "trapezoid" ? 1 : method === "simpson13" ? 2 : 3;
  const sliderMin = sliderStep;
  const sliderMax = 96;
  const sliderValue = Math.min(
    sliderMax,
    Math.max(sliderMin, activeN - (activeN % sliderStep || 0) || sliderMin)
  );

  const formulaText =
    method === "trapezoid"
      ? "T = h · [ (f₀ + fₙ)/2 + Σ fᵢ (i = 1..n-1) ]"
      : method === "simpson13"
      ? "S₁/₃ = (h/3) · [ f₀ + fₙ + 4·Σ fᵢ (odd i) + 2·Σ fᵢ (even interior i) ]"
      : "S₃/₈ = (3h/8) · [ f₀ + fₙ + 3·Σ fᵢ (3 ∤ i) + 2·Σ fᵢ (3 | i, interior) ]";

  const stepRowsLimit = showAllSteps ? result?.nodes.length ?? 0 : 25;

  return (
    <div className="space-y-6">
      {/* Preset Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Spec Test Cases & Presets
          </span>
          <span className="text-xs text-slate-400">
            Click any preset to load function, interval, and exact analytical reference
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {PRESET_FUNCTIONS.map((p) => {
            const isActive =
              p.expression === expression && p.aExpr === aExpr && p.bExpr === bExpr;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => applyPreset(p)}
                title={p.purpose}
                className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                  isActive
                    ? "border-indigo-600 bg-indigo-50 text-indigo-700"
                    : p.id === "singularity"
                    ? "border-rose-200 bg-rose-50/50 text-rose-700 hover:bg-rose-50"
                    : "border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-slate-100"
                }`}
              >
                {p.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Split: Inputs + Plot */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Controls */}
        <div className="space-y-4 lg:col-span-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
            <h2 className="text-base font-semibold text-slate-900">
              Integral Configuration
            </h2>

            {/* f(x) */}
            <div>
              <label
                htmlFor="expr-input"
                className="block text-xs font-semibold uppercase tracking-wide text-slate-600"
              >
                Function f(x)
              </label>
              <input
                id="expr-input"
                type="text"
                value={expression}
                onChange={(e) => onChange({ expression: e.target.value })}
                placeholder="e.g. sin(x), exp(x), x^3, x < 0.3 ? 0 : 1"
                className={`mt-1.5 w-full rounded-lg border px-3 py-2 font-mono text-sm outline-none transition focus:ring-2 ${
                  parsedFn.ok
                    ? "border-slate-300 focus:border-indigo-500 focus:ring-indigo-100"
                    : "border-rose-400 bg-rose-50/40 focus:border-rose-500 focus:ring-rose-100"
                }`}
              />
              {!parsedFn.ok ? (
                <p className="mt-1 text-xs text-rose-600">{parsedFn.error}</p>
              ) : (
                <p className="mt-1 text-[11px] text-slate-400">
                  Safe math.js parser (no eval). Supports sin, cos, exp, log/ln, sqrt, abs, pi, e, and ternary <code className="font-mono">x &lt; 0.3 ? 0 : 1</code>.
                </p>
              )}
            </div>

            {/* Limits a, b */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="limit-a"
                  className="block text-xs font-semibold uppercase tracking-wide text-slate-600"
                >
                  Lower Limit (a)
                </label>
                <input
                  id="limit-a"
                  type="text"
                  value={aExpr}
                  onChange={(e) => onChange({ aExpr: e.target.value })}
                  placeholder="0"
                  className={`mt-1.5 w-full rounded-lg border px-3 py-2 font-mono text-sm outline-none focus:ring-2 ${
                    parsedA.ok
                      ? "border-slate-300 focus:border-indigo-500 focus:ring-indigo-100"
                      : "border-rose-400 bg-rose-50/40"
                  }`}
                />
                {!parsedA.ok && (
                  <p className="mt-1 text-xs text-rose-600">{parsedA.error}</p>
                )}
              </div>
              <div>
                <label
                  htmlFor="limit-b"
                  className="block text-xs font-semibold uppercase tracking-wide text-slate-600"
                >
                  Upper Limit (b)
                </label>
                <input
                  id="limit-b"
                  type="text"
                  value={bExpr}
                  onChange={(e) => onChange({ bExpr: e.target.value })}
                  placeholder="pi"
                  className={`mt-1.5 w-full rounded-lg border px-3 py-2 font-mono text-sm outline-none focus:ring-2 ${
                    parsedB.ok
                      ? "border-slate-300 focus:border-indigo-500 focus:ring-indigo-100"
                      : "border-rose-400 bg-rose-50/40"
                  }`}
                />
                {!parsedB.ok && (
                  <p className="mt-1 text-xs text-rose-600">{parsedB.error}</p>
                )}
              </div>
            </div>

            {/* Method Selector */}
            <fieldset>
              <legend className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Quadrature Method
              </legend>
              <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                {(["trapezoid", "simpson13", "simpson38"] as Method[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onChange({ method: m })}
                    className={`rounded-lg border px-2 py-2 text-xs font-semibold transition ${
                      method === m
                        ? "border-indigo-600 bg-indigo-600 text-white shadow-xs"
                        : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    {m === "trapezoid"
                      ? "Trapezoidal"
                      : m === "simpson13"
                      ? "Simpson 1/3"
                      : "Simpson 3/8"}
                  </button>
                ))}
              </div>
            </fieldset>

            {/* n vs h mode */}
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Grid Specification
                </span>
                <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setStepMode("n")}
                    className={`rounded-md px-2 py-0.5 font-medium ${
                      stepMode === "n"
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-600"
                    }`}
                  >
                    Subintervals (n)
                  </button>
                  <button
                    type="button"
                    onClick={() => setStepMode("h")}
                    className={`rounded-md px-2 py-0.5 font-medium ${
                      stepMode === "h"
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-600"
                    }`}
                  >
                    Step Size (h)
                  </button>
                </div>
              </div>

              {stepMode === "n" ? (
                <div className="mt-2">
                  <input
                    id="subintervals-n"
                    type="number"
                    min={1}
                    max={MAX_N}
                    step={1}
                    value={nInputText}
                    onChange={(e) => {
                      const txt = e.target.value;
                      setNInputText(txt);
                      const parsed = Number(txt);
                      if (txt.trim() !== "" && Number.isFinite(parsed)) {
                        onChange({ n: parsed });
                      }
                    }}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                  />
                  <p className="mt-1 text-[11px] text-slate-400">
                    {method === "trapezoid"
                      ? `Any integer 1 ≤ n ≤ ${MAX_N.toLocaleString()}.`
                      : method === "simpson13"
                      ? `Must be an even integer (2, 4, 6, … up to ${MAX_N.toLocaleString()}).`
                      : `Must be a multiple of 3 (3, 6, 9, … up to ${MAX_N.toLocaleString()}).`}
                  </p>
                </div>
              ) : (
                <div className="mt-2 space-y-1.5">
                  <input
                    type="number"
                    step="any"
                    min="0.00001"
                    value={desiredHInput}
                    onChange={(e) => setDesiredHInput(e.target.value)}
                    placeholder="Desired h (e.g. 0.1)"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                  />
                  {stepAdjustment && (
                    <p className="rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs text-slate-600">
                      Adjusted to valid <span className="font-mono font-semibold">n = {stepAdjustment.n}</span>{" "}
                      → actual <span className="font-mono font-semibold">h = {formatNumber(stepAdjustment.actualH, 6)}</span>
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Reference Value Controls */}
            <div className="border-t border-slate-100 pt-3 space-y-2">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="ref-input"
                  className="text-xs font-semibold uppercase tracking-wide text-slate-600"
                >
                  Analytical Reference (Optional)
                </label>
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useEstimatedRef}
                    onChange={(e) => onChange({ useEstimatedRef: e.target.checked })}
                    className="rounded border-slate-300 text-indigo-600"
                  />
                  Force estimated ref
                </label>
              </div>
              <input
                id="ref-input"
                type="text"
                disabled={useEstimatedRef}
                value={customRefExpr}
                onChange={(e) => onChange({ customRefExpr: e.target.value })}
                placeholder="Auto from preset, or type e.g. pi/4, e - 1"
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs outline-none focus:border-indigo-500 disabled:bg-slate-100 disabled:text-slate-400"
              />
            </div>

            {/* Geometric area toggle */}
            <div className="border-t border-slate-100 pt-3">
              <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showGeometricArea}
                  onChange={(e) => setShowGeometricArea(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-indigo-600"
                />
                <span>
                  <span className="font-semibold">Compute Geometric Area ∫|f(x)| dx separately</span>
                  <span className="block text-[11px] text-slate-400">
                    Keeps signed definite integral distinct from unsigned geometric area.
                  </span>
                </span>
              </label>
            </div>
          </div>

          {/* Status Banner */}
          {result && (
            <div
              role="status"
              className={`rounded-xl border p-4 text-sm ${
                result.status.level === "error"
                  ? "border-rose-200 bg-rose-50 text-rose-800"
                  : result.status.level === "warning"
                  ? "border-amber-200 bg-amber-50 text-amber-900"
                  : "border-emerald-200 bg-emerald-50 text-emerald-800"
              }`}
            >
              <div className="flex items-start gap-2.5">
                {result.status.level === "error" ? (
                  <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                ) : result.status.level === "warning" ? (
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                ) : (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                )}
                <div className="space-y-2">
                  <div className="font-semibold text-xs uppercase tracking-wide">
                    Status: {result.status.code.replace(/_/g, " ")}
                  </div>
                  <p className="text-xs leading-relaxed">{result.status.message}</p>
                  {result.status.suggestedN !== undefined && (
                    <button
                      type="button"
                      onClick={() => {
                        setStepMode("n");
                        syncN(result.status.suggestedN!);
                      }}
                      className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-rose-700"
                    >
                      Confirm &amp; use valid n = {result.status.suggestedN}
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right: Metrics + Live Slider + Plot */}
        <div className="space-y-4 lg:col-span-8">
          {/* Result Summary Cards */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Approx. Integral (Q)
              </div>
              <div className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums">
                {result && result.value !== null ? formatNumber(result.value, 9) : "—"}
              </div>
              {showGeometricArea && geometricResult?.value !== null && geometricResult && (
                <div className="mt-1 text-[11px] text-emerald-700 font-mono">
                  ∫|f| dx = {formatNumber(geometricResult.value, 7)}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Reference (I)
                </span>
                {errorMetrics && errorMetrics.referenceType !== "none" && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                      errorMetrics.referenceType === "true"
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {errorMetrics.referenceType === "true" ? "True" : "Estimated"}
                  </span>
                )}
              </div>
              <div className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums">
                {errorMetrics && errorMetrics.reference !== null
                  ? formatNumber(errorMetrics.reference, 9)
                  : "—"}
              </div>
              {errorMetrics && (
                <div className="mt-0.5 truncate text-[11px] text-slate-500" title={errorMetrics.referenceLabel}>
                  {errorMetrics.referenceLabel}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                {errorMetrics?.referenceType === "estimated"
                  ? "Est. Abs Error"
                  : "True Abs Error"}
              </div>
              <div className="mt-1 font-mono text-lg font-bold text-indigo-700 tabular-nums">
                {errorMetrics ? formatError(errorMetrics.absoluteError) : "—"}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                {errorMetrics?.percentageError !== null && errorMetrics?.percentageError !== undefined
                  ? `Rel: ${formatError(errorMetrics.relativeError)} (${errorMetrics.percentageError.toExponential(2)}%)`
                  : errorMetrics?.relativeNote ?? "—"}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Step h / Evals / Time
              </div>
              <div className="mt-1 font-mono text-sm font-bold text-slate-900 tabular-nums">
                h = {result && result.value !== null ? formatNumber(result.h, 5) : "—"}
              </div>
              <div className="mt-1 text-[11px] text-slate-500 tabular-nums">
                {result && result.value !== null ? (
                  <>
                    {result.evals.toLocaleString()} evals ·{" "}
                    <span suppressHydrationWarning>
                      {result.durationMs.toFixed(3)} ms
                    </span>
                  </>
                ) : (
                  "—"
                )}
              </div>
            </div>
          </div>

          {/* Estimated Reference Transparency Note */}
          {errorMetrics?.referenceType === "estimated" && errorMetrics.referenceMeta && (
            <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-2 text-xs text-amber-900">
              <Info className="h-4 w-4 shrink-0 text-amber-600" />
              <span>
                <strong>Estimated Reference:</strong> Computed with{" "}
                {errorMetrics.referenceMeta.method} at{" "}
                <span className="font-mono">
                  n = {errorMetrics.referenceMeta.n.toLocaleString()}
                </span>{" "}
                (refinement indicator ≈{" "}
                <span className="font-mono">
                  {errorMetrics.referenceMeta.tolerance.toExponential(2)}
                </span>
                ). All errors shown above are <strong>estimated errors</strong>, not exact analytical errors.
              </span>
            </div>
          )}

          {/* Live n Slider */}
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <Sliders className="h-4 w-4 text-indigo-600" />
                Live Subinterval Slider ({METHOD_LABELS[method]})
              </div>
              <span className="font-mono text-xs font-semibold text-indigo-700">
                n = {activeN.toLocaleString()} (step {sliderStep})
              </span>
            </div>
            <input
              type="range"
              aria-label="Live subinterval slider"
              min={sliderMin}
              max={sliderMax}
              step={sliderStep}
              value={sliderValue}
              onChange={(e) => {
                setStepMode("n");
                syncN(Number(e.target.value));
              }}
              className="mt-2 w-full accent-indigo-600 cursor-pointer"
            />
            <div className="flex justify-between text-[10px] font-mono text-slate-400">
              <span>n = {sliderMin}</span>
              <span>n = {Math.round(sliderMax / 2)}</span>
              <span>n = {sliderMax}</span>
            </div>
          </div>

          {/* Interactive Plot */}
          <Plot
            f={parsedFn.ok ? parsedFn.evaluate : null}
            expression={expression}
            result={result}
            method={method}
            showGeometricArea={showGeometricArea}
          />
        </div>
      </div>

      {/* Step-by-Step Calculation View */}
      {result && result.value !== null && result.nodes.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Step-by-Step Quadrature Table ({METHOD_LABELS[method]})
              </h3>
              <p className="mt-0.5 font-mono text-xs text-slate-500">{formulaText}</p>
            </div>
            <div className="flex items-center gap-2">
              {result.nodes.length > 25 && (
                <button
                  type="button"
                  onClick={() => setShowAllSteps((v) => !v)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  {showAllSteps
                    ? "Show First 25 Rows"
                    : `Show All ${result.nodes.length.toLocaleString()} Rows`}
                </button>
              )}
              <button
                type="button"
                onClick={() => exportStepTableCsv(result)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </button>
            </div>
          </div>

          <div className="overflow-x-auto max-h-96">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-2.5">i</th>
                  <th className="px-4 py-2.5">Node xᵢ</th>
                  <th className="px-4 py-2.5">f(xᵢ)</th>
                  <th className="px-4 py-2.5">Rule Weight wᵢ</th>
                  <th className="px-4 py-2.5">Weighted Contribution</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                {result.nodes.slice(0, stepRowsLimit).map((x, idx) => (
                  <tr key={idx} className="hover:bg-slate-50/80">
                    <td className="px-4 py-2 text-slate-500">{idx}</td>
                    <td className="px-4 py-2 text-slate-800">{formatNumber(x, 7)}</td>
                    <td className="px-4 py-2 text-slate-800">
                      {formatNumber(result.fValues[idx], 8)}
                    </td>
                    <td className="px-4 py-2 text-indigo-700 font-semibold">
                      {result.weights[idx]}
                    </td>
                    <td
                      className={`px-4 py-2 ${
                        result.contributions[idx] >= 0
                          ? "text-emerald-700"
                          : "text-rose-700"
                      }`}
                    >
                      {formatNumber(result.contributions[idx], 8)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t-2 border-slate-200 bg-slate-50 font-mono font-semibold">
                <tr>
                  <td colSpan={4} className="px-4 py-2.5 text-right text-slate-700">
                    Total Definite Integral Q (h = {formatNumber(result.h, 6)}):
                  </td>
                  <td className="px-4 py-2.5 text-slate-900">
                    {formatNumber(result.value, 10)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
          {!showAllSteps && result.nodes.length > 25 && (
            <div className="border-t border-slate-100 px-5 py-2 text-xs text-slate-400">
              Showing first 25 of {result.nodes.length.toLocaleString()} nodes. Export CSV to download all nodes.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
