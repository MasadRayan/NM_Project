"use client";

import React, { useEffect, useRef, useState } from "react";
import { Download } from "lucide-react";

export interface PlotlyChartProps {
  data: Record<string, unknown>[];
  layout: Record<string, unknown>;
  exportFilename?: string;
  height?: number;
  title?: string;
}

interface PlotlyLike {
  react: (
    root: HTMLElement,
    data: Record<string, unknown>[],
    layout: Record<string, unknown>,
    config?: Record<string, unknown>
  ) => Promise<unknown>;
  purge: (root: HTMLElement) => void;
  downloadImage: (
    root: HTMLElement,
    opts: { format: string; filename: string; width: number; height: number; scale: number }
  ) => Promise<string>;
}

export default function PlotlyChart({
  data,
  layout,
  exportFilename = "plot",
  height = 420,
  title,
}: PlotlyChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const plotlyRef = useRef<PlotlyLike | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    const el = containerRef.current;
    if (!el) return;

    import("plotly.js-dist-min").then((mod) => {
      if (!active || !containerRef.current) return;
      const Plotly = (mod.default ?? mod) as unknown as PlotlyLike;
      plotlyRef.current = Plotly;

      Plotly.react(
        containerRef.current,
        data,
        {
          autosize: true,
          height,
          margin: { l: 60, r: 24, t: 44, b: 84 },
          paper_bgcolor: "rgba(0,0,0,0)",
          plot_bgcolor: "#ffffff",
          font: {
            family: "ui-sans-serif, system-ui, -apple-system, sans-serif",
            color: "#1e293b",
            size: 12,
          },
          ...layout,
        },
        {
          responsive: true,
          displaylogo: false,
          modeBarButtonsToRemove: ["lasso2d", "select2d"],
        }
      ).then(() => {
        if (active) setReady(true);
      });
    });

    return () => {
      active = false;
    };
  }, [data, layout, height]);

  useEffect(() => {
    return () => {
      if (containerRef.current && plotlyRef.current) {
        plotlyRef.current.purge(containerRef.current);
      }
    };
  }, []);

  const handleExportPng = () => {
    if (!containerRef.current || !plotlyRef.current) return;
    plotlyRef.current.downloadImage(containerRef.current, {
      format: "png",
      filename: exportFilename,
      width: 1200,
      height: Math.round(height * 1.7),
      scale: 2,
    });
  };

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5">
        <span className="text-sm font-semibold text-slate-800">
          {title ?? "Visualization"}
        </span>
        <button
          type="button"
          onClick={handleExportPng}
          disabled={!ready}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
        >
          <Download className="h-3.5 w-3.5" />
          Export PNG
        </button>
      </div>
      <div className="relative p-2" style={{ minHeight: height + 16 }}>
        {!ready && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-white/90 text-sm text-slate-400">
            Loading interactive plot…
          </div>
        )}
        <div
          ref={containerRef}
          className="w-full"
          style={{ height }}
        />
      </div>
    </div>
  );
}
