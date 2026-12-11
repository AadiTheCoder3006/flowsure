"use client";

import React, { useState } from "react";
import { AlertTriangle, CheckCircle2, Table2 } from "lucide-react";
import { formatCurrency, formatShortDate, t } from "@/lib/i18n";
import type { Locale, ProductRunway } from "@/lib/types";

interface StockRunwayProps {
  runways: ProductRunway[];
  selectedKey?: string;
  onSelectRunway: (runway: ProductRunway) => void;
  eventStartDate?: string;
  locale: Locale;
  currency: string;
  versionBadge?: number;
}

export function StockRunway({
  runways,
  selectedKey,
  onSelectRunway,
  eventStartDate,
  locale,
  currency,
  versionBadge,
}: StockRunwayProps) {
  const [showTable, setShowTable] = useState(false);

  if (!runways.length) {
    return (
      <div className="border border-[var(--border)] bg-[var(--bg-panel)] p-6 text-sm text-[var(--ink-muted)]">
        No product runway records available for the current filter.
      </div>
    );
  }

  const dates = runways[0]?.series.map((s) => s.date) ?? [];
  const startRuleDate = eventStartDate || dates[0];

  return (
    <section
      aria-labelledby="stock-runway-heading"
      className="supply-card overflow-hidden"
    >
      <div className="border-b border-[var(--border)] px-5 py-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 id="stock-runway-heading" className="text-[17px] font-bold tracking-tight text-[var(--ink)]">
              {t(locale, "stockRunwayTitle")}
            </h2>
            <p className="mt-0.5 text-xs text-[var(--ink-muted)]">{t(locale, "stockRunwaySub")}</p>
          </div>
          {typeof versionBadge === "number" && (
            <div className="flex items-center gap-1 text-xs">
              {[versionBadge, Math.max(1, versionBadge - 1), Math.max(1, versionBadge - 2), 1]
                .filter((v, i, a) => a.indexOf(v) === i)
                .map((ver, idx) => (
                  <span
                    key={ver}
                    className={`rounded-[8px] border px-2.5 py-1 font-mono-tabular text-[11px] font-semibold ${
                      idx === 0
                        ? "border-[#1D5CE6] bg-[#1D5CE6] text-white shadow-sm"
                        : "border-[var(--border)] bg-[var(--bg-panel)] text-[var(--ink-muted)]"
                    }`}
                  >
                    v{ver}
                  </span>
                ))}
            </div>
          )}
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-[11px] text-[var(--ink-muted)]">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-[3px] bg-[#22C55E]" />
              {t(locale, "healthy")}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-[3px] bg-[#F59E0B]" />
              {t(locale, "safetyBreach")}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-[3px] bg-[#EF4444]" />
              {t(locale, "shortage")}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-[3px] bg-[#10B981]" />
              {t(locale, "recovered")}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowTable((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--border)] bg-[var(--bg-panel)] px-3 py-1 text-[11px] font-medium text-[var(--ink)] hover:border-[var(--petrol)] hover:text-[var(--petrol)]"
          >
            <Table2 className="h-3.5 w-3.5" />
            {showTable ? "Hide table" : "Accessible table"}
          </button>
        </div>
      </div>

      {/* Horizontal scrollable calendar trace with sticky left labels */}
      <div className="overflow-x-auto">
        <div className="min-w-[820px]">
          {/* Calendar header */}
          <div className="grid grid-cols-[260px_1fr] border-b border-[var(--border)] bg-[var(--bg-elevated)] text-[11px] font-mono-tabular text-[var(--ink-muted)]">
            <div className="sticky left-0 z-10 flex items-center justify-between border-r border-[var(--border)] bg-[var(--bg-elevated)] px-3 py-1.5 font-semibold">
              <span>PRODUCT / PLANT</span>
              <span>FIRST SHORT</span>
            </div>
            <div
              className="grid"
              style={{ gridTemplateColumns: `repeat(${dates.length}, minmax(20px, 1fr))` }}
            >
              {dates.map((d, idx) => {
                const isRule = d === startRuleDate;
                const showTick = idx === 0 || idx % 5 === 0 || isRule;
                return (
                  <div
                    key={d}
                    className={`relative px-0.5 py-1.5 text-center ${
                      isRule ? "border-l-2 border-l-[var(--petrol)] font-semibold text-[var(--petrol)]" : "border-l border-l-[var(--border)]/50"
                    }`}
                    title={d}
                  >
                    {showTick ? formatShortDate(d, locale) : ""}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Product rows */}
          <div role="listbox" aria-label="Product stock runway rows">
            {runways.map((r) => {
              const rowKey = `${r.warehouse_code}:${r.sku}`;
              const isSelected = selectedKey === rowKey;
              const isAtRisk = r.risk_level === "Critical" || r.risk_level === "High";
              return (
                <div
                  key={rowKey}
                  role="option"
                  aria-selected={isSelected}
                  tabIndex={0}
                  onClick={() => onSelectRunway(r)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onSelectRunway(r);
                    }
                  }}
                  className={`grid cursor-pointer grid-cols-[260px_1fr] border-b border-[var(--border)] transition-colors focus:outline-none focus:ring-2 focus:ring-inset focus:ring-[var(--petrol)] ${
                    isSelected
                      ? "bg-[var(--petrol-soft)]"
                      : "hover:bg-[var(--bg-elevated)]/65"
                  }`}
                >
                  {/* Sticky row label */}
                  <div
                    className={`sticky left-0 z-10 flex items-center justify-between gap-2 border-r border-[var(--border)] px-3 py-2.5 ${
                      isSelected
                        ? "border-l-4 border-l-[var(--petrol)] bg-[var(--bg-panel)]"
                        : "bg-[var(--bg-panel)]"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono-tabular text-xs font-semibold text-[var(--ink)]">
                          {r.sku}
                        </span>
                        <span className="border border-[var(--border)] px-1 text-[10px] font-mono-tabular text-[var(--ink-muted)]">
                          {r.warehouse_code}
                        </span>
                      </div>
                      <div className="truncate text-[11px] text-[var(--ink-muted)]">{r.name}</div>
                    </div>

                    <div className="shrink-0 text-right font-mono-tabular">
                      {r.first_unfulfilled_demand_date ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--brick)]">
                          <AlertTriangle className="h-3 w-3" />
                          {formatShortDate(r.first_unfulfilled_demand_date, locale)}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] text-[var(--evergreen)]">
                          <CheckCircle2 className="h-3 w-3" />
                          {t(locale, "noStockoutLabel")}
                        </span>
                      )}
                      <div className="text-[10px] text-[var(--ink-muted)]">
                        {r.risk_level} · {r.days_of_stock}d
                      </div>
                    </div>
                  </div>

                  {/* Calendar trace strip */}
                  <div
                    className="grid items-stretch"
                    style={{ gridTemplateColumns: `repeat(${dates.length}, minmax(20px, 1fr))` }}
                  >
                    {r.series.map((pt, idx) => {
                      const isRule = pt.date === startRuleDate;
                      const prev = idx > 0 ? r.series[idx - 1] : null;
                      const isBreachOnset =
                        pt.status === "safety_breach" && (!prev || prev.status === "healthy");
                      const isShortOnset =
                        pt.status === "shortage" && (!prev || prev.status !== "shortage");
                      const isRecovered =
                        pt.status === "shortage" && pt.action_status !== "shortage";

                      let cellClass = "bg-[var(--bg-elevated)]/40";
                      let symbol = "";
                      if (pt.status === "safety_breach") {
                        cellClass = "hatch-caution border-t-2 border-t-[var(--amber)]";
                        if (isBreachOnset) symbol = "▲";
                      } else if (pt.status === "shortage") {
                        cellClass = "hatch-shortage border-t-2 border-t-[var(--brick)]";
                        if (isShortOnset) symbol = "■";
                      }

                      return (
                        <div
                          key={pt.date}
                          title={`${pt.date} | Closing: ${pt.closing_stock} | Unfulfilled: ${pt.unfulfilled_demand} | With Action Unfulfilled: ${pt.action_unfulfilled_demand}`}
                          className={`relative flex flex-col items-center justify-center text-[9px] font-bold ${cellClass} ${
                            isRule
                              ? "border-l-2 border-l-[var(--petrol)]"
                              : "border-l border-l-[var(--border)]/40"
                          }`}
                        >
                          {symbol && (
                            <span
                              className={
                                pt.status === "shortage" ? "text-[var(--brick)]" : "text-[var(--amber)]"
                              }
                            >
                              {symbol}
                            </span>
                          )}
                          {isRecovered && (
                            <span
                              aria-label="Recovered with approved action"
                              className="absolute inset-x-0 bottom-0 h-1.5 bg-[var(--evergreen)]"
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Accessible tabular view */}
      {showTable && (
        <div className="border-t border-[var(--border)] p-4">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--border)] text-[var(--ink-muted)]">
                <th className="py-1.5 pr-3">SKU</th>
                <th className="py-1.5 pr-3">Warehouse</th>
                <th className="py-1.5 pr-3">Risk</th>
                <th className="py-1.5 pr-3 text-right">Days of Stock</th>
                <th className="py-1.5 pr-3">Safety Breach</th>
                <th className="py-1.5 pr-3">First Unfulfilled Demand</th>
                <th className="py-1.5 pr-3 text-right">Unfulfilled (No Act / Action)</th>
                <th className="py-1.5 text-right">Exposed Revenue</th>
              </tr>
            </thead>
            <tbody className="font-mono-tabular">
              {runways.map((r) => (
                <tr key={`${r.warehouse_code}:${r.sku}`} className="border-b border-[var(--border)]/60">
                  <td className="py-1.5 pr-3 font-semibold">{r.sku}</td>
                  <td className="py-1.5 pr-3">{r.warehouse_code}</td>
                  <td className="py-1.5 pr-3">{r.risk_level}</td>
                  <td className="py-1.5 pr-3 text-right">{r.days_of_stock}d</td>
                  <td className="py-1.5 pr-3">{r.safety_breach_date || "None"}</td>
                  <td className="py-1.5 pr-3">
                    {r.first_unfulfilled_demand_date || r.no_stockout_label}
                  </td>
                  <td className="py-1.5 pr-3 text-right">
                    {r.total_unfulfilled_units} / {r.action_unfulfilled_units}
                  </td>
                  <td className="py-1.5 text-right">
                    {formatCurrency(r.exposed_revenue, locale, currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
