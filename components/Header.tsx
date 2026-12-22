"use client";

import { FileSpreadsheet, FlaskConical } from "lucide-react";

interface HeaderProps {
  fileName: string | null;
  rowCount: number;
  columnCount: number;
  onLoadSample: () => void;
}

export function Header({
  fileName,
  rowCount,
  columnCount,
  onLoadSample,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-zinc-200 bg-white">
      <div className="mx-auto flex h-13 max-w-[1480px] items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-md bg-zinc-900 text-white">
              <FileSpreadsheet className="h-4 w-4" />
            </div>
            <span className="text-sm font-semibold tracking-tight text-zinc-900">
              CleanSheet
            </span>
          </div>

          <span className="text-zinc-300">/</span>

          {fileName ? (
            <div className="flex min-w-0 items-center gap-2">
              <span className="truncate font-mono text-xs font-medium text-zinc-700">
                {fileName}
              </span>
              <span className="hidden rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[11px] text-zinc-500 tabular-nums sm:inline-block">
                {rowCount.toLocaleString()} × {columnCount}
              </span>
            </div>
          ) : (
            <span className="text-xs text-zinc-400">CSV Standardizer</span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-3">
          <span className="hidden items-center gap-1.5 text-xs text-zinc-500 md:inline-flex">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            Client-side
          </span>

          <button
            type="button"
            onClick={onLoadSample}
            className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition hover:border-zinc-300 hover:bg-zinc-50 cursor-pointer"
          >
            <FlaskConical className="h-3.5 w-3.5 text-zinc-500" />
            Load Sample Messy CSV
          </button>
        </div>
      </div>
    </header>
  );
}
