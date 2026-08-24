import { parse } from "csv-parse/sync";
import { RawCsvRow } from "../types";

/**
 * Normalizes strings by:
 * - Trimming leading/trailing whitespace
 * - Removing non-breaking spaces (\u00A0), zero-width spaces (\u200B), and BOMs (\uFEFF)
 * - Collapsing multiple consecutive internal spaces into a single space
 */
export function cleanString(val: unknown): string {
  if (val == null) return "";
  const str = String(val)
    .replace(/[\uFEFF\u00A0\u200B\u200C\u200D]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  // Normalize common placeholder values to empty string
  const lower = str.toLowerCase();
  if (
    lower === "n/a" ||
    lower === "na" ||
    lower === "null" ||
    lower === "none" ||
    lower === "nil" ||
    lower === "-" ||
    lower === "--" ||
    lower === "undefined"
  ) {
    return "";
  }

  return str;
}

/**
 * Parses raw CSV text into an array of sanitized row objects.
 * - Strips all excess leading, trailing, and internal whitespace from headers and values.
 * - Filters out completely blank or whitespace-only rows.
 */
export function parseCsv(raw: string): RawCsvRow[] {
  const records: Record<string, string>[] = parse(raw, {
    columns: (header: string[]) =>
      header.map((h, i) => {
        const cleaned = cleanString(h);
        return cleaned.length > 0 ? cleaned : `Column_${i + 1}`;
      }),
    skip_empty_lines: true,
    trim: true,
    relax_column_count: true,
    skip_records_with_empty_values: false,
  });

  const cleanedRows: RawCsvRow[] = [];

  for (const row of records) {
    const cleanedRow: RawCsvRow = {};
    let hasValidContent = false;

    for (const [key, val] of Object.entries(row)) {
      const cleanedKey = cleanString(key);
      const cleanedVal = cleanString(val);
      if (cleanedKey) {
        cleanedRow[cleanedKey] = cleanedVal;
        if (cleanedVal.length > 0) {
          hasValidContent = true;
        }
      }
    }

    // Only keep rows that have at least one non-empty cell
    if (hasValidContent) {
      cleanedRows.push(cleanedRow);
    }
  }

  return cleanedRows;
}
