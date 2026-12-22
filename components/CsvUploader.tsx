"use client";

import { useRef, useState } from "react";
import Papa from "papaparse";
import {
  AlertCircle,
  FileSpreadsheet,
  FlaskConical,
  Trash2,
  Upload,
} from "lucide-react";
import type { CsvRow } from "@/lib/types";
import { SAMPLE_MESSY_CSV } from "@/lib/sample-data";

interface CsvUploaderProps {
  rawRows: CsvRow[];
  rawColumns: string[];
  fileName: string | null;
  variant?: "rail" | "canvas";
  onDataLoaded: (rows: CsvRow[], columns: string[], sourceName: string) => void;
  onClear: () => void;
}

function normalizeParsedRows(
  data: Record<string, unknown>[],
  metaFields?: string[]
): { rows: CsvRow[]; columns: string[] } {
  const detectedColumns =
    metaFields && metaFields.length > 0
      ? metaFields.filter((col) => col.trim().length > 0)
      : data.length > 0
        ? Object.keys(data[0])
        : [];

  const rows: CsvRow[] = data.map((item) => {
    const normalized: CsvRow = {};
    for (const col of detectedColumns) {
      const val = item[col];
      normalized[col] = val == null ? "" : String(val);
    }
    return normalized;
  });

  return { rows, columns: detectedColumns };
}

export function parseSampleCsv(
  onDataLoaded: (rows: CsvRow[], columns: string[], sourceName: string) => void
) {
  Papa.parse<Record<string, unknown>>(SAMPLE_MESSY_CSV, {
    header: true,
    skipEmptyLines: true,
    complete: (results) => {
      const { rows, columns } = normalizeParsedRows(
        results.data,
        results.meta.fields
      );
      if (rows.length > 0 && columns.length > 0) {
        onDataLoaded(rows, columns, "sample-messy-contacts.csv");
      }
    },
  });
}

export function CsvUploader({
  rawRows,
  rawColumns,
  fileName,
  variant = "rail",
  onDataLoaded,
  onClear,
}: CsvUploaderProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);

  const parseFile = (file: File | undefined) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".csv") && file.type !== "text/csv") {
      setParseError("Please select a valid .csv file.");
      return;
    }

    setParseError(null);

    Papa.parse<Record<string, unknown>>(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        if (results.errors.length > 0 && results.data.length === 0) {
          setParseError(
            results.errors[0]?.message || "Could not parse the CSV file."
          );
          return;
        }

        const { rows, columns } = normalizeParsedRows(
          results.data,
          results.meta.fields
        );

        if (rows.length === 0 || columns.length === 0) {
          setParseError("No valid rows or headers found in CSV.");
          return;
        }

        onDataLoaded(rows, columns, file.name);
      },
      error: (err) => {
        setParseError(err.message || "Failed to read CSV file.");
      },
    });
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    parseFile(e.dataTransfer.files?.[0]);
  };

  const fileInput = (
    <input
      ref={inputRef}
      type="file"
      accept=".csv,text/csv"
      className="hidden"
      onChange={(e) => {
        parseFile(e.target.files?.[0]);
        e.target.value = "";
      }}
    />
  );

  if (variant === "canvas") {
    return (
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`flex min-h-[460px] flex-col items-center justify-center rounded-xl border bg-white p-8 text-center transition ${
          isDragging
            ? "border-indigo-500 bg-indigo-50/30 ring-2 ring-indigo-500/10"
            : "border-zinc-200"
        }`}
      >
        {fileInput}
        <div className="mx-auto max-w-md space-y-5">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-700">
            <Upload className="h-5 w-5" />
          </div>

          <div className="space-y-1.5">
            <h2 className="text-base font-semibold tracking-tight text-zinc-900">
              Drop a CSV file to inspect and standardize
            </h2>
            <p className="text-xs leading-relaxed text-zinc-500">
              Parsing, fuzzy column mapping, E.164 phone formatting, ISO date
              normalization, and deduplication run locally in your browser.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-md bg-zinc-900 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-zinc-800 cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5" />
              Choose CSV File
            </button>
            <button
              type="button"
              onClick={() => parseSampleCsv(onDataLoaded)}
              className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-700 transition hover:border-zinc-300 hover:bg-zinc-50 cursor-pointer"
            >
              <FlaskConical className="h-3.5 w-3.5 text-zinc-500" />
              Load Sample Messy CSV
            </button>
          </div>

          {parseError && (
            <div className="flex items-center justify-center gap-2 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>{parseError}</span>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3 border-b border-zinc-200 pb-4">
      {fileInput}
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
          Source
        </span>
        {rawRows.length > 0 && (
          <button
            type="button"
            onClick={onClear}
            className="inline-flex items-center gap-1 text-xs font-medium text-zinc-500 transition hover:text-zinc-900 cursor-pointer"
          >
            <Trash2 className="h-3 w-3" />
            Clear
          </button>
        )}
      </div>

      {rawRows.length > 0 ? (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-zinc-200 bg-zinc-50/80 px-3 py-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <FileSpreadsheet className="h-4 w-4 shrink-0 text-zinc-600" />
            <div className="min-w-0">
              <p className="truncate font-mono text-xs font-medium text-zinc-900">
                {fileName}
              </p>
              <p className="text-[11px] text-zinc-500 tabular-nums">
                {rawRows.length.toLocaleString()} rows • {rawColumns.length}{" "}
                columns
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="shrink-0 rounded border border-zinc-200 bg-white px-2 py-1 text-[11px] font-medium text-zinc-700 transition hover:bg-zinc-50 cursor-pointer"
          >
            Replace
          </button>
        </div>
      ) : (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          onClick={() => inputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          className={`flex cursor-pointer items-center justify-between rounded-lg border border-dashed px-3 py-3 text-xs transition ${
            isDragging
              ? "border-indigo-500 bg-indigo-50/40"
              : "border-zinc-300 bg-zinc-50/60 hover:border-zinc-400 hover:bg-zinc-50"
          }`}
        >
          <span className="font-medium text-zinc-700">
            Drop <span className="font-mono">.csv</span> or browse
          </span>
          <Upload className="h-3.5 w-3.5 text-zinc-500" />
        </div>
      )}

      {parseError && (
        <div className="flex items-start gap-2 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-2 text-xs text-rose-700">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{parseError}</span>
        </div>
      )}
    </div>
  );
}
