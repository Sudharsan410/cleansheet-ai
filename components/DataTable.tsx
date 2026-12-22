"use client";

import { AlertCircle } from "lucide-react";
import type { CellIssueReason, RowValidationFlags } from "@/lib/csvCleaner";
import type { CsvRow } from "@/lib/types";

interface DataTableProps {
  columns: string[];
  rows: CsvRow[];
  maxRows?: number;
  rowOffset?: number;
  variant?: "raw" | "cleaned";
  rowFlags?: Record<number, RowValidationFlags>;
  emptyMessage?: string;
}

const ISSUE_LABELS: Record<CellIssueReason, string> = {
  invalid_email: "Invalid email",
  invalid_phone: "Invalid phone",
  invalid_date: "Invalid date",
};

export function DataTable({
  columns,
  rows,
  maxRows,
  rowOffset = 0,
  variant = "raw",
  rowFlags,
  emptyMessage = "No rows to display.",
}: DataTableProps) {
  const visibleRows = maxRows ? rows.slice(0, maxRows) : rows;
  const isCleaned = variant === "cleaned";

  if (columns.length === 0 || visibleRows.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-zinc-200 bg-zinc-50 px-4 py-8 text-center text-xs text-zinc-500">
        {emptyMessage}
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-lg border border-zinc-200 bg-white">
      <div className="overflow-x-auto">
        <table className="min-w-full border-collapse text-left text-xs">
          <thead className="border-b border-zinc-200 bg-zinc-50/90 text-zinc-600">
            <tr>
              <th
                scope="col"
                className="w-10 border-r border-zinc-200 px-2.5 py-2 text-center font-mono text-[11px] font-medium text-zinc-400"
              >
                #
              </th>
              {columns.map((column) => (
                <th
                  key={column}
                  scope="col"
                  className="whitespace-nowrap border-r border-zinc-200/70 px-3 py-2 font-mono text-[11px] font-semibold text-zinc-700 last:border-r-0"
                >
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 bg-white">
            {visibleRows.map((row, localIndex) => {
              const absoluteIndex = rowOffset + localIndex;
              const flags = rowFlags?.[absoluteIndex];

              return (
                <tr
                  key={absoluteIndex}
                  className="transition-colors hover:bg-zinc-50/90"
                >
                  <td className="border-r border-zinc-200/80 bg-zinc-50/60 px-2.5 py-1.5 text-center font-mono text-[11px] text-zinc-400 tabular-nums">
                    {absoluteIndex + 1}
                  </td>
                  {columns.map((column) => {
                    const value = row[column] ?? "";
                    const cellIssue = isCleaned ? flags?.[column] : undefined;

                    return (
                      <td
                        key={column}
                        className={`max-w-[240px] truncate whitespace-nowrap border-r border-zinc-100 px-3 py-1.5 last:border-r-0 ${
                          cellIssue
                            ? "bg-rose-50/70 text-rose-800"
                            : "text-zinc-700"
                        }`}
                        title={
                          cellIssue
                            ? `${ISSUE_LABELS[cellIssue.reason]} (cleared from "${cellIssue.rawValue}")`
                            : value
                        }
                      >
                        {cellIssue ? (
                          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-rose-700">
                            <AlertCircle className="h-3 w-3 shrink-0 text-rose-600" />
                            <span className="rounded border border-rose-200 bg-white px-1 py-px font-sans text-[10px] font-medium text-rose-700">
                              {ISSUE_LABELS[cellIssue.reason]}
                            </span>
                            <span className="truncate text-rose-400 line-through">
                              {cellIssue.rawValue}
                            </span>
                          </span>
                        ) : value === "" ? (
                          <span className="text-zinc-300">—</span>
                        ) : (
                          <span
                            className={
                              isCleaned
                                ? "text-zinc-900"
                                : "font-mono text-[11px] text-zinc-600"
                            }
                          >
                            {value}
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
