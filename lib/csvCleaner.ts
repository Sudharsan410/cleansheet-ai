import * as chrono from "chrono-node";
import {
  isSupportedCountry,
  parsePhoneNumberFromString,
  type CountryCode,
  type PhoneNumber,
} from "libphonenumber-js";
import type { CsvRow } from "@/lib/types";

export type DefaultPhoneCountry = CountryCode | "NONE";

export interface CleanCsvOptions {
  rows: CsvRow[];
  targetColumns: string[];
  columnMapping?: Record<string, string>;
  deduplicate?: boolean;
  defaultCountry?: DefaultPhoneCountry;
}

export type CellIssueReason = "invalid_email" | "invalid_phone" | "invalid_date";

export interface CellIssue {
  reason: CellIssueReason;
  rawValue: string;
}

export type RowValidationFlags = Record<string, CellIssue>;

export interface CleanCsvResult {
  cleanedRows: CsvRow[];
  sourceRowsKept: CsvRow[];
  targetColumns: string[];
  columnMapping: Record<string, string>;
  duplicatesRemoved: number;
  invalidEmailCount: number;
  invalidPhoneCount: number;
  invalidDateCount: number;
  rowFlags: Record<number, RowValidationFlags>;
  durationMs: number;
}

const PLACEHOLDER_VALUES = new Set([
  "-",
  "--",
  "---",
  "—",
  "n/a",
  "na",
  "n.a.",
  "none",
  "null",
  "nil",
  "tbd",
  "unknown",
]);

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

function isEmptyOrPlaceholder(value: string): boolean {
  const collapsed = collapseWhitespace(value).toLowerCase();
  return collapsed === "" || PLACEHOLDER_VALUES.has(collapsed);
}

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

  for (let i = 0; i < synonyms.length; i++) {
    const syn = normalizeHeaderKey(synonyms[i]);
    if (normSource === syn) {
      return 92 - i * 0.5;
    }
  }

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

  if (word.includes("-")) {
    return word
      .split("-")
      .map((part) => capitalizeWord(part, preserveAcronyms))
      .join("-");
  }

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
  if (lower === "inc." || lower === "inc")
    return word.endsWith(".") ? "Inc." : "Inc";
  if (lower === "ltd." || lower === "ltd")
    return word.endsWith(".") ? "Ltd." : "Ltd";
  if (lower === "co." || lower === "co")
    return word.endsWith(".") ? "Co." : "Co";

  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

