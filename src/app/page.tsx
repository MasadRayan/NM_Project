"use client";

import React, { useState } from "react";
import { BookOpen, Calculator as CalcIcon, LineChart, Table2 } from "lucide-react";
import Calculator, { type SharedCalculatorState } from "@/components/Calculator";
import Compare from "@/components/Compare";
import TabulatedData from "@/components/TabulatedData";
import Learn from "@/components/Learn";
import type { PresetFunction } from "@/lib/types";

type TabId = "calculator" | "compare" | "tabulated" | "learn";

export default function HomePage() {
  const [activeTab, setActiveTab] = useState<TabId>("calculator");
  const [calcState, setCalcState] = useState<SharedCalculatorState>({
    expression: "exp(x)",
    aExpr: "0",
    bExpr: "1",
    method: "simpson13",
    n: 6,
    customRefExpr: "e - 1",
    useEstimatedRef: false,
  });

  const updateCalcState = (next: Partial<SharedCalculatorState>) => {
    setCalcState((prev) => ({ ...prev, ...next }));
  };

  const handleLoadPreset = (preset: PresetFunction) => {
    setCalcState((prev) => ({
      ...prev,
      expression: preset.expression,
      aExpr: preset.aExpr,
      bExpr: preset.bExpr,
      customRefExpr:
        preset.analyticalValue !== null
          ? preset.analyticalLabel.replace(/\s*J$/, "")
          : "",
      useEstimatedRef: preset.analyticalValue === null,
    }));
    setActiveTab("calculator");
  };

  const tabs: { id: TabId; label: string; icon: React.ReactNode }[] = [
    {
      id: "calculator",
      label: "Calculator & Plot",
      icon: <CalcIcon className="h-4 w-4" />,
    },
    {
      id: "compare",
      label: "Compare & Convergence",
      icon: <LineChart className="h-4 w-4" />,
    },
    {
      id: "tabulated",
      label: "Tabulated Data (CSV)",
      icon: <Table2 className="h-4 w-4" />,
    },
    {
      id: "learn",
      label: "Learn & Application",
      icon: <BookOpen className="h-4 w-4" />,
    },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Header */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div>
            <h1 className="text-lg font-bold tracking-tight text-slate-900">
              Numerical Integration Calculator &amp; Visualizer
            </h1>
            <p className="text-xs text-slate-500">
              CSE 4746 Numerical Methods Lab · Trapezoidal, Simpson&apos;s 1/3, and Simpson&apos;s 3/8 Rules
            </p>
          </div>

          <nav
            role="tablist"
            aria-label="Application sections"
            className="flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-slate-100/80 p-1"
          >
            {tabs.map((tab) => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    selected
                      ? "bg-white text-indigo-700 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {tab.icon}
                  {tab.label}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {activeTab === "calculator" && (
          <Calculator state={calcState} onChange={updateCalcState} />
        )}
        {activeTab === "compare" && (
          <Compare state={calcState} onChange={updateCalcState} />
        )}
        {activeTab === "tabulated" && <TabulatedData />}
        {activeTab === "learn" && <Learn onLoadPreset={handleLoadPreset} />}
      </main>

      <footer className="mt-10 border-t border-slate-200 bg-white py-4 text-center text-xs text-slate-400">
        All quadrature algorithms implemented from scratch in double-precision TypeScript · Runs locally in your browser
      </footer>
    </div>
  );
}
