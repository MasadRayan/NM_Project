"use client";

import React, { useMemo, useState } from "react";
import Papa from "papaparse";
import { AlertTriangle, CheckCircle2, Download, Upload, XCircle } from "lucide-react";
import type { Method, TabulatedPoint } from "@/lib/types";
import { METHOD_LABELS } from "@/lib/types";
import { integrateTabulated } from "@/lib/integrate";
import { formatNumber } from "@/lib/errors";
import { exportStepTableCsv } from "@/lib/export";
import Plot from "./Plot";

const SAMPLE_UNIFORM_6 = `x,y
0,0
0.5,0.25
1.0,1.0
1.5,2.25
2.0,4.0
2.5,6.25
3.0,9.0`;

const SAMPLE_UNIFORM_4 = `x,y
0,1.0
0.5,1.648721
1.0,2.718282
1.5,4.481689
2.0,7.389056`;

const SAMPLE_NON_UNIFORM = `x,y
0,0
0.5,0.25
1.2,1.44
2.0,4.0`;

function parseCsvToPoints(csvText: string): {
  points: TabulatedPoint[];
  parseError?: string;
} {
  const parsed = Papa.parse<string[]>(csvText.trim(), {
    skipEmptyLines: true,
  });

  if (parsed.errors.length > 0) {
    return { points: [], parseError: parsed.errors[0].message };
  }

  const points: TabulatedPoint[] = [];
  for (let i = 0; i < parsed.data.length; i++) {
    const row = parsed.data[i];
    if (row.length < 2) continue;

    const x = Number(row[0].trim());
    const y = Number(row[1].trim());

    // Skip header row if row 0 is non-numeric text (e.g. "x,y")
    if (i === 0 && (!Number.isFinite(x) || !Number.isFinite(y))) {
      continue;
    }

    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      return {
        points: [],
        parseError: `Invalid numeric data on line ${i + 1}: "${row.join(",")}"`,
      };
    }
    points.push({ x, y });
  }

  return { points };
}

export default function TabulatedData() {
  const [csvText, setCsvText] = useState(SAMPLE_UNIFORM_6);
  const [method, setMethod] = useState<Method>("simpson13");
  const [fileName, setFileName] = useState<string | null>(null);

  const { points, parseError } = useMemo(() => parseCsvToPoints(csvText), [csvText]);

  const result = useMemo(() => {
    if (parseError || points.length === 0) return null;
    return integrateTabulated(method, points);
  }, [points, parseError, method]);

  // Compatible alternative rules when current Simpson rule is rejected for this n
  const compatibleMethods = useMemo((): Method[] => {
    const n = points.length - 1;
    if (n < 1) return [];
    const valid: Method[] = ["trapezoid"];
    if (n % 2 === 0) valid.push("simpson13");
    if (n % 3 === 0) valid.push("simpson38");
    return valid;
  }, [points]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = (ev) => {
      if (typeof ev.target?.result === "string") {
        setCsvText(ev.target.result);
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: CSV Input & Method */}
        <div className="space-y-4 lg:col-span-5">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                Tabulated Data (CSV Import)
              </h2>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100">
                <Upload className="h-3.5 w-3.5" />
                Upload CSV
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>

            {fileName && (
              <p className="text-xs text-slate-500">
                Loaded file: <span className="font-mono font-medium">{fileName}</span>
              </p>
            )}

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setFileName(null);
                  setCsvText(SAMPLE_UNIFORM_6);
                }}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                Sample: 7 pts (n=6, all rules)
              </button>
              <button
                type="button"
                onClick={() => {
                  setFileName(null);
                  setCsvText(SAMPLE_UNIFORM_4);
                }}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                Sample: 5 pts (n=4, rejects 3/8)
              </button>
              <button
                type="button"
                onClick={() => {
                  setFileName(null);
                  setCsvText(SAMPLE_NON_UNIFORM);
                }}
                className="rounded-lg border border-rose-200 bg-rose-50/50 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
              >
                Sample: Non-uniform (rejects)
              </button>
            </div>

            <div>
              <label
                htmlFor="csv-textarea"
                className="block text-xs font-semibold uppercase tracking-wide text-slate-600"
              >
                CSV Data (x, y columns)
              </label>
              <textarea
                id="csv-textarea"
                rows={8}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 p-3 font-mono text-xs outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
              />
              <p className="mt-1 text-[11px] text-slate-400">
                Uses actual spacing directly from your data. Missing points are never invented or interpolated.
              </p>
            </div>

            <fieldset>
              <legend className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Quadrature Method
              </legend>
              <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                {(["trapezoid", "simpson13", "simpson38"] as Method[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMethod(m)}
                    className={`rounded-lg border px-2 py-2 text-xs font-semibold transition ${
                      method === m
                        ? "border-indigo-600 bg-indigo-600 text-white"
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
          </div>

          {/* Validation / Status Banner */}
          {parseError && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800">
              <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <div>
                <div className="font-semibold">CSV Parse Error</div>
                <p className="mt-0.5">{parseError}</p>
              </div>
            </div>
          )}

          {result && (
            <div
              className={`rounded-xl border p-4 text-xs ${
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
                  <div className="font-semibold uppercase tracking-wide">
                    {result.status.code.replace(/_/g, " ")}
                  </div>
                  <p className="leading-relaxed">{result.status.message}</p>
                  {result.status.code === "INVALID_N" && compatibleMethods.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {compatibleMethods.map((alt) => (
                        <button
                          key={alt}
                          type="button"
                          onClick={() => setMethod(alt)}
                          className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
                        >
                          Confirm &amp; switch to {METHOD_LABELS[alt]}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right: Metrics & Plot */}
        <div className="space-y-4 lg:col-span-7">
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Approx. Integral
              </div>
              <div className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums">
                {result && result.value !== null ? formatNumber(result.value, 9) : "—"}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Intervals (n) &amp; Spacing (h)
              </div>
              <div className="mt-1 font-mono text-sm font-bold text-slate-900 tabular-nums">
                {result && result.value !== null
                  ? `n = ${result.n}, h = ${formatNumber(result.h, 5)}`
                  : `${points.length} pts`}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Time &amp; Points
              </div>
              <div className="mt-1 font-mono text-sm font-bold text-slate-900 tabular-nums">
                {result && result.value !== null ? (
                  <>
                    {result.evals} pts ·{" "}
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

          <Plot
            f={null}
            expression="Tabulated Data"
            result={result}
            method={method}
            showGeometricArea={false}
            isTabulated
          />

          {result && result.value !== null && (
            <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
              <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                <h3 className="text-sm font-semibold text-slate-900">
                  Tabulated Quadrature Breakdown
                </h3>
                <button
                  type="button"
                  onClick={() => exportStepTableCsv(result)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export CSV
                </button>
              </div>
              <div className="overflow-x-auto max-h-64">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-2">i</th>
                      <th className="px-4 py-2">xᵢ</th>
                      <th className="px-4 py-2">yᵢ</th>
                      <th className="px-4 py-2">Weight wᵢ</th>
                      <th className="px-4 py-2">Contribution</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                    {result.nodes.map((x, idx) => (
                      <tr key={idx}>
                        <td className="px-4 py-1.5 text-slate-500">{idx}</td>
                        <td className="px-4 py-1.5">{formatNumber(x, 6)}</td>
                        <td className="px-4 py-1.5">{formatNumber(result.fValues[idx], 7)}</td>
                        <td className="px-4 py-1.5 font-semibold text-indigo-700">
                          {result.weights[idx]}
                        </td>
                        <td className="px-4 py-1.5">
                          {formatNumber(result.contributions[idx], 8)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
