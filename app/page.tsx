"use client";

import { useMemo, useState } from "react";
import { Header } from "@/components/Header";
import { CsvUploader, parseSampleCsv } from "@/components/CsvUploader";
import { SchemaSelector } from "@/components/SchemaSelector";
import { CleanControls } from "@/components/CleanControls";
import { ComparisonExport } from "@/components/ComparisonExport";
import { DataTable } from "@/components/DataTable";
import {
  autoMapHeaders,
  cleanCsvData,
  type DefaultPhoneCountry,
  type RowValidationFlags,
} from "@/lib/csvCleaner";
import {
  SCHEMA_PRESETS,
  type CsvRow,
  type SchemaPresetId,
} from "@/lib/types";

export default function Home() {
  const [rawRows, setRawRows] = useState<CsvRow[]>([]);
  const [rawColumns, setRawColumns] = useState<string[]>([]);
  const [fileName, setFileName] = useState<string | null>(null);

  const [selectedPreset, setSelectedPreset] = useState<SchemaPresetId>("crm");
  const [customColumnsInput, setCustomColumnsInput] = useState<string>(
    "full_name, email, phone_e164, company, signup_date_iso, country_code"
  );
  const [manualMappingOverrides, setManualMappingOverrides] = useState<
    Record<string, string>
  >({});
  const [deduplicate, setDeduplicate] = useState<boolean>(true);
  const [defaultCountry, setDefaultCountry] =
    useState<DefaultPhoneCountry>("US");

  const [cleanedRows, setCleanedRows] = useState<CsvRow[]>([]);
  const [cleanedColumns, setCleanedColumns] = useState<string[]>([]);
  const [comparedRawRows, setComparedRawRows] = useState<CsvRow[]>([]);
  const [rowFlags, setRowFlags] = useState<Record<number, RowValidationFlags>>(
    {}
  );
  const [lastStats, setLastStats] = useState<{
    cleanedCount: number;
    duplicatesRemoved: number;
    invalidEmailCount: number;
    invalidPhoneCount: number;
    invalidDateCount: number;
    durationMs: number;
  } | null>(null);

  const activeTargetColumns = useMemo(() => {
    if (selectedPreset === "custom") {
      return Array.from(
        new Set(
          customColumnsInput
            .split(",")
            .map((c) => c.trim())
            .filter(Boolean)
        )
      );
    }

    const preset = SCHEMA_PRESETS.find((p) => p.id === selectedPreset);
    return preset ? preset.columns : [];
  }, [selectedPreset, customColumnsInput]);

  const autoMappedColumns = useMemo(
    () => autoMapHeaders(rawColumns, activeTargetColumns),
    [rawColumns, activeTargetColumns]
  );

  const effectiveColumnMapping = useMemo(() => {
    const merged: Record<string, string> = {};
    for (const targetCol of activeTargetColumns) {
      if (targetCol in manualMappingOverrides) {
        merged[targetCol] = manualMappingOverrides[targetCol];
      } else {
        merged[targetCol] = autoMappedColumns[targetCol] ?? "";
      }
    }
    return merged;
  }, [activeTargetColumns, autoMappedColumns, manualMappingOverrides]);

  const resetResults = () => {
    setCleanedRows([]);
    setCleanedColumns([]);
    setComparedRawRows([]);
    setRowFlags({});
    setLastStats(null);
  };

  const handleDataLoaded = (
    rows: CsvRow[],
    columns: string[],
    sourceName: string
  ) => {
    setRawRows(rows);
    setRawColumns(columns);
    setFileName(sourceName);
    setManualMappingOverrides({});
    resetResults();
  };

  const handleClear = () => {
    setRawRows([]);
    setRawColumns([]);
    setFileName(null);
    setManualMappingOverrides({});
    resetResults();
  };

  const handleSelectPreset = (preset: SchemaPresetId) => {
    setSelectedPreset(preset);
    setManualMappingOverrides({});
    resetResults();
  };

  const handleChangeColumnMapping = (
    targetColumn: string,
    sourceColumn: string
  ) => {
    setManualMappingOverrides((prev) => ({
      ...prev,
      [targetColumn]: sourceColumn,
    }));
  };

  const handleResetAutoMapping = () => {
    setManualMappingOverrides({});
  };

  const handleStartCleaning = () => {
    if (rawRows.length === 0 || activeTargetColumns.length === 0) return;

    const result = cleanCsvData({
      rows: rawRows,
      targetColumns: activeTargetColumns,
      columnMapping: effectiveColumnMapping,
      deduplicate,
      defaultCountry,
    });

    setCleanedRows(result.cleanedRows);
    setCleanedColumns(result.targetColumns);
    setComparedRawRows(result.sourceRowsKept);
    setRowFlags(result.rowFlags);
    setLastStats({
      cleanedCount: result.cleanedRows.length,
      duplicatesRemoved: result.duplicatesRemoved,
      invalidEmailCount: result.invalidEmailCount,
      invalidPhoneCount: result.invalidPhoneCount,
      invalidDateCount: result.invalidDateCount,
      durationMs: result.durationMs,
    });
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#f6f7f9]">
      <Header
        fileName={fileName}
        rowCount={rawRows.length}
        columnCount={rawColumns.length}
        onLoadSample={() => parseSampleCsv(handleDataLoaded)}
      />

      <main className="mx-auto w-full max-w-[1480px] flex-1 px-4 py-5 sm:px-6">
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[340px_minmax(0,1fr)] xl:grid-cols-[360px_minmax(0,1fr)]">
          <aside className="rounded-xl border border-zinc-200 bg-white p-4 lg:sticky lg:top-[68px]">
            <CsvUploader
              rawRows={rawRows}
              rawColumns={rawColumns}
              fileName={fileName}
              variant="rail"
              onDataLoaded={handleDataLoaded}
              onClear={handleClear}
            />

            <SchemaSelector
              selectedPreset={selectedPreset}
              onSelectPreset={handleSelectPreset}
              customColumnsInput={customColumnsInput}
              onCustomColumnsInputChange={(val) => {
                setCustomColumnsInput(val);
                resetResults();
              }}
              activeTargetColumns={activeTargetColumns}
              rawColumns={rawColumns}
              columnMapping={effectiveColumnMapping}
              onChangeColumnMapping={handleChangeColumnMapping}
              onResetAutoMapping={handleResetAutoMapping}
            />

            <CleanControls
              totalRawRows={rawRows.length}
              targetColumnCount={activeTargetColumns.length}
              deduplicate={deduplicate}
              onDeduplicateChange={setDeduplicate}
              defaultCountry={defaultCountry}
              onDefaultCountryChange={setDefaultCountry}
              onStartCleaning={handleStartCleaning}
            />
          </aside>

          <section className="min-w-0">
            {rawRows.length === 0 ? (
              <CsvUploader
                rawRows={rawRows}
                rawColumns={rawColumns}
                fileName={fileName}
                variant="canvas"
                onDataLoaded={handleDataLoaded}
                onClear={handleClear}
              />
            ) : cleanedRows.length === 0 ? (
              <div className="rounded-xl border border-zinc-200 bg-white">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 px-4 py-3">
                  <div className="flex items-center gap-2.5 text-xs">
                    <span className="font-semibold text-zinc-900">
                      Raw Input Preview
                    </span>
                    <span className="text-zinc-300">•</span>
                    <span className="font-mono text-zinc-500 tabular-nums">
                      showing {Math.min(50, rawRows.length)} of{" "}
                      {rawRows.length.toLocaleString()} rows
                    </span>
                  </div>

                  <span className="text-xs text-zinc-500">
                    Review column mappings on the left, then click{" "}
                    <span className="font-medium text-zinc-800">
                      Clean &amp; Standardize CSV
                    </span>
                    .
                  </span>
                </div>

                <div className="p-4">
                  <DataTable
                    columns={rawColumns}
                    rows={rawRows}
                    maxRows={50}
                    variant="raw"
                  />
                </div>
              </div>
            ) : (
              <ComparisonExport
                originalRows={comparedRawRows}
                originalColumns={rawColumns}
                cleanedRows={cleanedRows}
                cleanedColumns={cleanedColumns}
                duplicatesRemoved={lastStats?.duplicatesRemoved ?? 0}
                invalidEmailCount={lastStats?.invalidEmailCount ?? 0}
                invalidPhoneCount={lastStats?.invalidPhoneCount ?? 0}
                invalidDateCount={lastStats?.invalidDateCount ?? 0}
                durationMs={lastStats?.durationMs ?? 0}
                rowFlags={rowFlags}
              />
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
