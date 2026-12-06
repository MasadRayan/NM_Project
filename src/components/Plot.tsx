"use client";

import React, { useMemo } from "react";
import PlotlyChart from "./PlotlyChart";
import type { IntegrationResult, Method } from "@/lib/types";
import { METHOD_LABELS } from "@/lib/types";

interface PlotProps {
  f: ((x: number) => number) | null;
  expression: string;
  result: IntegrationResult | null;
  method: Method;
  showGeometricArea: boolean;
  isTabulated?: boolean;
}

/**
 * Lagrange polynomial interpolation through a small set of points (2, 3, or 4 points)
 * for visualizing exact Trapezoidal (linear), Simpson 1/3 (quadratic), and Simpson 3/8 (cubic) segments.
 */
function evalLagrange(xs: number[], ys: number[], x: number): number {
  let sum = 0;
  for (let i = 0; i < xs.length; i++) {
    let term = ys[i];
    for (let j = 0; j < xs.length; j++) {
      if (i !== j) {
        term *= (x - xs[j]) / (xs[i] - xs[j]);
      }
    }
    sum += term;
  }
  return sum;
}

const MAX_SHADED_SEGMENTS = 120;

export default function Plot({
  f,
  expression,
  result,
  method,
  showGeometricArea,
  isTabulated = false,
}: PlotProps) {
  const { traces, layout, shadingCapped } = useMemo(() => {
    if (!result || result.value === null || result.nodes.length < 2) {
      return { traces: [], layout: {}, shadingCapped: false };
    }

    const lower = Math.min(result.a, result.b);
    const upper = Math.max(result.a, result.b);
    const nodes = result.nodes;
    const fValues = result.fValues;
    const n = result.n;
    const plotTraces: Record<string, unknown>[] = [];

    // 1. Shaded approximation segments (only when n is reasonable for crisp polygons)
    const groupSize = method === "trapezoid" ? 1 : method === "simpson13" ? 2 : 3;
    const numSegments = Math.floor(n / groupSize);
    const capped = numSegments > MAX_SHADED_SEGMENTS;

    let addedPosLegend = false;
    let addedNegLegend = false;

    if (!capped) {
      for (let seg = 0; seg < numSegments; seg++) {
        const startIdx = seg * groupSize;
        const segXs: number[] = [];
        const segYs: number[] = [];
        for (let k = 0; k <= groupSize; k++) {
          segXs.push(nodes[startIdx + k]);
          const yVal = fValues[startIdx + k];
          segYs.push(showGeometricArea ? Math.abs(yVal) : yVal);
        }

        // Sample the interpolating polynomial across the segment
        const samples = groupSize === 1 ? 2 : 24;
        const curveX: number[] = [];
        const curveY: number[] = [];
        const xStart = segXs[0];
        const xEnd = segXs[segXs.length - 1];

        for (let s = 0; s <= samples; s++) {
          const x = xStart + ((xEnd - xStart) * s) / samples;
          const y = evalLagrange(segXs, segYs, x);
          curveX.push(x);
          curveY.push(y);
        }

        // Determine sign of segment contribution (average y)
        const avgY = curveY.reduce((acc, v) => acc + v, 0) / curveY.length;
        const isPositive = avgY >= 0;

        // Build closed polygon from x-axis to curve and back
        const polyX = [xStart, ...curveX, xEnd, xStart];
        const polyY = [0, ...curveY, 0, 0];

        const fillColor = isPositive
          ? "rgba(16, 185, 129, 0.24)" // emerald
          : "rgba(244, 63, 94, 0.24)"; // rose
        const lineColor = isPositive
          ? "rgba(5, 150, 105, 0.85)"
          : "rgba(225, 29, 72, 0.85)";

        const showLegend = isPositive ? !addedPosLegend : !addedNegLegend;
        if (isPositive) addedPosLegend = true;
        else addedNegLegend = true;

        plotTraces.push({
          x: polyX,
          y: polyY,
          type: "scatter",
          mode: "lines",
          fill: "toself",
          fillcolor: fillColor,
          line: { color: lineColor, width: 1.2 },
          name: isPositive
            ? showGeometricArea
              ? "Geometric Area |f(x)|"
              : "Positive Contribution"
            : "Negative Contribution",
          legendgroup: isPositive ? "pos" : "neg",
          showlegend: showLegend,
          hoverinfo: "skip",
        });
      }
    }

    // 2. Smooth function curve (independent of quadrature n: fixed 400 samples)
    if (f && !isTabulated) {
      const curveSamples = 400;
      const fxX: number[] = [];
      const fxY: number[] = [];
      for (let i = 0; i <= curveSamples; i++) {
        const x = lower + ((upper - lower) * i) / curveSamples;
        let y = Number.NaN;
        try {
          y = f(x);
        } catch {
          y = Number.NaN;
        }
        if (Number.isFinite(y)) {
          fxX.push(x);
          fxY.push(showGeometricArea ? Math.abs(y) : y);
        }
      }

      plotTraces.push({
        x: fxX,
        y: fxY,
        type: "scatter",
        mode: "lines",
        name: showGeometricArea ? `|${expression}|` : `f(x) = ${expression}`,
        line: { color: "#1d4ed8", width: 2.5 },
      });
    }

    // 3. Quadrature nodes (cap markers when n is huge so browser stays fast)
    if (nodes.length <= 400) {
      plotTraces.push({
        x: nodes,
        y: showGeometricArea ? fValues.map((v) => Math.abs(v)) : fValues,
        type: "scatter",
        mode: "markers",
        name: `Quadrature Nodes (${nodes.length})`,
        marker: {
          color: "#0f172a",
          size: nodes.length > 60 ? 4 : 6,
          line: { color: "#ffffff", width: 1 },
        },
        hovertemplate: "x = %{x:.6g}<br>f(x) = %{y:.6g}<extra></extra>",
      });
    }

    const ruleSubtitle =
      method === "trapezoid"
        ? "Linear trapezoids"
        : method === "simpson13"
        ? "Quadratic segments (2 intervals each)"
        : "Cubic segments (3 intervals each)";

    const plotLayout: Record<string, unknown> = {
      title: {
        text: `${METHOD_LABELS[method]} — ${ruleSubtitle} (n = ${n})`,
        font: { size: 14, color: "#0f172a" },
      },
      xaxis: {
        title: { text: "x" },
        gridcolor: "#e2e8f0",
        zerolinecolor: "#94a3b8",
        zerolinewidth: 1.5,
      },
      yaxis: {
        title: { text: showGeometricArea ? "|f(x)|" : "f(x)" },
        gridcolor: "#e2e8f0",
        zerolinecolor: "#94a3b8",
        zerolinewidth: 1.5,
      },
      legend: {
        orientation: "h",
        yanchor: "bottom",
        y: -0.26,
        xanchor: "center",
        x: 0.5,
      },
      hovermode: "closest",
    };

    return { traces: plotTraces, layout: plotLayout, shadingCapped: capped };
  }, [f, expression, result, method, showGeometricArea, isTabulated]);

  if (!result || result.value === null) {
    return (
      <div className="flex h-80 items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-6 text-center text-sm text-slate-500">
        Enter a valid function, interval, and subinterval count to view the interactive plot.
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <PlotlyChart
        data={traces}
        layout={layout}
        height={430}
        title="Interactive Approximation Plot"
        exportFilename={`plot_${method}_n${result.n}`}
      />
      {shadingCapped && (
        <p className="text-xs text-slate-500">
          Note: Individual shaded polygons are hidden for large grids (&gt;{MAX_SHADED_SEGMENTS}{" "}
          segments) to keep the browser responsive; the quadrature calculation still uses the exact{" "}
          <span className="font-mono">n = {result.n.toLocaleString()}</span>.
        </p>
      )}
    </div>
  );
}