export function toTitleCase(
  value: string,
  options: { preserveAcronyms?: boolean; replaceUnderscores?: boolean } = {}
): string {
  const { preserveAcronyms = true, replaceUnderscores = false } = options;
  if (isEmptyOrPlaceholder(value)) return "";
  let cleaned = collapseWhitespace(value);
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

function isStrictEmail(email: string): boolean {
  if (/\s/.test(email)) return false;
  const parts = email.split("@");
  if (parts.length !== 2) return false;

  const [local, domain] = parts;
  if (!local || !domain) return false;
  if (local.startsWith(".") || local.endsWith(".") || local.includes("..")) {
    return false;
  }
  if (!/^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+$/.test(local)) {
    return false;
  }

  if (domain.startsWith(".") || domain.endsWith(".") || domain.includes("..")) {
    return false;
  }
  const labels = domain.split(".");
  if (labels.length < 2) return false;
  const tld = labels[labels.length - 1];
  if (!/^[a-zA-Z]{2,}$/.test(tld)) return false;

  return labels.every((label) => /^[a-zA-Z0-9-]+$/.test(label) && !label.startsWith("-") && !label.endsWith("-"));
}

export function cleanEmail(value: string): {
  email: string;
  isValid: boolean;
} {
  if (isEmptyOrPlaceholder(value)) {
    return { email: "", isValid: true };
  }
  const normalized = collapseWhitespace(value).replace(/\s+/g, "").toLowerCase();
  if (!isStrictEmail(normalized)) {
    return { email: "", isValid: false };
  }
  return { email: normalized, isValid: true };
}

export function resolveCountryCode(value: string): CountryCode | undefined {
  if (isEmptyOrPlaceholder(value)) return undefined;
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

  for (const [key, iso] of Object.entries(COUNTRY_NAME_TO_ISO)) {
    if (key.length >= 4 && cleaned.includes(key)) {
      return iso;
    }
  }

  return undefined;
}

export function normalizePhoneE164(
  rawPhone: string,
  countryHint?: CountryCode,
  defaultCountry: DefaultPhoneCountry = "US"
): {
  phone: string;
  isValid: boolean;
  derivedCountry?: CountryCode;
} {
  if (isEmptyOrPlaceholder(rawPhone)) {
    return { phone: "", isValid: true };
  }

  let cleaned = collapseWhitespace(rawPhone);

  // Reject bare extension strings like "ext. 402" or strings without enough digits
  const digitsBeforeExt = cleaned
    .replace(/\b(?:ext|extension|x)\.?\s*\d+$/i, "")
    .replace(/\D/g, "");
  if (digitsBeforeExt.length < 7) {
    return { phone: "", isValid: false };
  }

  // Convert international 00 prefix (e.g. 0049 30 901820) to +
  if (cleaned.startsWith("00") && cleaned.length > 4) {
    cleaned = `+${cleaned.slice(2)}`;
  }

  const acceptParsed = (parsed: PhoneNumber | undefined) =>
    Boolean(parsed && (parsed.isValid() || parsed.isPossible()));

  // 1. Explicit international prefix ('+')
  if (cleaned.startsWith("+")) {
    const parsedIntl = parsePhoneNumberFromString(cleaned);
    if (acceptParsed(parsedIntl) && parsedIntl) {
      const derived =
        parsedIntl.country ??
        (parsedIntl.countryCallingCode === "1" &&
        (countryHint ||
          defaultCountry === "US" ||
          defaultCountry === "CA")
          ? (countryHint ?? (defaultCountry as CountryCode))
          : undefined);
      return {
        phone: parsedIntl.number,
        isValid: true,
        derivedCountry: derived,
      };
    }
    return { phone: "", isValid: false };
  }

  // 2. Unprefixed local number: use per-row countryHint or explicit defaultCountry
  const region =
    countryHint ?? (defaultCountry !== "NONE" ? defaultCountry : undefined);

  if (!region) {
    // No country hint and strict "NONE" mode: try raw international digits (>= 11) only
    const digitsOnly = digitsBeforeExt;
    if (digitsOnly.length >= 11 && digitsOnly.length <= 15) {
      const parsedPlus = parsePhoneNumberFromString(`+${digitsOnly}`);
      if (acceptParsed(parsedPlus) && parsedPlus) {
        return {
          phone: parsedPlus.number,
          isValid: true,
          derivedCountry: parsedPlus.country,
        };
      }
    }
    return { phone: "", isValid: false };
  }

  const parsedRegional = parsePhoneNumberFromString(cleaned, region);
  if (acceptParsed(parsedRegional) && parsedRegional) {
    return {
      phone: parsedRegional.number,
      isValid: true,
      derivedCountry: parsedRegional.country ?? region,
    };
  }

  // Fallback for numbers written with country code but missing leading '+' (e.g. "44 20 7946 0958")
  if (digitsBeforeExt.length >= 11 && digitsBeforeExt.length <= 15) {
    const parsedPlus = parsePhoneNumberFromString(`+${digitsBeforeExt}`);
    if (acceptParsed(parsedPlus) && parsedPlus) {
      return {
        phone: parsedPlus.number,
        isValid: true,
        derivedCountry: parsedPlus.country,
      };
    }
  }

  return { phone: "", isValid: false };
}

function pad2(num: number): string {
  return String(num).padStart(2, "0");
}

function isValidCalendarDate(
  year: number,
  month: number,
  day: number
): boolean {
  if (!Number.isInteger(year) || year < 1900 || year > 2100) return false;
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const d = new Date(Date.UTC(year, month - 1, day));
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day
  );
}

function expandTwoDigitYear(yearNum: number, rawYear: string): number {
  if (rawYear.length === 4) return yearNum;
  return yearNum < 70 ? 2000 + yearNum : 1900 + yearNum;
}

export function standardizeDateIso(rawDate: string): {
  date: string;
  isValid: boolean;
} {
  if (isEmptyOrPlaceholder(rawDate)) {
    return { date: "", isValid: true };
  }

  const cleaned = collapseWhitespace(rawDate);

  // 1. Strict YYYY-MM-DD / YYYY.MM.DD / YYYY/MM/DD / YYYY年MM月DD日
  const isoLike = cleaned.match(
    /^(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})日?$/
  );
  if (isoLike) {
    const year = Number(isoLike[1]);
    const month = Number(isoLike[2]);
    const day = Number(isoLike[3]);
    if (isValidCalendarDate(year, month, day)) {
      return {
        date: `${year}-${pad2(month)}-${pad2(day)}`,
        isValid: true,
      };
    }
    return { date: "", isValid: false };
  }

  // 2. Strict MM/DD/YYYY or DD/MM/YYYY (reject impossible dates like 02/30/2026)
  const slashOrDash = cleaned.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
  if (slashOrDash) {
    const first = Number(slashOrDash[1]);
    const second = Number(slashOrDash[2]);
    const year = expandTwoDigitYear(Number(slashOrDash[3]), slashOrDash[3]);

    // Prefer MM/DD/YYYY if valid, else DD/MM/YYYY (e.g. 19/07/2026)
    if (isValidCalendarDate(year, first, second)) {
      return {
        date: `${year}-${pad2(first)}-${pad2(second)}`,
        isValid: true,
      };
    }
    if (isValidCalendarDate(year, second, first)) {
      return {
        date: `${year}-${pad2(second)}-${pad2(first)}`,
        isValid: true,
      };
    }
    return { date: "", isValid: false };
  }

  // 3. Natural language dates via chrono-node (e.g. "May 14 2026", "July 19th 2026")
  const usResults = chrono.parse(cleaned);
  const gbResults = usResults.length === 0 ? chrono.en.GB.parse(cleaned) : [];
  const match = usResults[0] ?? gbResults[0];

  if (match) {
    const year = match.start.get("year");
    const month = match.start.get("month");
    const day = match.start.get("day");
    if (year != null && month != null && day != null) {
      if (isValidCalendarDate(year, month, day)) {
        return {
          date: `${year}-${pad2(month)}-${pad2(day)}`,
          isValid: true,
        };
      }
    }
  }

  return { date: "", isValid: false };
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
 * strict email/date/phone validation, E.164 phone normalization, and deduplication.
 */
