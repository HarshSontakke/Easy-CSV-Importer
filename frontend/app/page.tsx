"use client";

import { useState, useEffect, useMemo } from "react";
import Papa from "papaparse";
import * as XLSX from "xlsx";
import UploadZone from "@/components/UploadZone";
import DataTable from "@/components/DataTable";
import StepRail from "@/components/StepRail";
import StatCard from "@/components/StatCard";
import { importCsv } from "@/lib/api";
import { CRM_FIELD_ORDER, ImportResponse } from "@/lib/types";

type RawRow = Record<string, string>;

const AI_PHASES = [
  "Inspecting raw column headers and layout...",
  "Analyzing semantic properties using AI...",
  "Standardizing fields to Easy-Csv CRM schema...",
  "Validating email and phone contact rules...",
  "Finalizing structured lead batch...",
];

export default function Home() {
  const [step, setStep] = useState(1);
  const [file, setFile] = useState<File | null>(null);
  const [rawRows, setRawRows] = useState<RawRow[]>([]);
  const [rawColumns, setRawColumns] = useState<string[]>([]);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [result, setResult] = useState<ImportResponse | null>(null);
  const [aiPhaseIndex, setAiPhaseIndex] = useState(0);
  const [activeTab, setActiveTab] = useState<"imported" | "skipped">("imported");
  const [filterIncomplete, setFilterIncomplete] = useState<boolean>(true);

  // Animate AI processing phases when on Step 3
  useEffect(() => {
    if (step !== 3) return;
    setAiPhaseIndex(0);
    const interval = setInterval(() => {
      setAiPhaseIndex((prev) => (prev < AI_PHASES.length - 1 ? prev + 1 : prev));
    }, 1200);
    return () => clearInterval(interval);
  }, [step]);

  function processParsedData(data: RawRow[], fields?: string[]) {
    if (!fields || fields.length === 0) {
      setUploadError("Couldn't find a header row in this spreadsheet.");
      return;
    }

    // Filter rows that have at least one non-empty value
    const rawCleaned = (data || []).filter((row) =>
      Object.values(row).some((v) => typeof v === "string" && v.trim().length > 0)
    );

    if (rawCleaned.length === 0) {
      setUploadError("The uploaded file has no non-empty data rows.");
      return;
    }

    // Filter out columns that are completely empty across all rows
    const columnCounts: Record<string, number> = {};
    for (const row of rawCleaned) {
      for (const [key, val] of Object.entries(row)) {
        if (val && val.trim().length > 0) {
          columnCounts[key] = (columnCounts[key] || 0) + 1;
        }
      }
    }

    const validColumns = (fields || []).filter(
      (f) => f && f.trim().length > 0 && (columnCounts[f] || 0) > 0
    );

    const prunedRows = rawCleaned.map((row) => {
      const r: RawRow = {};
      for (const col of validColumns) {
        r[col] = row[col] || "";
      }
      return r;
    });

    setRawColumns(validColumns);
    setRawRows(prunedRows);
    setStep(2);
  }

  function handleFileSelected(selected: File) {
    setUploadError(null);
    setFile(selected);

    const cleanStr = (val: unknown) => {
      if (val == null) return "";
      const str = String(val)
        .replace(/[\uFEFF\u00A0\u200B\u200C\u200D\u2000-\u200A\u202F\u205F\u3000]/g, " ")
        .replace(/\s+/g, " ")
        .trim();

      const lower = str.toLowerCase();
      if (
        lower === "n/a" ||
        lower === "na" ||
        lower === "null" ||
        lower === "none" ||
        lower === "nil" ||
        lower === "-" ||
        lower === "--" ||
        lower === "---" ||
        lower === "undefined"
      ) {
        return "";
      }
      return str;
    };

    const isExcel =
      selected.name.toLowerCase().endsWith(".xlsx") ||
      selected.name.toLowerCase().endsWith(".xls");

    if (isExcel) {
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const buffer = e.target?.result as ArrayBuffer;
          const workbook = XLSX.read(new Uint8Array(buffer), { type: "array", cellDates: true });
          const firstSheetName = workbook.SheetNames[0];
          if (!firstSheetName) {
            setUploadError("The uploaded Excel workbook contains no sheets.");
            return;
          }
          const worksheet = workbook.Sheets[firstSheetName];
          const csvText = XLSX.utils.sheet_to_csv(worksheet);

          Papa.parse<RawRow>(csvText, {
            header: true,
            skipEmptyLines: "greedy",
            transformHeader: (header, index) => {
              const cleaned = cleanStr(header);
              return cleaned.length > 0 ? cleaned : `Column_${index + 1}`;
            },
            transform: (value) => cleanStr(value),
            complete: (results) => {
              processParsedData(results.data, results.meta.fields);
            },
            error: (err: any) => setUploadError(`Couldn't parse Excel data: ${err.message}`),
          });
        } catch (err: any) {
          setUploadError(`Couldn't read Excel file: ${err.message}`);
        }
      };
      reader.onerror = () => setUploadError("Failed to read the Excel file.");
      reader.readAsArrayBuffer(selected);
      return;
    }

    // Client-side parse for preview only - no AI call happens here.
    Papa.parse<RawRow>(selected, {
      header: true,
      skipEmptyLines: "greedy",
      transformHeader: (header, index) => {
        const cleaned = cleanStr(header);
        return cleaned.length > 0 ? cleaned : `Column_${index + 1}`;
      },
      transform: (value) => cleanStr(value),
      complete: (results) => {
        processParsedData(results.data, results.meta.fields);
      },
      error: (err: any) => setUploadError(`Couldn't parse this file: ${err.message}`),
    });
  }

  // Diagnostics for Step 2 preview: analyzes data quality and missing fields
  const previewDiagnostics = useMemo(() => {
    if (rawRows.length === 0 || rawColumns.length === 0) {
      return { completeRowsCount: 0, incompleteRowsCount: 0, missingByColumn: {} as Record<string, number> };
    }

    let completeCount = 0;
    let incompleteCount = 0;
    const missingByColumn: Record<string, number> = {};

    for (const row of rawRows) {
      let isRowComplete = true;
      for (const col of rawColumns) {
        const val = row[col];
        if (val == null || String(val).trim().length === 0) {
          isRowComplete = false;
          missingByColumn[col] = (missingByColumn[col] || 0) + 1;
        }
      }
      if (isRowComplete) {
        completeCount++;
      } else {
        incompleteCount++;
      }
    }

    return {
      completeRowsCount: completeCount,
      incompleteRowsCount: incompleteCount,
      missingByColumn,
    };
  }, [rawRows, rawColumns]);

  async function handleConfirm() {
    if (!file) return;
    setIsImporting(true);
    setImportError(null);
    setStep(3);
    try {
      const res = await importCsv(file);
      setResult(res);
      setActiveTab(res.imported.length > 0 ? "imported" : "skipped");
      setStep(4);
    } catch (err: any) {
      setImportError(err.message || "Import failed. Please make sure the backend server is running.");
    } finally {
      setIsImporting(false);
    }
  }

  function reset() {
    setStep(1);
    setFile(null);
    setRawRows([]);
    setRawColumns([]);
    setResult(null);
    setImportError(null);
    setUploadError(null);
  }

  function downloadCleanedCsv() {
    if (!result) return;

    // Use active tab's data or imported records as primary
    const isSkippedTab = activeTab === "skipped";
    const sourceData: Record<string, any>[] = isSkippedTab
      ? result.skipped.map((s) => ({ ...s.row, skip_reason: s.reason }))
      : result.imported.length > 0
      ? (result.imported as any[])
      : result.skipped.map((s) => ({ ...s.row, skip_reason: s.reason }));

    if (sourceData.length === 0) return;

    // 1. Determine columns: Use populatedImportedColumns if available, or find all unique keys
    let candidateColumns: string[] = [];
    if (!isSkippedTab && populatedImportedColumns && populatedImportedColumns.length > 0) {
      candidateColumns = populatedImportedColumns;
    } else {
      candidateColumns = Array.from(
        new Set(sourceData.flatMap((r) => Object.keys(r || {})))
      );
    }

    // Filter down to only columns that have at least one non-empty value in sourceData
    const populatedColumns = candidateColumns.filter((col) =>
      sourceData.some((row) => {
        const v = row[col];
        return v !== null && v !== undefined && String(v).trim().length > 0;
      })
    );

    const exportColumns = populatedColumns.length > 0 ? populatedColumns : candidateColumns;

    // 2. Clean every row, sanitize whitespace, remove rows that are 100% empty
    const cleanedRecords = sourceData
      .map((row) => {
        const cleanObj: Record<string, string> = {};
        for (const col of exportColumns) {
          const val = row[col];
          if (val !== null && val !== undefined) {
            cleanObj[col] = String(val)
              .replace(/[\uFEFF\u00A0\u200B\u200C\u200D]/g, " ")
              .replace(/\s+/g, " ")
              .trim();
          } else {
            cleanObj[col] = "";
          }
        }
        return cleanObj;
      })
      .filter((row) => Object.values(row).some((v) => v.length > 0));

    const recordsToExport = cleanedRecords.length > 0 ? cleanedRecords : sourceData;

    try {
      const csv = Papa.unparse(recordsToExport, {
        columns: exportColumns,
        quotes: true,
        newline: "\r\n",
      });

      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      const baseName = file?.name ? file.name.replace(/\.[^/.]+$/, "") : "leads";
      const prefix = isSkippedTab ? "skipped" : "cleaned";
      link.setAttribute("download", `${prefix}_${baseName}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      console.error("Download CSV failed:", err);
    }
  }

  function downloadCleanedRawCsv() {
    if (rawRows.length === 0) return;
    const cols = rawColumns.length > 0 ? rawColumns : Object.keys(rawRows[0] || {});
    const cleanedRows = rawRows.map((row) => {
      const cleanObj: Record<string, string> = {};
      for (const col of cols) {
        const v = row[col];
        cleanObj[col] = v != null ? String(v).trim() : "";
      }
      return cleanObj;
    });

    try {
      const csv = Papa.unparse(cleanedRows, { columns: cols, quotes: true, newline: "\r\n" });
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      const baseName = file?.name ? file.name.replace(/\.[^/.]+$/, "") : "data";
      link.setAttribute("download", `cleaned_${baseName}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      console.error("Download raw CSV failed:", err);
    }
  }

  function downloadJson() {
    if (!result) return;
    const cleanedJsonRecords = result.imported
      .map((rec) => {
        const cleanObj: Record<string, any> = {};
        for (const [k, v] of Object.entries(rec)) {
          if (v !== null && v !== undefined && String(v).trim().length > 0) {
            cleanObj[k] = v;
          }
        }
        return cleanObj;
      })
      .filter((rec) => Object.keys(rec).length > 0);

    const jsonStr = JSON.stringify(cleanedJsonRecords, null, 2);
    const blob = new Blob([jsonStr], { type: "application/json;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `easy_csv_cleaned_leads_${Date.now()}.json`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  const populatedImportedColumns: string[] = useMemo(() => {
    if (!result?.imported || result.imported.length === 0) {
      return rawColumns.length > 0 ? rawColumns : [...CRM_FIELD_ORDER];
    }
    const allKeys = Array.from(new Set(result.imported.flatMap((row) => Object.keys(row))));
    const hasCrmKeys = allKeys.some((k) => (CRM_FIELD_ORDER as readonly string[]).includes(k));
    if (hasCrmKeys) {
      const cols = (CRM_FIELD_ORDER as readonly string[]).filter((col) =>
        result.imported.some((row) => {
          const v = (row as any)[col];
          return v != null && String(v).trim().length > 0;
        })
      );
      return cols.length > 0 ? cols : [...CRM_FIELD_ORDER];
    }
    const cols = allKeys.filter((col) =>
      result.imported.some((row) => {
        const v = (row as any)[col];
        return v != null && String(v).trim().length > 0;
      })
    );
    return cols.length > 0 ? cols : (rawColumns.length > 0 ? rawColumns : allKeys);
  }, [result?.imported, rawColumns]);

  const totalProcessed = result ? result.totalImported + result.totalSkipped : 0;
  const successRate = totalProcessed > 0 && result
    ? Math.round((result.totalImported / totalProcessed) * 100)
    : 0;

  return (
    <main className="main-container">
      {/* Header Bar */}
      <header className="app-header">
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8, flexWrap: "wrap" }}>
            <span
              style={{
                fontFamily: "var(--mono)",
                fontSize: 11,
                fontWeight: 700,
                color: "var(--accent)",
                background: "var(--accent-soft)",
                border: "1px solid var(--accent-border)",
                padding: "2px 8px",
                borderRadius: "var(--radius-sm)",
                letterSpacing: 0.5,
              }}
            >
              EASY-CSV CRM
            </span>
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 5,
                fontSize: 11,
                color: "var(--good)",
                fontWeight: 600,
              }}
            >
              <span
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: "50%",
                  background: "var(--good)",
                  display: "inline-block",
                }}
              />
              AI Extraction Engine Ready
            </span>
          </div>

          <h1 className="app-title">Easy-Csv Importer</h1>
          <p className="app-subtitle">
            Instantly map and normalize leads from any layout into the fixed Easy-Csv CRM
            schema using intelligent AI field extraction.
          </p>
        </div>

        {file && step > 1 && (
          <div className="header-file-badge">
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ fontSize: 16 }}>📄</span>
              <div style={{ display: "flex", flexDirection: "column" }}>
                <span style={{ fontSize: 12, fontWeight: 600, color: "var(--ink)" }}>
                  {file.name}
                </span>
                <span style={{ fontSize: 11, color: "var(--ink-soft)", fontFamily: "var(--mono)" }}>
                  {(file.size / 1024).toFixed(1)} KB
                </span>
              </div>
            </div>
            {step === 2 && (
              <button
                onClick={reset}
                style={{
                  background: "transparent",
                  border: "none",
                  color: "var(--ink-soft)",
                  fontSize: 14,
                  cursor: "pointer",
                  marginLeft: 6,
                  padding: "4px 8px",
                }}
                title="Change File"
              >
                ✕
              </button>
            )}
          </div>
        )}
      </header>

      {/* Progress Stepper */}
      <StepRail current={step} />

      {/* STEP 1: Upload */}
      {step === 1 && <UploadZone onFileSelected={handleFileSelected} error={uploadError} />}

      {/* STEP 2: Preview */}
      {step === 2 && (
        <section style={{ animation: "fadeIn 0.2s ease" }}>
          <div className="preview-header-row">
            <div>
              <h2 style={{ fontSize: 17, fontWeight: 700, margin: "0 0 4px", color: "var(--ink)" }}>
                Verify Raw CSV Data &amp; Quality Check
              </h2>
              <p style={{ fontSize: 13, color: "var(--ink-soft)", margin: 0 }}>
                Reviewing {rawRows.length} source rows and {rawColumns.length} columns. Cells with missing data are highlighted below.
              </p>
            </div>

            <div className="preview-btn-group">
              <button onClick={reset} style={ghostButtonStyle}>
                Choose Different File
              </button>
              <button onClick={handleConfirm} style={primaryButtonStyle}>
                <span>Confirm &amp; Map with AI</span>
                <span>&rarr;</span>
              </button>
            </div>
          </div>

          {/* Data Quality & Empty Spaces Diagnostic Box */}
          <div
            style={{
              background: "var(--surface)",
              border: "1px solid var(--line)",
              borderRadius: "var(--radius)",
              padding: "16px 18px",
              marginBottom: 16,
              boxShadow: "var(--shadow-sm)",
            }}
          >
            <div className="diagnostic-grid">
              {/* Total Rows Card */}
              <div
                style={{
                  background: "var(--surface-secondary)",
                  padding: "10px 14px",
                  borderRadius: "var(--radius-sm)",
                  border: "1px solid var(--line)",
                }}
              >
                <div style={{ fontSize: 11, color: "var(--ink-soft)", fontWeight: 600, textTransform: "uppercase" }}>
                  Total Source Rows
                </div>
                <div style={{ fontSize: 20, fontWeight: 800, color: "var(--ink)", marginTop: 2 }}>
                  {rawRows.length}
                </div>
              </div>

              {/* Complete Rows Card */}
              <div
                style={{
                  background: "var(--good-bg)",
                  padding: "10px 14px",
                  borderRadius: "var(--radius-sm)",
                  border: "1px solid var(--good-border)",
                }}
              >
                <div style={{ fontSize: 11, color: "var(--good)", fontWeight: 600, textTransform: "uppercase" }}>
                  ✓ Complete Rows (Ready)
                </div>
                <div style={{ fontSize: 20, fontWeight: 800, color: "var(--good)", marginTop: 2 }}>
                  {previewDiagnostics.completeRowsCount}
                </div>
              </div>

              {/* Incomplete Rows Card */}
              <div
                style={{
                  background: previewDiagnostics.incompleteRowsCount > 0 ? "var(--bad-bg)" : "var(--surface-secondary)",
                  padding: "10px 14px",
                  borderRadius: "var(--radius-sm)",
                  border: `1px solid ${previewDiagnostics.incompleteRowsCount > 0 ? "var(--bad-border)" : "var(--line)"}`,
                }}
              >
                <div style={{ fontSize: 11, color: previewDiagnostics.incompleteRowsCount > 0 ? "var(--bad)" : "var(--ink-soft)", fontWeight: 600, textTransform: "uppercase" }}>
                  ✕ Rows With Empty Spaces
                </div>
                <div style={{ fontSize: 20, fontWeight: 800, color: previewDiagnostics.incompleteRowsCount > 0 ? "var(--bad)" : "var(--ink)", marginTop: 2 }}>
                  {previewDiagnostics.incompleteRowsCount}
                </div>
              </div>
            </div>

            {/* Column Missing Breakdown */}
            {Object.keys(previewDiagnostics.missingByColumn).length > 0 && (
              <div style={{ marginBottom: 12 }}>
                <span style={{ fontSize: 12, fontWeight: 600, color: "var(--ink-secondary)", display: "block", marginBottom: 6 }}>
                  Missing Values Breakdown by Column:
                </span>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {Object.entries(previewDiagnostics.missingByColumn).map(([col, count]) => (
                    <span
                      key={col}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 5,
                        fontSize: 11.5,
                        fontFamily: "var(--mono)",
                        fontWeight: 600,
                        padding: "3px 8px",
                        borderRadius: "var(--radius-sm)",
                        background: "rgba(239, 68, 68, 0.08)",
                        color: "var(--bad)",
                        border: "1px solid var(--bad-border)",
                      }}
                    >
                      <span>{col}:</span>
                      <strong style={{ color: "var(--bad)" }}>{count} empty</strong>
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* What happens on confirm notice */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                fontSize: 12.5,
                color: "var(--ink-secondary)",
                padding: "8px 12px",
                borderRadius: "var(--radius-sm)",
                background: "var(--surface-secondary)",
                border: "1px solid var(--line)",
              }}
            >
              <span style={{ fontSize: 14 }}>⚡</span>
              <span>
                <strong>Next Step:</strong> When you click <strong>&quot;Confirm &amp; Map with AI&quot;</strong>, all{" "}
                <strong>{previewDiagnostics.incompleteRowsCount} incomplete rows</strong> will be automatically pruned. The resulting CSV will contain{" "}
                <strong>only the {previewDiagnostics.completeRowsCount} complete records</strong> with ZERO empty spaces.
              </span>
            </div>
          </div>

          <DataTable columns={rawColumns} rows={rawRows} />

          {/* Step 2 Direct Cleaned Download Bar */}
          <div className="preview-download-bar">
            <span style={{ fontSize: 13, color: "var(--ink-soft)" }}>
              Download cleaned CSV ({previewDiagnostics.completeRowsCount} complete records without empty spaces):
            </span>
            <button
              onClick={downloadCleanedRawCsv}
              style={{
                ...primaryButtonStyle,
                background: "linear-gradient(135deg, #059669 0%, #047857 100%)",
                padding: "8px 18px",
                fontSize: 13,
              }}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
              <span>Download Cleaned CSV ({previewDiagnostics.completeRowsCount} rows)</span>
            </button>
          </div>

          <div className="preview-bottom-bar">
            <span style={{ fontSize: 12, color: "var(--ink-soft)" }}>
              Tip: Click &quot;Confirm &amp; Map with AI&quot; to finalize mapping and remove all empty-space rows.
            </span>
            <button onClick={handleConfirm} style={primaryButtonStyle}>
              <span>Confirm &amp; Map with AI</span>
              <span>&rarr;</span>
            </button>
          </div>
        </section>
      )}

      {/* STEP 3: AI Processing */}
      {step === 3 && (
        <section className="processing-card">
          {/* Pulsing AI Indicator */}
          <div
            style={{
              width: 64,
              height: 64,
              margin: "0 auto 1.5rem",
              borderRadius: "50%",
              background: "linear-gradient(135deg, var(--accent) 0%, var(--accent-light) 100%)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#ffffff",
              fontSize: 26,
              boxShadow: "var(--shadow-glow)",
              animation: "pulseGlow 2s infinite",
            }}
          >
            ✦
          </div>

          <h2 style={{ fontSize: 20, fontWeight: 700, color: "var(--ink)", marginBottom: 8 }}>
            AI Schema Mapping in Progress
          </h2>
          <p
            style={{
              fontFamily: "var(--mono)",
              fontSize: 13,
              color: "var(--accent)",
              fontWeight: 600,
              minHeight: 20,
              marginBottom: "2rem",
            }}
          >
            {AI_PHASES[aiPhaseIndex]}
          </p>

          {/* Progress Step Pills */}
          <div
            style={{
              display: "flex",
              justifyContent: "center",
              gap: 8,
              maxWidth: 450,
              margin: "0 auto",
            }}
          >
            {AI_PHASES.map((_, i) => (
              <div
                key={i}
                style={{
                  flex: 1,
                  height: 4,
                  borderRadius: 9999,
                  background:
                    i <= aiPhaseIndex ? "var(--accent)" : "var(--line)",
                  transition: "background 0.3s ease",
                }}
              />
            ))}
          </div>

          {importError && (
            <div
              style={{
                marginTop: "2.5rem",
                padding: "16px 20px",
                background: "var(--bad-bg)",
                border: "1px solid var(--bad-border)",
                borderRadius: "var(--radius)",
                maxWidth: 500,
                margin: "2rem auto 0",
              }}
            >
              <p style={{ color: "var(--bad)", fontSize: 13.5, fontWeight: 600, margin: "0 0 12px" }}>
                {importError}
              </p>
              <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
                <button onClick={handleConfirm} style={primaryButtonStyle}>
                  Retry Import
                </button>
                <button onClick={reset} style={ghostButtonStyle}>
                  Cancel
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* STEP 4: Results Dashboard */}
      {step === 4 && result && (
        <section style={{ animation: "fadeIn 0.2s ease" }}>
          {/* Top Processing Complete Download Banner */}
          <div className="results-banner">
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                <span style={{ fontSize: 18 }}>🎉</span>
                <h2 style={{ fontSize: 18, fontWeight: 700, margin: 0, color: "#ffffff" }}>
                  Processing &amp; AI Mapping Complete!
                </h2>
              </div>
              <p style={{ fontSize: 13.5, margin: 0, color: "rgba(255, 255, 255, 0.85)" }}>
                Your CSV has been cleaned, standardized to the Easy-Csv CRM schema, and stripped of all empty rows and columns.
              </p>
            </div>

            <button
              onClick={downloadCleanedCsv}
              style={{
                background: "#ffffff",
                color: "#0f766e",
                border: "none",
                borderRadius: "var(--radius)",
                padding: "12px 22px",
                fontSize: 14,
                fontWeight: 700,
                cursor: "pointer",
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
                boxShadow: "0 4px 12px rgba(0, 0, 0, 0.15)",
                transition: "transform 0.15s ease",
              }}
              onMouseOver={(e) => (e.currentTarget.style.transform = "scale(1.02)")}
              onMouseOut={(e) => (e.currentTarget.style.transform = "scale(1)")}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
              <span>Download Cleaned CSV (.csv)</span>
            </button>
          </div>

          {/* Stat Cards Row */}
          <div className="stats-grid">
            <StatCard
              label="Imported Leads"
              value={result.totalImported}
              subValue={`${successRate}% success rate`}
              tone="good"
              icon="✓"
            />
            <StatCard
              label="Skipped Records"
              value={result.totalSkipped}
              subValue={result.totalSkipped > 0 ? "Missing contact info" : "0 skipped"}
              tone={result.totalSkipped > 0 ? "bad" : "neutral"}
              icon="✕"
            />
            <StatCard
              label="Total Rows"
              value={totalProcessed}
              subValue="Source CSV records"
              tone="primary"
              icon="📊"
            />
          </div>

          {/* Results Action & Tab Bar */}
          <div className="results-tab-bar">
            <div className="tab-group">
              <button
                onClick={() => setActiveTab("imported")}
                style={{
                  ...tabButtonStyle,
                  background:
                    activeTab === "imported" ? "var(--accent)" : "var(--surface)",
                  color: activeTab === "imported" ? "#ffffff" : "var(--ink)",
                  border:
                    activeTab === "imported"
                      ? "1px solid var(--accent)"
                      : "1px solid var(--line)",
                }}
              >
                Imported CRM Records ({result.imported.length})
              </button>
              <button
                onClick={() => setActiveTab("skipped")}
                style={{
                  ...tabButtonStyle,
                  background:
                    activeTab === "skipped" ? "var(--bad)" : "var(--surface)",
                  color: activeTab === "skipped" ? "#ffffff" : "var(--ink)",
                  border:
                    activeTab === "skipped"
                      ? "1px solid var(--bad)"
                      : "1px solid var(--line)",
                }}
              >
                Skipped Records ({result.skipped.length})
              </button>
            </div>

            <div className="results-action-group">
              <button
                onClick={downloadCleanedCsv}
                style={{
                  ...primaryButtonStyle,
                  background: "linear-gradient(135deg, #059669 0%, #047857 100%)",
                  padding: "10px 20px",
                }}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="7 10 12 15 17 10" />
                  <line x1="12" y1="15" x2="12" y2="3" />
                </svg>
                <span>Download Cleaned CSV (.csv)</span>
              </button>

              <button onClick={reset} style={ghostButtonStyle}>
                <span>Import Another File</span>
                <span>&rarr;</span>
              </button>
            </div>
          </div>

          {/* Tab Views */}
          {activeTab === "imported" && (
            <div>
              <DataTable
                columns={populatedImportedColumns}
                rows={result.imported}
                emptyLabel="No records qualified for CRM import"
              />
              {result.imported.length > 0 && (
                <div className="results-bottom-bar">
                  <span style={{ fontSize: 13, color: "var(--ink-soft)" }}>
                    ✨ {result.imported.length} cleaned &amp; mapped leads ready for download (zero empty rows/columns).
                  </span>
                  <button
                    onClick={downloadCleanedCsv}
                    style={{
                      ...primaryButtonStyle,
                      background: "linear-gradient(135deg, #059669 0%, #047857 100%)",
                    }}
                  >
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                      <polyline points="7 10 12 15 17 10" />
                      <line x1="12" y1="15" x2="12" y2="3" />
                    </svg>
                    <span>Download Cleaned CSV (.csv)</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {activeTab === "skipped" && (
            <div>
              {result.skipped.length > 0 ? (
                <div>
                  <DataTable
                    columns={[
                      ...(rawColumns.length
                        ? rawColumns
                        : Object.keys(result.skipped[0]?.row || {})),
                      "reason",
                    ]}
                    rows={result.skipped.map((s) => ({
                      ...s.row,
                      reason: s.reason,
                    }))}
                  />
                  <div className="results-bottom-bar">
                    <span style={{ fontSize: 13, color: "var(--ink-soft)" }}>
                      Download cleaned CSV without empty rows, dead columns, and normalized text:
                    </span>
                    <button
                      onClick={downloadCleanedCsv}
                      style={{
                        ...primaryButtonStyle,
                        background: "linear-gradient(135deg, #059669 0%, #047857 100%)",
                      }}
                    >
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                        <polyline points="7 10 12 15 17 10" />
                        <line x1="12" y1="15" x2="12" y2="3" />
                      </svg>
                      <span>Download Cleaned CSV (.csv)</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div
                  style={{
                    padding: "3rem 2rem",
                    textAlign: "center",
                    border: "1px solid var(--good-border)",
                    borderRadius: "var(--radius)",
                    background: "var(--good-bg)",
                    color: "var(--good)",
                  }}
                >
                  <p style={{ fontWeight: 700, fontSize: 16, margin: "0 0 4px" }}>
                    🎉 Zero Skipped Records!
                  </p>
                  <p style={{ fontSize: 13, margin: 0, color: "var(--ink-secondary)" }}>
                    Every row met valid contact requirements (had either email or phone number).
                  </p>
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </main>
  );
}

const primaryButtonStyle: React.CSSProperties = {
  background: "linear-gradient(135deg, var(--accent) 0%, #115e59 100%)",
  color: "#ffffff",
  border: "none",
  borderRadius: "var(--radius-sm)",
  padding: "10px 18px",
  fontSize: 13,
  fontWeight: 700,
  cursor: "pointer",
  display: "inline-flex",
  alignItems: "center",
  gap: 8,
  boxShadow: "var(--shadow-sm)",
  transition: "all 0.15s ease",
};

const secondaryButtonStyle: React.CSSProperties = {
  background: "var(--surface)",
  color: "var(--ink-secondary)",
  border: "1px solid var(--line-strong)",
  borderRadius: "var(--radius-sm)",
  padding: "9px 15px",
  fontSize: 13,
  fontWeight: 600,
  cursor: "pointer",
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
  boxShadow: "var(--shadow-sm)",
};

const ghostButtonStyle: React.CSSProperties = {
  background: "transparent",
  color: "var(--ink-secondary)",
  border: "1px solid var(--line-strong)",
  borderRadius: "var(--radius-sm)",
  padding: "9px 15px",
  fontSize: 12.5,
  fontWeight: 600,
  cursor: "pointer",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  gap: 6,
};

const tabButtonStyle: React.CSSProperties = {
  borderRadius: "var(--radius-sm)",
  padding: "8px 16px",
  fontSize: 13,
  fontWeight: 600,
  cursor: "pointer",
  boxShadow: "var(--shadow-sm)",
  transition: "all 0.15s ease",
  display: "inline-flex",
  alignItems: "center",
};
