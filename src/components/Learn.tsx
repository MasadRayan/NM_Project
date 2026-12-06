"use client";

import React from "react";
import { ArrowRight, BookOpen, Wrench } from "lucide-react";
import { PRESET_FUNCTIONS } from "@/lib/reference";
import type { PresetFunction } from "@/lib/types";

interface LearnProps {
  onLoadPreset: (preset: PresetFunction) => void;
}

export default function Learn({ onLoadPreset }: LearnProps) {
  const workPreset = PRESET_FUNCTIONS.find((p) => p.id === "work_force")!;

  return (
    <div className="space-y-6">
      {/* Method Cards */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-900">Trapezoidal Rule</h3>
            <span className="rounded-full bg-blue-100 px-2.5 py-0.5 font-mono text-xs font-semibold text-blue-800">
              O(h²)
            </span>
          </div>
          <div className="rounded-lg bg-slate-50 p-3 font-mono text-xs text-slate-800">
            T = h · [ (f₀ + fₙ)/2 + Σ fᵢ (i = 1..n-1) ]
          </div>
          <ul className="space-y-1.5 text-xs text-slate-600 list-disc pl-4">
            <li><strong>Geometric meaning:</strong> Approximates f(x) with straight line segments (degree-1 polynomials) forming trapezoids on each subinterval.</li>
            <li><strong>Grid requirement:</strong> Any positive integer <span className="font-mono">n ≥ 1</span>.</li>
            <li><strong>Exact for:</strong> Linear polynomials (degree ≤ 1).</li>
            <li><strong>Advantages:</strong> Works on any uniform grid, simple, robust even near discontinuities.</li>
            <li><strong>Limitations:</strong> Slower convergence O(h²); requires much larger n than Simpson&apos;s rules for smooth functions.</li>
          </ul>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-900">Simpson&apos;s 1/3 Rule</h3>
            <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-mono text-xs font-semibold text-emerald-800">
              O(h⁴)
            </span>
          </div>
          <div className="rounded-lg bg-slate-50 p-3 font-mono text-xs text-slate-800">
            S = (h/3) · [ f₀ + fₙ + 4·Σ f_odd + 2·Σ f_even ]
          </div>
          <ul className="space-y-1.5 text-xs text-slate-600 list-disc pl-4">
            <li><strong>Geometric meaning:</strong> Fits parabolas (degree-2 quadratics) across consecutive pairs of subintervals (3 nodes per panel).</li>
            <li><strong>Grid requirement:</strong> <span className="font-mono">n</span> must be an <strong>even</strong> positive integer.</li>
            <li><strong>Exact for:</strong> Cubics (degree ≤ 3) due to symmetric cancellation of the cubic error term!</li>
            <li><strong>Advantages:</strong> Fourth-order accuracy O(h⁴) using the same n + 1 evaluations as Trapezoidal.</li>
            <li><strong>Limitations:</strong> Requires smooth f⁽⁴⁾(x) for O(h⁴) order; loses advantage on step discontinuities or under-sampled high-frequency oscillations.</li>
          </ul>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-900">Simpson&apos;s 3/8 Rule</h3>
            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 font-mono text-xs font-semibold text-amber-800">
              O(h⁴)
            </span>
          </div>
          <div className="rounded-lg bg-slate-50 p-3 font-mono text-xs text-slate-800">
            S = (3h/8) · [ f₀ + fₙ + 3·Σ f_(3∤i) + 2·Σ f_(3|i) ]
          </div>
          <ul className="space-y-1.5 text-xs text-slate-600 list-disc pl-4">
            <li><strong>Geometric meaning:</strong> Fits cubic polynomials (degree-3) across consecutive triplets of subintervals (4 nodes per panel).</li>
            <li><strong>Grid requirement:</strong> <span className="font-mono">n</span> must be a <strong>multiple of 3</strong>.</li>
            <li><strong>Exact for:</strong> Cubics (degree ≤ 3).</li>
            <li><strong>Advantages:</strong> Handles grids where n is a multiple of 3 (including odd multiples like n = 3, 9, 15) with O(h⁴) convergence.</li>
            <li><strong>Limitations:</strong> Slightly larger leading error constant than Simpson&apos;s 1/3 for the same h (9/4× larger leading error coefficient).</li>
          </ul>
        </div>
      </div>

      {/* Practical Application */}
      <div className="rounded-xl border border-indigo-200 bg-gradient-to-br from-indigo-50/60 to-white p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white">
              <Wrench className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Practical Engineering Application: Mechanical Work from Variable Force
              </h3>
              <p className="text-xs text-slate-500">
                Computing total work done moving an actuator along a 10-meter linear track
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onLoadPreset(workPreset)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-700"
          >
            Load into Calculator
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 text-xs text-slate-700 leading-relaxed">
          <div className="space-y-2">
            <p>
              When a variable force <span className="font-mono font-semibold">F(x)</span> acts
              along the direction of motion from <span className="font-mono">x = a</span> to{" "}
              <span className="font-mono">x = b</span>, the mechanical work performed is the
              definite integral:
            </p>
            <div className="rounded-lg border border-indigo-100 bg-white p-3 font-mono text-slate-900">
              W = ∫₀¹⁰ F(x) dx = ∫₀¹⁰ (20 + 15·sin(0.5x) + 2x) dx
            </div>
            <p>
              <strong>Exact Analytical Work:</strong>{" "}
              <span className="font-mono font-semibold">
                W = 330 − 30·cos(5) ≈ 321.490134 Joules
              </span>
            </p>
          </div>

          <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-4">
            <div className="font-semibold text-slate-900">Units &amp; Modeling Assumptions</div>
            <ul className="list-disc pl-4 space-y-1 text-slate-600">
              <li><strong>Position x:</strong> meters (m), interval [0 m, 10 m].</li>
              <li><strong>Force F(x):</strong> Newtons (N), combining constant base friction (20 N), periodic load (15 sin(0.5x) N), and linear spring resistance (2x N).</li>
              <li><strong>Work W:</strong> Newton-meters = Joules (J).</li>
              <li><strong>Assumptions:</strong> 1D collinear motion (force parallel to displacement), continuous force profile, no instantaneous impulse discontinuities.</li>
            </ul>
          </div>
        </div>
      </div>

      {/* Spec Test Table & Worked Examples */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="flex items-center gap-2 border-b border-slate-100 px-5 py-3.5">
          <BookOpen className="h-4 w-4 text-indigo-600" />
          <h3 className="text-sm font-semibold text-slate-900">
            Worked Examples &amp; Spec Benchmark Suite
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Function &amp; Interval</th>
                <th className="px-4 py-2.5">Expected Reference</th>
                <th className="px-4 py-2.5">Numerical Purpose</th>
                <th className="px-4 py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {PRESET_FUNCTIONS.filter((p) => p.category === "spec").map((p) => (
                <tr key={p.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-mono font-medium text-slate-800">
                    {p.name}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-slate-700">
                    {p.analyticalLabel}
                  </td>
                  <td className="px-4 py-2.5 text-slate-600">{p.purpose}</td>
                  <td className="px-4 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => onLoadPreset(p)}
                      className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                    >
                      Try <ArrowRight className="h-3 w-3" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