export function cleanCsvData({
  rows,
  targetColumns,
  columnMapping,
  deduplicate = false,
  defaultCountry = "US",
}: CleanCsvOptions): CleanCsvResult {
  const startedAt =
    typeof performance !== "undefined" ? performance.now() : Date.now();

  const sourceColumns = rows.length > 0 ? Object.keys(rows[0]) : [];
  const effectiveMapping =
    columnMapping ?? autoMapHeaders(sourceColumns, targetColumns);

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
  let invalidPhoneCount = 0;
  let invalidDateCount = 0;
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
    const cellIssues: RowValidationFlags = {};
    let derivedPhoneCountry: CountryCode | undefined;

    for (const targetCol of targetColumns) {
      const sourceCol = effectiveMapping[targetCol];
      const rawValue = sourceCol ? (row[sourceCol] ?? "") : "";
      const role = inferColumnRole(targetCol);

      let nextValue = isEmptyOrPlaceholder(rawValue)
        ? ""
        : collapseWhitespace(rawValue);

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
            cellIssues[targetCol] = {
              reason: "invalid_email",
              rawValue: collapseWhitespace(rawValue),
            };
          }
          break;
        }
        case "phone": {
          const phoneRes = normalizePhoneE164(
            rawValue,
            countryHint,
            defaultCountry
          );
          nextValue = phoneRes.phone;
          if (phoneRes.derivedCountry) {
            derivedPhoneCountry = phoneRes.derivedCountry;
          }
          if (!phoneRes.isValid) {
            cellIssues[targetCol] = {
              reason: "invalid_phone",
              rawValue: collapseWhitespace(rawValue),
            };
          }
          break;
        }
        case "date": {
          const dateRes = standardizeDateIso(rawValue);
          nextValue = dateRes.date;
          if (!dateRes.isValid) {
            cellIssues[targetCol] = {
              reason: "invalid_date",
              rawValue: collapseWhitespace(rawValue),
            };
          }
          break;
        }
        case "country_code": {
          if (isEmptyOrPlaceholder(rawValue)) {
            nextValue = "";
          } else {
            const resolved = resolveCountryCode(rawValue);
            nextValue = resolved ?? nextValue.toUpperCase();
          }
          break;
        }
        case "company":
        case "title":
        case "category": {
          nextValue = toTitleCase(rawValue, { preserveAcronyms: true });
          break;
        }
        case "sku": {
          nextValue = isEmptyOrPlaceholder(rawValue)
            ? ""
            : collapseWhitespace(rawValue).replace(/\s+/g, "-").toUpperCase();
          break;
        }
        case "price": {
          if (isEmptyOrPlaceholder(rawValue)) {
            nextValue = "";
          } else {
            const numeric = rawValue.replace(/[^0-9.-]/g, "");
            const parsed = Number(numeric);
            nextValue =
              numeric !== "" && Number.isFinite(parsed)
                ? parsed.toFixed(2)
                : collapseWhitespace(rawValue);
          }
          break;
        }
        case "tags": {
          nextValue = isEmptyOrPlaceholder(rawValue)
            ? ""
            : rawValue
                .split(",")
                .map((t) => collapseWhitespace(t).toLowerCase())
                .filter(Boolean)
                .join(", ");
          break;
        }
        case "text":
        default: {
          nextValue = isEmptyOrPlaceholder(rawValue)
            ? ""
            : collapseWhitespace(rawValue);
          break;
        }
      }

      cleanedRow[targetCol] = nextValue;
    }

    // Derive empty country_code from parsed phone country when available
    for (const targetCol of targetColumns) {
      if (
        inferColumnRole(targetCol) === "country_code" &&
        !cleanedRow[targetCol] &&
        derivedPhoneCountry
      ) {
        cleanedRow[targetCol] = derivedPhoneCountry;
      }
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
    const issueEntries = Object.values(cellIssues);
    if (issueEntries.length > 0) {
      rowFlags[rowIdx] = cellIssues;
      for (const issue of issueEntries) {
        if (issue.reason === "invalid_email") invalidEmailCount++;
        if (issue.reason === "invalid_phone") invalidPhoneCount++;
        if (issue.reason === "invalid_date") invalidDateCount++;
      }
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
    invalidPhoneCount,
    invalidDateCount,
    rowFlags,
    durationMs: Math.max(1, Math.round(finishedAt - startedAt)),
  };
}
