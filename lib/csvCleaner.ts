import * as chrono from "chrono-node";
import {
  isSupportedCountry,
  parsePhoneNumberFromString,
  type CountryCode,
} from "libphonenumber-js";
import type { CsvRow } from "@/lib/types";

export interface CleanCsvOptions {
  rows: CsvRow[];
  targetColumns: string[];
  columnMapping?: Record<string, string>;
  deduplicate?: boolean;
}

export interface RowValidationFlags {
  invalidEmailColumns: string[];
}

export interface CleanCsvResult {
  cleanedRows: CsvRow[];
  sourceRowsKept: CsvRow[];
  targetColumns: string[];
  columnMapping: Record<string, string>;
  duplicatesRemoved: number;
  invalidEmailCount: number;
  rowFlags: Record<number, RowValidationFlags>;
  durationMs: number;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const HEADER_SYNONYMS: Record<string, string[]> = {
  first_name: [
    "first_name",
    "firstname",
    "first",
    "fname",
    "given_name",
    "given",
    "cust_nm",
    "customer_name",
    "full_name",
    "fullname",
    "contact_name",
    "name",
  ],
  last_name: [
    "last_name",
    "lastname",
    "last",
    "lname",
    "surname",
    "family_name",
    "cust_nm",
    "customer_name",
    "full_name",
    "fullname",
    "contact_name",
    "name",
  ],
  full_name: [
    "full_name",
    "fullname",
    "cust_nm",
    "customer_name",
    "contact_name",
    "name",
    "person",
  ],
  email: [
    "email",
    "e_mail",
    "email_addr",
    "e_mail_addr",
    "email_address",
    "work_email",
    "mail",
    "contact_email",
  ],
  phone_e164: [
    "phone_e164",
    "phone",
    "phone_number",
    "ph",
    "ph#",
    "mobile",
    "cell",
    "tel",
    "telephone",
    "contact_phone",
    "whatsapp",
  ],
  company: [
    "company",
    "company_name",
    "co_name",
    "co",
    "org",
    "organization",
    "employer",
    "business",
    "account",
    "firm",
  ],
  signup_date_iso: [
    "signup_date_iso",
    "signup_date",
    "signup_dt",
    "signup",
    "joined_date",
    "join_date",
    "created_at",
    "created_date",
    "reg_date",
    "dt",
    "date",
  ],
  country_code: [
    "country_code",
    "country",
    "ctry",
    "loc",
    "loc_info",
    "location",
    "nation",
    "region",
    "geo",
    "address",
  ],
  title: [
    "title",
    "product_title",
    "product_name",
    "item_name",
    "prod_name",
    "name",
  ],
  sku: ["sku", "item_sku", "product_sku", "code", "item_code", "product_code"],
  price_usd: ["price_usd", "price", "cost", "amount", "retail_price", "usd"],
  category: ["category", "cat", "product_type", "type", "department", "dept"],
  tags: ["tags", "tag", "keywords", "labels"],
  seo_description: [
    "seo_description",
    "description",
    "desc",
    "product_description",
    "summary",
    "details",
  ],
};

const COUNTRY_NAME_TO_ISO: Record<string, CountryCode> = {
  us: "US",
  usa: "US",
  "u.s.": "US",
  "u.s.a.": "US",
  "united states": "US",
  "united states of america": "US",
  america: "US",
  uk: "GB",
  "u.k.": "GB",
  gb: "GB",
  "great britain": "GB",
  "united kingdom": "GB",
  england: "GB",
  scotland: "GB",
  wales: "GB",
  in: "IN",
  ind: "IN",
  india: "IN",
  ca: "CA",
  can: "CA",
  canada: "CA",
  de: "DE",
  deu: "DE",
  germany: "DE",
  deutschland: "DE",
  fr: "FR",
  fra: "FR",
  france: "FR",
  nl: "NL",
  nld: "NL",
  netherlands: "NL",
  "the netherlands": "NL",
  holland: "NL",
  mx: "MX",
  mex: "MX",
  mexico: "MX",
  se: "SE",
  swe: "SE",
  sweden: "SE",
  ie: "IE",
  irl: "IE",
  ireland: "IE",
  jp: "JP",
  jpn: "JP",
  japan: "JP",
  au: "AU",
  aus: "AU",
  australia: "AU",
  es: "ES",
  esp: "ES",
  spain: "ES",
  it: "IT",
  ita: "IT",
  italy: "IT",
  br: "BR",
  bra: "BR",
  brazil: "BR",
  sg: "SG",
  sgp: "SG",
  singapore: "SG",
  ae: "AE",
  uae: "AE",
  "united arab emirates": "AE",
};

const DEFAULT_PHONE_COUNTRIES: CountryCode[] = ["US", "IN", "GB"];

const PRESERVE_ACRONYMS = new Set([
  "LLC",
  "LLP",
  "BV",
  "SA",
  "AB",
  "AG",
  "NV",
  "PLC",
  "USA",
  "UK",
  "US",
  "AI",
  "IT",
  "HR",
  "SEO",
  "USB",
  "LED",
  "HD",
]);

function normalizeHeaderKey(header: string): string {
  return header
    .trim()
    .toLowerCase()
    .replace(/[#]+/g, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function tokenizeHeader(header: string): string[] {
  return normalizeHeaderKey(header).split("_").filter(Boolean);
}

function diceSimilarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;

  const bigramsA = new Map<string, number>();
  for (let i = 0; i < a.length - 1; i++) {
    const bg = a.slice(i, i + 2);
    bigramsA.set(bg, (bigramsA.get(bg) ?? 0) + 1);
  }

  let matches = 0;
  for (let i = 0; i < b.length - 1; i++) {
    const bg = b.slice(i, i + 2);
    const count = bigramsA.get(bg) ?? 0;
    if (count > 0) {
      matches++;
      bigramsA.set(bg, count - 1);
    }
  }

  return (2 * matches) / (a.length - 1 + (b.length - 1));
}

function scoreHeaderMatch(targetCol: string, sourceCol: string): number {
  const normTarget = normalizeHeaderKey(targetCol);
  const normSource = normalizeHeaderKey(sourceCol);

  if (!normTarget || !normSource) return 0;
  if (normTarget === normSource) return 100;

  const synonyms =
    HEADER_SYNONYMS[normTarget] ??
    Object.entries(HEADER_SYNONYMS).find(([key]) =>
      normTarget.includes(key)
    )?.[1] ??
    [];

  // Exact match against known synonyms (prioritize earlier/more specific synonyms)
  for (let i = 0; i < synonyms.length; i++) {
    const syn = normalizeHeaderKey(synonyms[i]);
    if (normSource === syn) {
      return 92 - i * 0.5;
    }
  }

  // Substring or token containment against synonyms or target
  const sourceTokens = new Set(tokenizeHeader(sourceCol));
  const targetTokens = tokenizeHeader(targetCol);

  let tokenHits = 0;
  for (const tok of targetTokens) {
    if (sourceTokens.has(tok)) tokenHits++;
  }
  if (tokenHits > 0) {
    return 65 + (tokenHits / Math.max(targetTokens.length, 1)) * 20;
  }

  for (const syn of synonyms) {
    const normSyn = normalizeHeaderKey(syn);
    if (normSyn.length >= 3 && normSource.includes(normSyn)) {
      return 70;
    }
    const sim = diceSimilarity(normSource, normSyn);
    if (sim >= 0.72) {
      return 55 + sim * 20;
    }
  }

  const directSim = diceSimilarity(normSource, normTarget);
  return directSim >= 0.55 ? directSim * 60 : 0;
}

/**
 * Automatically maps messy source CSV headers to the requested target columns.
 */
export function autoMapHeaders(
  sourceColumns: string[],
  targetColumns: string[]
): Record<string, string> {
  const mapping: Record<string, string> = {};

  for (const target of targetColumns) {
    let bestSource = "";
    let bestScore = 0;

    for (const source of sourceColumns) {
      const score = scoreHeaderMatch(target, source);
      if (score > bestScore) {
        bestScore = score;
        bestSource = source;
      }
    }

    mapping[target] = bestScore >= 32 ? bestSource : "";
  }

  return mapping;
}

export function collapseWhitespace(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function capitalizeWord(word: string, preserveAcronyms: boolean): string {
  if (!word) return "";

  const upper = word.toUpperCase();
  if (preserveAcronyms && PRESERVE_ACRONYMS.has(upper)) {
    return upper;
  }

  // Handle hyphenated names/words like Marie-Claire
  if (word.includes("-")) {
    return word
      .split("-")
      .map((part) => capitalizeWord(part, preserveAcronyms))
      .join("-");
  }

  // Handle apostrophes like O'Connor or D'Angelo
  if (word.includes("'")) {
    const parts = word.split("'");
    return parts
      .map((part, idx) => {
        if (!part) return "";
        if (idx === 0 && part.length <= 2) {
          return part.charAt(0).toUpperCase() + part.slice(1).toLowerCase();
        }
        return part.charAt(0).toUpperCase() + part.slice(1).toLowerCase();
      })
      .join("'");
  }

  const lower = word.toLowerCase();
  if (lower === "gmbh") return "GmbH";
  if (lower === "inc." || lower === "inc") return word.endsWith(".") ? "Inc." : "Inc";
  if (lower === "ltd." || lower === "ltd") return word.endsWith(".") ? "Ltd." : "Ltd";
  if (lower === "co." || lower === "co") return word.endsWith(".") ? "Co." : "Co";

  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

export function toTitleCase(
  value: string,
  options: { preserveAcronyms?: boolean; replaceUnderscores?: boolean } = {}
): string {
  const { preserveAcronyms = true, replaceUnderscores = false } = options;
  let cleaned = collapseWhitespace(value);
  if (!cleaned) return "";
  if (replaceUnderscores) {
    cleaned = collapseWhitespace(cleaned.replace(/_/g, " "));
  }
  return cleaned
    .split(" ")
    .map((word) => capitalizeWord(word, preserveAcronyms))
    .join(" ");
}

export function splitFullName(fullName: string): {
  firstName: string;
  lastName: string;
} {
  const normalized = toTitleCase(fullName, {
    preserveAcronyms: false,
    replaceUnderscores: true,
  });
  if (!normalized) {
    return { firstName: "", lastName: "" };
  }
  const parts = normalized.split(" ");
  if (parts.length === 1) {
    return { firstName: parts[0], lastName: "" };
  }
  return {
    firstName: parts[0],
    lastName: parts.slice(1).join(" "),
  };
}

export function cleanEmail(value: string): {
  email: string;
  isValid: boolean;
} {
  const email = collapseWhitespace(value).replace(/\s+/g, "").toLowerCase();
  if (!email) {
    return { email: "", isValid: true };
  }
  return {
    email,
    isValid: EMAIL_REGEX.test(email),
  };
}

export function resolveCountryCode(value: string): CountryCode | undefined {
  const cleaned = collapseWhitespace(value)
    .toLowerCase()
    .replace(/[.,]+$/g, "");
  if (!cleaned) return undefined;

  const mapped = COUNTRY_NAME_TO_ISO[cleaned];
  if (mapped) return mapped;

  const upper = cleaned.toUpperCase();
  if (upper.length === 2 && isSupportedCountry(upper)) {
    return upper;
  }

  // Check if any known country name is contained inside a longer location string
  for (const [key, iso] of Object.entries(COUNTRY_NAME_TO_ISO)) {
    if (key.length >= 4 && cleaned.includes(key)) {
      return iso;
    }
  }

  return undefined;
}

export function normalizePhoneE164(
  rawPhone: string,
  countryHint?: CountryCode
): string {
  let cleaned = collapseWhitespace(rawPhone);
  if (!cleaned) return "";

  // Convert international 00 prefix (e.g. 0049 30 901820) to +
  if (cleaned.startsWith("00") && cleaned.length > 4) {
    cleaned = `+${cleaned.slice(2)}`;
  }

  // If number already starts with '+', parse internationally first
  if (cleaned.startsWith("+")) {
    const parsedIntl = parsePhoneNumberFromString(cleaned);
    if (parsedIntl && (parsedIntl.isValid() || parsedIntl.isPossible())) {
      return parsedIntl.number;
    }
  }

  const candidateCountries: CountryCode[] = countryHint
    ? [
        countryHint,
        ...DEFAULT_PHONE_COUNTRIES.filter((c) => c !== countryHint),
      ]
    : DEFAULT_PHONE_COUNTRIES;

  // Try strict validity first across candidates
  for (const country of candidateCountries) {
    const parsed = parsePhoneNumberFromString(cleaned, country);
    if (parsed && parsed.isValid()) {
      return parsed.number;
    }
  }

  // Fallback to isPossible() (handles fictional/test ranges like 555-01xx)
  for (const country of candidateCountries) {
    const parsed = parsePhoneNumberFromString(cleaned, country);
    if (parsed && parsed.isPossible()) {
      return parsed.number;
    }
  }

  // Last resort: try raw digits with leading '+' if it looks like an international number with country code
  const digitsOnly = cleaned.replace(/\D/g, "");
  if (digitsOnly.length >= 11 && digitsOnly.length <= 15) {
    const parsedWithPlus = parsePhoneNumberFromString(`+${digitsOnly}`);
    if (
      parsedWithPlus &&
      (parsedWithPlus.isValid() || parsedWithPlus.isPossible())
    ) {
      return parsedWithPlus.number;
    }
  }

  return cleaned;
}

function pad2(num: number): string {
  return String(num).padStart(2, "0");
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const d = new Date(Date.UTC(year, month - 1, day));
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day
  );
}

export function standardizeDateIso(rawDate: string): string {
  const cleaned = collapseWhitespace(rawDate);
  if (!cleaned) return "";

  // Match explicit YYYY-MM-DD, YYYY/MM/DD, YYYY.MM.DD, or YYYY年MM月DD日 without timezone shifts
  const isoLike = cleaned.match(
    /^(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})日?$/
  );
  if (isoLike) {
    const year = Number(isoLike[1]);
    const month = Number(isoLike[2]);
    const day = Number(isoLike[3]);
    if (isValidCalendarDate(year, month, day)) {
      return `${year}-${pad2(month)}-${pad2(day)}`;
    }
  }

  // Try chrono-node US parser first, then GB parser (handles DD/MM/YYYY like 19/07/2026)
  const usResults = chrono.parse(cleaned);
  const gbResults = usResults.length === 0 ? chrono.en.GB.parse(cleaned) : [];
  const match = usResults[0] ?? gbResults[0];

  if (match) {
    const year = match.start.get("year");
    const month = match.start.get("month");
    const day = match.start.get("day");
    if (year != null && month != null && day != null) {
      if (isValidCalendarDate(year, month, day)) {
        return `${year}-${pad2(month)}-${pad2(day)}`;
      }
    }
  }

  return cleaned;
}

function inferColumnRole(
  targetColumn: string
):
  | "first_name"
  | "last_name"
  | "full_name"
  | "email"
  | "phone"
  | "date"
  | "country_code"
  | "company"
  | "sku"
  | "price"
  | "tags"
  | "category"
  | "title"
  | "text" {
  const norm = normalizeHeaderKey(targetColumn);

  if (
    norm === "first_name" ||
    norm === "firstname" ||
    norm === "fname" ||
    norm.includes("first_name")
  ) {
    return "first_name";
  }
  if (
    norm === "last_name" ||
    norm === "lastname" ||
    norm === "lname" ||
    norm === "surname" ||
    norm.includes("last_name")
  ) {
    return "last_name";
  }
  if (norm === "full_name" || norm === "fullname" || norm === "name") {
    return "full_name";
  }
  if (norm.includes("email") || norm === "mail") {
    return "email";
  }
  if (
    norm.includes("phone") ||
    norm.includes("mobile") ||
    norm === "tel" ||
    norm === "telephone" ||
    norm === "cell"
  ) {
    return "phone";
  }
  if (
    norm.includes("date") ||
    norm.endsWith("_dt") ||
    norm === "dt" ||
    norm === "created_at"
  ) {
    return "date";
  }
  if (norm.includes("country")) {
    return "country_code";
  }
  if (
    norm.includes("company") ||
    norm.includes("organization") ||
    norm === "org"
  ) {
    return "company";
  }
  if (norm.includes("sku")) {
    return "sku";
  }
  if (norm.includes("price") || norm.includes("cost") || norm.includes("amount")) {
    return "price";
  }
  if (norm.includes("tag")) {
    return "tags";
  }
  if (norm.includes("category")) {
    return "category";
  }
  if (norm.includes("title")) {
    return "title";
  }

  return "text";
}

function extractRowCountryHint(
  row: CsvRow,
  sourceColumns: string[],
  mapping: Record<string, string>
): CountryCode | undefined {
  const mappedCountrySource = Object.entries(mapping).find(
    ([target]) => inferColumnRole(target) === "country_code"
  )?.[1];

  const candidateCols = [
    ...(mappedCountrySource ? [mappedCountrySource] : []),
    ...sourceColumns.filter((col) => {
      const n = normalizeHeaderKey(col);
      return (
        n.includes("country") ||
        n.includes("loc") ||
        n === "ctry" ||
        n === "nation" ||
        n === "region"
      );
    }),
  ];

  for (const col of candidateCols) {
    const val = row[col];
    if (val) {
      const resolved = resolveCountryCode(val);
      if (resolved) return resolved;
    }
  }

  return undefined;
}

/**
 * Pure client-side CSV cleaner supporting fuzzy header mapping, name splitting,
 * email validation, E.164 phone normalization, ISO date standardization, and deduplication.
 */
export function cleanCsvData({
  rows,
  targetColumns,
  columnMapping,
  deduplicate = false,
}: CleanCsvOptions): CleanCsvResult {
  const startedAt =
    typeof performance !== "undefined" ? performance.now() : Date.now();

  const sourceColumns = rows.length > 0 ? Object.keys(rows[0]) : [];
  const effectiveMapping =
    columnMapping ?? autoMapHeaders(sourceColumns, targetColumns);

  // Detect if first_name and last_name share the same source column (or map to a full-name column)
  const firstNameTarget = targetColumns.find(
    (c) => inferColumnRole(c) === "first_name"
  );
  const lastNameTarget = targetColumns.find(
    (c) => inferColumnRole(c) === "last_name"
  );
  const firstSource = firstNameTarget ? effectiveMapping[firstNameTarget] : "";
  const lastSource = lastNameTarget ? effectiveMapping[lastNameTarget] : "";
  const shouldSplitFullName =
    Boolean(firstNameTarget && lastNameTarget) &&
    Boolean(firstSource) &&
    firstSource === lastSource;

  const cleanedRows: CsvRow[] = [];
  const sourceRowsKept: CsvRow[] = [];
  const rowFlags: Record<number, RowValidationFlags> = {};
  let invalidEmailCount = 0;
  let duplicatesRemoved = 0;

  const seenEmails = new Set<string>();
  const seenPhones = new Set<string>();

  for (const row of rows) {
    const countryHint = extractRowCountryHint(
      row,
      sourceColumns,
      effectiveMapping
    );
    const cleanedRow: CsvRow = {};
    const invalidEmailColumns: string[] = [];

    for (const targetCol of targetColumns) {
      const sourceCol = effectiveMapping[targetCol];
      const rawValue = sourceCol ? (row[sourceCol] ?? "") : "";
      const role = inferColumnRole(targetCol);

      let nextValue = collapseWhitespace(rawValue);

      switch (role) {
        case "first_name": {
          if (shouldSplitFullName) {
            nextValue = splitFullName(rawValue).firstName;
          } else {
            nextValue = toTitleCase(rawValue, {
              preserveAcronyms: false,
              replaceUnderscores: true,
            });
          }
          break;
        }
        case "last_name": {
          if (shouldSplitFullName) {
            nextValue = splitFullName(rawValue).lastName;
          } else {
            nextValue = toTitleCase(rawValue, {
              preserveAcronyms: false,
              replaceUnderscores: true,
            });
          }
          break;
        }
        case "full_name": {
          nextValue = toTitleCase(rawValue, {
            preserveAcronyms: false,
            replaceUnderscores: true,
          });
          break;
        }
        case "email": {
          const emailRes = cleanEmail(rawValue);
          nextValue = emailRes.email;
          if (!emailRes.isValid) {
            invalidEmailColumns.push(targetCol);
          }
          break;
        }
        case "phone": {
          nextValue = normalizePhoneE164(rawValue, countryHint);
          break;
        }
        case "date": {
          nextValue = standardizeDateIso(rawValue);
          break;
        }
        case "country_code": {
          const resolved = resolveCountryCode(rawValue);
          nextValue = resolved ?? nextValue.toUpperCase();
          break;
        }
        case "company":
        case "title": {
          nextValue = toTitleCase(rawValue, { preserveAcronyms: true });
          break;
        }
        case "category": {
          nextValue = toTitleCase(rawValue, { preserveAcronyms: true });
          break;
        }
        case "sku": {
          nextValue = collapseWhitespace(rawValue)
            .replace(/\s+/g, "-")
            .toUpperCase();
          break;
        }
        case "price": {
          const numeric = rawValue.replace(/[^0-9.-]/g, "");
          const parsed = Number(numeric);
          nextValue =
            numeric !== "" && Number.isFinite(parsed)
              ? parsed.toFixed(2)
              : collapseWhitespace(rawValue);
          break;
        }
        case "tags": {
          nextValue = rawValue
            .split(",")
            .map((t) => collapseWhitespace(t).toLowerCase())
            .filter(Boolean)
            .join(", ");
          break;
        }
        case "text":
        default: {
          nextValue = collapseWhitespace(rawValue);
          break;
        }
      }

      cleanedRow[targetCol] = nextValue;
    }

    if (deduplicate) {
      const emailKey = targetColumns
        .filter((col) => inferColumnRole(col) === "email")
        .map((col) => cleanedRow[col])
        .find(Boolean);
      const phoneKey = targetColumns
        .filter((col) => inferColumnRole(col) === "phone")
        .map((col) => cleanedRow[col])
        .find((val) => val && val.startsWith("+"));

      const isDupByEmail = Boolean(emailKey && seenEmails.has(emailKey));
      const isDupByPhone = Boolean(phoneKey && seenPhones.has(phoneKey));

      if (isDupByEmail || isDupByPhone) {
        duplicatesRemoved++;
        continue;
      }

      if (emailKey) seenEmails.add(emailKey);
      if (phoneKey) seenPhones.add(phoneKey);
    }

    const rowIdx = cleanedRows.length;
    if (invalidEmailColumns.length > 0) {
      rowFlags[rowIdx] = { invalidEmailColumns };
      invalidEmailCount += invalidEmailColumns.length;
    }

    cleanedRows.push(cleanedRow);
    sourceRowsKept.push(row);
  }

  const finishedAt =
    typeof performance !== "undefined" ? performance.now() : Date.now();

  return {
    cleanedRows,
    sourceRowsKept,
    targetColumns,
    columnMapping: effectiveMapping,
    duplicatesRemoved,
    invalidEmailCount,
    rowFlags,
    durationMs: Math.max(1, Math.round(finishedAt - startedAt)),
  };
}
