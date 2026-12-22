"use client";

import { RefreshCw } from "lucide-react";
import { SCHEMA_PRESETS, type SchemaPresetId } from "@/lib/types";

interface SchemaSelectorProps {
  selectedPreset: SchemaPresetId;
  onSelectPreset: (preset: SchemaPresetId) => void;
  customColumnsInput: string;
  onCustomColumnsInputChange: (value: string) => void;
  activeTargetColumns: string[];
  rawColumns: string[];
  columnMapping: Record<string, string>;
  onChangeColumnMapping: (targetColumn: string, sourceColumn: string) => void;
  onResetAutoMapping: () => void;
}

const PRESET_SHORT_LABELS: Record<SchemaPresetId, string> = {
  crm: "CRM Contacts",
  shopify: "Shopify Catalog",
  custom: "Custom",
};

export function SchemaSelector({
  selectedPreset,
  onSelectPreset,
  customColumnsInput,
  onCustomColumnsInputChange,
  activeTargetColumns,
  rawColumns,
  columnMapping,
  onChangeColumnMapping,
  onResetAutoMapping,
}: SchemaSelectorProps) {
  const activePreset = SCHEMA_PRESETS.find((p) => p.id === selectedPreset);

  return (
    <div className="space-y-4 border-b border-zinc-200 py-4">
      <div className="space-y-2">
        <span className="block text-xs font-semibold uppercase tracking-wider text-zinc-500">
          Target Schema
        </span>

        <div className="grid grid-cols-3 rounded-lg border border-zinc-200 bg-zinc-100/80 p-0.5">
          {(["crm", "shopify", "custom"] as SchemaPresetId[]).map((id) => {
            const isSelected = selectedPreset === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectPreset(id)}
                className={`rounded-md px-2 py-1.5 text-xs font-medium transition cursor-pointer ${
                  isSelected
                    ? "bg-white text-zinc-900 shadow-2xs"
                    : "text-zinc-500 hover:text-zinc-800"
                }`}
              >
                {PRESET_SHORT_LABELS[id]}
              </button>
            );
          })}
        </div>

        {activePreset && (
          <p className="text-[11px] leading-relaxed text-zinc-500">
            {activePreset.description}
          </p>
        )}
      </div>

      {selectedPreset === "custom" && (
        <div className="space-y-1.5">
          <label
            htmlFor="custom-columns-input"
            className="block text-xs font-medium text-zinc-700"
          >
            Comma-separated columns
          </label>
          <input
            id="custom-columns-input"
            type="text"
            value={customColumnsInput}
            onChange={(e) => onCustomColumnsInputChange(e.target.value)}
            placeholder="full_name, email, phone_e164, company"
            className="w-full rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 font-mono text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/15"
          />
        </div>
      )}

      {rawColumns.length > 0 && activeTargetColumns.length > 0 ? (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-700">
              Column Mapping
            </span>
            <button
              type="button"
              onClick={onResetAutoMapping}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-500 transition hover:text-zinc-900 cursor-pointer"
            >
              <RefreshCw className="h-3 w-3" />
              Auto-map
            </button>
          </div>

          <div className="divide-y divide-zinc-200 overflow-hidden rounded-lg border border-zinc-200 bg-white">
            {activeTargetColumns.map((targetCol) => {
              const selectedSource = columnMapping[targetCol] ?? "";
              return (
                <div
                  key={targetCol}
                  className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] items-center gap-2 px-2.5 py-1.5"
                >
                  <span
                    className="truncate font-mono text-[11px] font-medium text-zinc-800"
                    title={targetCol}
                  >
                    {targetCol}
                  </span>
                  <select
                    aria-label={`Source column for ${targetCol}`}
                    value={selectedSource}
                    onChange={(e) =>
                      onChangeColumnMapping(targetCol, e.target.value)
                    }
                    className={`w-full rounded border px-2 py-1 font-mono text-[11px] focus:border-indigo-500 focus:outline-none ${
                      selectedSource
                        ? "border-zinc-200 bg-zinc-50 text-zinc-800"
                        : "border-dashed border-zinc-300 bg-white text-zinc-400"
                    }`}
                  >
                    <option value="">— unmapped —</option>
                    {rawColumns.map((sourceCol) => (
                      <option key={sourceCol} value={sourceCol}>
                        {sourceCol}
                      </option>
                    ))}
                  </select>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="space-y-1.5">
          <span className="block text-[11px] font-medium text-zinc-500">
            Target fields ({activeTargetColumns.length})
          </span>
          <div className="flex flex-wrap gap-1">
            {activeTargetColumns.length > 0 ? (
              activeTargetColumns.map((col) => (
                <span
                  key={col}
                  className="rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-mono text-[11px] text-zinc-700"
                >
                  {col}
                </span>
              ))
            ) : (
              <span className="text-xs text-amber-600">
                Enter at least one column name.
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
