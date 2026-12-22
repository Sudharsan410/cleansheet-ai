# CleanSheet

A fast, 100% client-side CSV cleaning and schema standardization workbench built with **Next.js App Router**, **TypeScript**, and **Tailwind CSS**. CleanSheet parses messy spreadsheets directly in the browser, maps inconsistent headers to target schemas, normalizes values deterministically, flags invalid fields, and exports UTF-8 BOM CSVs—with zero external API calls or server storage.

## Key Features

- **Smart Fuzzy Header Mapping (`autoMapHeaders`):** Matches messy column headers (e.g., `cust_nm`, `e-mail_addr`, `Ph#`, `co_name`, `signup_dt`, `loc_info`) to target schema columns using synonym dictionaries, token matching, and Dice bigram similarity, with per-column dropdown overrides.
- **Target Schema Presets & Custom Schemas:** Includes **CRM Contacts** and **Shopify Catalog** presets plus a **Custom** schema mode where field roles are inferred from column names.
- **Name & Text Normalization:** Trims whitespace, collapses repeated spaces, applies Title Case (preserving hyphenated names, apostrophes, and business acronyms), and splits full names into `first_name` / `last_name` when mapped to a single source column.
- **Strict Email, Date & Phone Validation:**
  - **Emails:** Trims, lowercases, and clears/flags malformed addresses (missing TLD, multiple `@`, consecutive dots).
  - **Phones (`libphonenumber-js`):** Normalizes international and local numbers to E.164 (`+14155550192`) using per-row country hints or a configurable default phone region (`US`, `IN`, `GB`, `CA`, `AU`, `DE`, `FR`, `JP`, or strict `+code` mode), deriving missing `country_code` values when possible and clearing non-phone placeholders (`-`, `ext. 402`).
  - **Dates (`chrono-node`):** Converts mixed formats (`May 14 2026`, `2026.06.01`, `July 19th 2026`, `12/05/2026`, `19/07/2026`, `2026年10月02日`) into `YYYY-MM-DD` while rejecting calendar-impossible dates such as `2026-02-30`.
- **Deduplication:** Optional toggle to remove duplicate rows matched on normalized email or E.164 phone number.
- **Before vs. After Diff Workbench & Export:** Paginated Side-by-Side and Tabbed comparison tables for 10,000+ row datasets, inline indicators for cleared invalid cells, and 1-click UTF-8 BOM CSV export (`cleaned-data.csv`).

## Tech Stack

- **Framework:** Next.js 16 (App Router, Turbopack), React 19, TypeScript
- **Styling:** Tailwind CSS v4, Lucide icons
- **CSV & Data Parsing:** `papaparse`, `libphonenumber-js`, `chrono-node`

## Project Structure

```text
app/
  layout.tsx          # App shell, metadata, and Geist font setup
  page.tsx            # Two-pane workbench state & cleaning workflow
  globals.css         # Theme tokens and base styles
components/
  Header.tsx          # Top workspace bar & sample loader
  CsvUploader.tsx     # Drag-and-drop PapaParse CSV importer & sample data trigger
  SchemaSelector.tsx  # Schema presets, custom columns & mapping dropdowns
  CleanControls.tsx   # Default phone region, deduplication toggle & run CTA
  ComparisonExport.tsx# Side-by-Side / Tabbed diff preview, pagination & BOM export
  DataTable.tsx       # Spreadsheet grid with inline validation flags
lib/
  csvCleaner.ts       # Pure TypeScript cleaning, mapping, validation & dedup engine
  sample-data.ts      # Built-in 14-row messy CSV fixture
  types.ts            # Shared TypeScript interfaces & schema presets
```

## Getting Started

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser and click **Load Sample Messy CSV** or drop your own `.csv` file.

### Production Build & Checks

```bash
npx tsc --noEmit
npm run lint
npm run build
```
