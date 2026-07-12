import { parse } from "csv-parse/sync";
import { RawCsvRow } from "../types";

/**
 * Parses raw CSV text into an array of row objects keyed by header name.
 * Uses csv-parse (not a naive split(",")) so quoted fields containing
 * commas, newlines, or extra delimiters are handled correctly - this
 * matters for real-world exports (Facebook, Google Ads, agency sheets)
 * where notes/addresses commonly contain commas.
 */
export function parseCsv(raw: string): RawCsvRow[] {
  const records: RawCsvRow[] = parse(raw, {
    columns: (header: string[]) =>
      header.map((h) => h.trim().replace(/^\uFEFF/, "")), // strip BOM + trim
    skip_empty_lines: true,
    trim: true,
    relax_column_count: true, // tolerate ragged rows instead of throwing
  });

  // Drop rows that are entirely empty (all values blank)
  return records.filter((row) =>
    Object.values(row).some((v) => v && v.trim().length > 0)
  );
}
