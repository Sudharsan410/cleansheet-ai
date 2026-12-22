export type CsvRow = Record<string, string>;

export type SchemaPresetId = "crm" | "shopify" | "custom";

export interface SchemaPreset {
  id: Exclude<SchemaPresetId, "custom">;
  label: string;
  description: string;
  columns: string[];
}

export const SCHEMA_PRESETS: SchemaPreset[] = [
  {
    id: "crm",
    label: "Clean CRM Contacts",
    description:
      "Split names, normalize E.164 phones, ISO dates & country codes",
    columns: [
      "first_name",
      "last_name",
      "email",
      "phone_e164",
      "company",
      "signup_date_iso",
      "country_code",
    ],
  },
  {
    id: "shopify",
    label: "Shopify Product Catalog",
    description:
      "Standardize product titles, SKUs, USD pricing, tags & SEO copy",
    columns: [
      "title",
      "sku",
      "price_usd",
      "category",
      "tags",
      "seo_description",
    ],
  },
];
