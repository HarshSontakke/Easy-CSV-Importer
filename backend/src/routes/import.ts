import { Router, Request, Response } from "express";
import multer from "multer";
import { parseCsv } from "../services/csvParser";
import { extractCrmRecords } from "../services/aiExtractor";
import { ImportResponse, RawCsvRow } from "../types";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 }, // 15MB
  fileFilter: (_req, file, cb) => {
    const isCsv =
      file.mimetype === "text/csv" ||
      file.mimetype === "application/vnd.ms-excel" ||
      file.originalname.toLowerCase().endsWith(".csv");
    if (isCsv) {
      cb(null, true);
    } else {
      cb(new Error("Only .csv files are accepted"));
    }
  },
});

const router = Router();

// POST /api/import - accepts a CSV file, runs AI extraction, returns
// structured CRM records. This is the single endpoint the frontend calls
// after the user clicks "Confirm" (no AI work happens before that).
router.post("/import", upload.single("file"), async (req: Request, res: Response) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No file uploaded. Field name must be 'file'." });
    }

    const raw = req.file.buffer.toString("utf-8");
    let rows: RawCsvRow[];
    try {
      rows = parseCsv(raw);
    } catch (err: any) {
      return res.status(400).json({ error: `Could not parse CSV: ${err.message}` });
    }

    if (rows.length === 0) {
      return res.status(400).json({ error: "CSV has no data rows." });
    }

    const extracted = await extractCrmRecords(rows);

    const imported: ImportResponse["imported"] = [];
    const skipped: ImportResponse["skipped"] = [];

    // Detect if this CSV has contact/lead fields or is a general dataset
    const sampleHeaders = rows.length > 0 ? Object.keys(rows[0]).map((h) => h.toLowerCase()) : [];
    const isContactDataset = sampleHeaders.some((h) =>
      h.includes("email") ||
      h.includes("mail") ||
      h.includes("phone") ||
      h.includes("mobile") ||
      h.includes("contact") ||
      h.includes("lead")
    );

    for (const { record, sourceRow } of extracted) {
      const hasRecordData = Object.values(record).some(
        (v) => v !== null && v !== undefined && String(v).trim().length > 0
      );
      const hasSourceData = Object.values(sourceRow).some(
        (v) => v !== null && v !== undefined && String(v).trim().length > 0
      );

      // Discard 100% blank rows
      if (!hasSourceData && !hasRecordData) {
        continue;
      }

      if (isContactDataset) {
        // For Contact/Lead datasets:
        if (!record.email && !record.mobile_without_country_code) {
          skipped.push({ row: sourceRow, reason: "Missing contact info (no email or mobile number)" });
          continue;
        }
        if (!record.name && !record.company && !record.email && !record.mobile_without_country_code) {
          skipped.push({ row: sourceRow, reason: "Missing primary lead identifiers" });
          continue;
        }
        imported.push(record);
      } else {
        // For General CSV datasets (e.g. Movies, Products, Catalog, Inventory, etc.):
        const isComplete = Object.values(sourceRow).every(
          (v) => v !== null && v !== undefined && String(v).trim().length > 0
        );

        if (!isComplete) {
          const emptyFields = Object.entries(sourceRow)
            .filter(([_, v]) => !v || String(v).trim().length === 0)
            .map(([k]) => k);
          skipped.push({
            row: sourceRow,
            reason: `Contains empty spaces in: ${emptyFields.join(", ")}`,
          });
          continue;
        }

        imported.push((hasRecordData ? record : sourceRow) as any);
      }
    }

    const response: ImportResponse = {
      imported,
      skipped,
      totalImported: imported.length,
      totalSkipped: skipped.length,
    };

    res.json(response);
  } catch (err: any) {
    console.error("Import failed:", err);
    res.status(500).json({ error: err.message || "Import failed" });
  }
});

export default router;
