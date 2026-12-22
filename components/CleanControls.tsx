"use client";

import { Play } from "lucide-react";

interface CleanControlsProps {
  totalRawRows: number;
  targetColumnCount: number;
  deduplicate: boolean;
  onDeduplicateChange: (enabled: boolean) => void;
  onStartCleaning: () => void;
}

export function CleanControls({
  totalRawRows,
  targetColumnCount,
  deduplicate,
  onDeduplicateChange,
  onStartCleaning,
}: CleanControlsProps) {
  const canProcess = totalRawRows > 0 && targetColumnCount > 0;

  return (
    <div className="space-y-4 pt-4">
      <div className="space-y-2.5">
        <span className="block text-xs font-semibold uppercase tracking-wider text-zinc-500">
          Rules &amp; Execution
        </span>

        <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-zinc-200 bg-zinc-50/70 px-3 py-2.5 text-xs">
          <input
            type="checkbox"
            checked={deduplicate}
            onChange={(e) => onDeduplicateChange(e.target.checked)}
            className="mt-0.5 h-3.5 w-3.5 rounded border-zinc-300 text-indigo-600 focus:ring-indigo-500"
          />
          <span className="leading-snug">
            <span className="block font-medium text-zinc-900">
              Remove duplicate rows
            </span>
            <span className="text-[11px] text-zinc-500">
              Matches on normalized email or E.164 phone
            </span>
          </span>
        </label>

        <p className="text-[11px] leading-relaxed text-zinc-500">
          Standardizes whitespace, Title Case names/companies, email validation,
          E.164 phones, and <span className="font-mono">YYYY-MM-DD</span> dates.
        </p>
      </div>

      <button
        type="button"
        onClick={onStartCleaning}
        disabled={!canProcess}
        className={`inline-flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-xs font-semibold transition ${
          canProcess
            ? "bg-indigo-600 text-white shadow-2xs hover:bg-indigo-700 cursor-pointer"
            : "cursor-not-allowed bg-zinc-100 text-zinc-400"
        }`}
      >
        <Play className="h-3.5 w-3.5 fill-current" />
        Clean &amp; Standardize CSV
      </button>
    </div>
  );
}
