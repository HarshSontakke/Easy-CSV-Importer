import { parse } from "csv-parse/sync";
import * as XLSX from "xlsx";
import { RawCsvRow } from "../types";

/**
 * Normalizes strings by:
 * - Trimming all leading/trailing whitespace, newlines, and tabs
 * - Removing non-breaking spaces, zero-width spaces, BOMs, and unicode whitespace
 * - Collapsing multiple consecutive internal spaces into a single space
 * - Converting common empty placeholders (e.g., "N/A", "-", "null") to empty string
 */
export function cleanString(val: unknown): string {
  if (val == null) return "";
  const str = String(val)
    .replace(/[\uFEFF\u00A0\u200B\u200C\u200D\u2000-\u200A\u202F\u205F\u3000]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  // Normalize common placeholder values to empty string
  const lower = str.toLowerCase();
  if (
    lower === "" ||
    lower === "n/a" ||
    lower === "na" ||
    lower === "null" ||
    lower === "none" ||
    lower === "nil" ||
    lower === "-" ||
    lower === "--" ||
    lower === "---" ||
    lower === "undefined" ||
    lower === "empty" ||
    lower === "." ||
    lower === "/"
  ) {
    return "";
  }

  return str;
}

/**
 * Parses raw CSV text into an array of sanitized row objects:
 * - Strips all excess leading, trailing, and internal whitespace from headers and values.
 * - Strips out completely empty columns (e.g. trailing commas with no data).
 * - Filters out completely blank or whitespace-only rows.
 * - When strictCompleteOnly is true, only keeps rows where every column is populated.
 */
export function parseCsv(raw: string, strictCompleteOnly = false): RawCsvRow[] {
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

  // Step 1: Clean every cell and gather potential rows
  const rawCleaned: RawCsvRow[] = [];
  const columnDataCounts: Record<string, number> = {};

  for (const row of records) {
    const cleanedRow: RawCsvRow = {};
    let hasContent = false;

    for (const [key, val] of Object.entries(row)) {
      const cleanedKey = cleanString(key);
      const cleanedVal = cleanString(val);
      if (cleanedKey) {
        cleanedRow[cleanedKey] = cleanedVal;
        if (cleanedVal.length > 0) {
          hasContent = true;
          columnDataCounts[cleanedKey] = (columnDataCounts[cleanedKey] || 0) + 1;
        }
      }
    }

    if (hasContent) {
      rawCleaned.push(cleanedRow);
    }
  }

  // Step 2: Remove columns that are 100% empty across all rows
  const validColumns = Object.keys(columnDataCounts).filter(
    (col) => columnDataCounts[col] > 0
  );

  const prunedRows = rawCleaned.map((row) => {
    const prunedRow: RawCsvRow = {};
    for (const col of validColumns) {
      if (row[col] !== undefined) {
        prunedRow[col] = row[col];
      }
    }
    return prunedRow;
  });

  if (strictCompleteOnly) {
    return prunedRows.filter((row) =>
      validColumns.every((col) => row[col] && row[col].trim().length > 0)
    );
  }

  return prunedRows;
}

/**
 * Parses Excel (.xlsx / .xls) buffer into sanitized row objects.
 */
export function parseExcel(buffer: Buffer, strictCompleteOnly = false): RawCsvRow[] {
  const workbook = XLSX.read(buffer, { type: "buffer", cellDates: true });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) return [];
  const worksheet = workbook.Sheets[firstSheetName];
  const rawCsv = XLSX.utils.sheet_to_csv(worksheet);
  return parseCsv(rawCsv, strictCompleteOnly);
}

/**
 * Unified file parser for CSV, XLSX, and XLS files.
 */
export function parseSpreadsheet(
  buffer: Buffer,
  filename: string,
  strictCompleteOnly = false
): RawCsvRow[] {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".xlsx") || lower.endsWith(".xls")) {
    return parseExcel(buffer, strictCompleteOnly);
  }
  const raw = buffer.toString("utf-8");
  return parseCsv(raw, strictCompleteOnly);
}
