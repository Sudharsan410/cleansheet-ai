"use client";

import { useState } from "react";
import Papa from "papaparse";
import {
  ChevronLeft,
  ChevronRight,
  Columns2,
  Download,
  Layers,
} from "lucide-react";
import type { RowValidationFlags } from "@/lib/csvCleaner";
import type { CsvRow } from "@/lib/types";
import { DataTable } from "@/components/DataTable";

interface ComparisonExportProps {
  originalRows: CsvRow[];
  originalColumns: string[];
  cleanedRows: CsvRow[];
  cleanedColumns: string[];
  duplicatesRemoved: number;
  invalidEmailCount: number;
  invalidPhoneCount: number;
  invalidDateCount: number;
  durationMs: number;
  rowFlags: Record<number, RowValidationFlags>;
}

type ViewMode = "side-by-side" | "tabbed";
type ActiveTab = "cleaned" | "original";

const PAGE_SIZE = 50;

export function ComparisonExport({
  originalRows,
  originalColumns,
  cleanedRows,
  cleanedColumns,
  duplicatesRemoved,
  invalidEmailCount,
  invalidPhoneCount,
  invalidDateCount,
  durationMs,
  rowFlags,
}: ComparisonExportProps) {
  const [viewMode, setViewMode] = useState<ViewMode>("side-by-side");
  const [activeTab, setActiveTab] = useState<ActiveTab>("cleaned");
  const [page, setPage] = useState(0);

  if (cleanedRows.length === 0) {
    return null;
  }

  const totalPages = Math.max(1, Math.ceil(cleanedRows.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const startIdx = safePage * PAGE_SIZE;
  const endIdx = Math.min(startIdx + PAGE_SIZE, cleanedRows.length);

  const pagedOriginalRows = originalRows.slice(startIdx, endIdx);
  const pagedCleanedRows = cleanedRows.slice(startIdx, endIdx);

  const handleDownloadCsv = () => {
    const csv = Papa.unparse(cleanedRows);
    const blob = new Blob(["\uFEFF" + csv], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", "cleaned-data.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col rounded-xl border border-zinc-200 bg-white">
      <div className="flex flex-col justify-between gap-3 border-b border-zinc-200 px-4 py-3 sm:flex-row sm:items-center">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
          <span className="font-semibold text-zinc-900">Cleaned Output</span>
          <span className="text-zinc-300">•</span>
          <span className="font-mono text-zinc-600 tabular-nums">
            {cleanedRows.length.toLocaleString()} rows
          </span>
          <span className="text-zinc-300">•</span>
          <span className="font-mono text-zinc-500 tabular-nums">
            {durationMs}ms
          </span>
          {duplicatesRemoved > 0 && (
            <>
              <span className="text-zinc-300">•</span>
              <span className="font-medium text-zinc-700 tabular-nums">
                {duplicatesRemoved} duplicate
                {duplicatesRemoved === 1 ? "" : "s"} removed
              </span>
            </>
          )}
          {invalidEmailCount > 0 && (
            <>
              <span className="text-zinc-300">•</span>
              <span className="font-medium text-rose-700 tabular-nums">
                {invalidEmailCount} invalid email
                {invalidEmailCount === 1 ? "" : "s"} cleared
              </span>
            </>
          )}
          {invalidPhoneCount > 0 && (
            <>
              <span className="text-zinc-300">•</span>
              <span className="font-medium text-rose-700 tabular-nums">
                {invalidPhoneCount} invalid phone
                {invalidPhoneCount === 1 ? "" : "s"} cleared
              </span>
            </>
          )}
          {invalidDateCount > 0 && (
            <>
              <span className="text-zinc-300">•</span>
              <span className="font-medium text-rose-700 tabular-nums">
                {invalidDateCount} invalid date
                {invalidDateCount === 1 ? "" : "s"} cleared
              </span>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-md border border-zinc-200 bg-zinc-100/80 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode("side-by-side")}
              className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                viewMode === "side-by-side"
                  ? "bg-white text-zinc-900 shadow-2xs"
                  : "text-zinc-500 hover:text-zinc-800"
              }`}
            >
              <Columns2 className="h-3.5 w-3.5" />
              Side-by-Side
            </button>
            <button
              type="button"
              onClick={() => setViewMode("tabbed")}
              className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                viewMode === "tabbed"
                  ? "bg-white text-zinc-900 shadow-2xs"
                  : "text-zinc-500 hover:text-zinc-800"
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              Tabbed
            </button>
          </div>

          <button
            type="button"
            onClick={handleDownloadCsv}
            className="inline-flex items-center gap-1.5 rounded-md bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-zinc-800 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Download Clean CSV
          </button>
        </div>
      </div>

      <div className="p-4">
        {viewMode === "side-by-side" ? (
          <div className="grid gap-4 xl:grid-cols-2">
            <div className="min-w-0 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-medium text-zinc-500">
                <span>Original Raw Data</span>
                <span className="font-mono tabular-nums">
                  {startIdx + 1}–{endIdx} of {originalRows.length}
                </span>
              </div>
              <DataTable
                columns={originalColumns}
                rows={pagedOriginalRows}
                rowOffset={startIdx}
                variant="raw"
              />
            </div>

            <div className="min-w-0 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-medium text-zinc-700">
                <span>Cleaned &amp; Standardized</span>
                <span className="font-mono tabular-nums">
                  {startIdx + 1}–{endIdx} of {cleanedRows.length}
                </span>
              </div>
              <DataTable
                columns={cleanedColumns}
                rows={pagedCleanedRows}
                rowOffset={startIdx}
                rowFlags={rowFlags}
                variant="cleaned"
              />
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex gap-4 border-b border-zinc-200 text-xs">
              <button
                type="button"
                onClick={() => setActiveTab("cleaned")}
                className={`-mb-px border-b-2 pb-2 font-medium transition cursor-pointer ${
                  activeTab === "cleaned"
                    ? "border-zinc-900 text-zinc-900"
                    : "border-transparent text-zinc-500 hover:text-zinc-800"
                }`}
              >
                Cleaned Data ({cleanedRows.length.toLocaleString()})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("original")}
                className={`-mb-px border-b-2 pb-2 font-medium transition cursor-pointer ${
                  activeTab === "original"
                    ? "border-zinc-900 text-zinc-900"
                    : "border-transparent text-zinc-500 hover:text-zinc-800"
                }`}
              >
                Original Raw Data ({originalRows.length.toLocaleString()})
              </button>
            </div>

            {activeTab === "cleaned" ? (
              <DataTable
                columns={cleanedColumns}
                rows={pagedCleanedRows}
                rowOffset={startIdx}
                rowFlags={rowFlags}
                variant="cleaned"
              />
            ) : (
              <DataTable
                columns={originalColumns}
                rows={pagedOriginalRows}
                rowOffset={startIdx}
                variant="raw"
              />
            )}
          </div>
        )}
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between border-t border-zinc-200 px-4 py-2.5 text-xs text-zinc-500">
          <span className="tabular-nums">
            Rows {startIdx + 1}–{endIdx} of{" "}
            {cleanedRows.length.toLocaleString()} (full dataset exported)
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage === 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              className="inline-flex items-center gap-1 rounded border border-zinc-200 bg-white px-2 py-1 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Prev
            </button>
            <span className="px-1.5 font-mono text-[11px] tabular-nums">
              {safePage + 1} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages - 1}
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              className="inline-flex items-center gap-1 rounded border border-zinc-200 bg-white px-2 py-1 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
