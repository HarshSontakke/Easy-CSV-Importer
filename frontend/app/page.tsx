"use client";

import { useState } from "react";
import Papa from "papaparse";
import UploadZone from "@/components/UploadZone";
import DataTable from "@/components/DataTable";
import StepRail from "@/components/StepRail";
import StatCard from "@/components/StatCard";
import { importCsv } from "@/lib/api";
import { CRM_FIELD_ORDER, ImportResponse } from "@/lib/types";

type RawRow = Record<string, string>;

export default function Home() {
  const [step, setStep] = useState(1);
  const [file, setFile] = useState<File | null>(null);
  const [rawRows, setRawRows] = useState<RawRow[]>([]);
  const [rawColumns, setRawColumns] = useState<string[]>([]);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [result, setResult] = useState<ImportResponse | null>(null);

  function handleFileSelected(selected: File) {
    setUploadError(null);
    setFile(selected);

    // Client-side parse for preview only - no AI call happens here.
    Papa.parse<RawRow>(selected, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        if (!results.meta.fields || results.meta.fields.length === 0) {
          setUploadError("Couldn't find a header row in this CSV.");
          return;
        }
        setRawColumns(results.meta.fields);
        setRawRows(results.data);
        setStep(2);
      },
      error: (err) => setUploadError(`Couldn't parse this CSV: ${err.message}`),
    });
  }

  async function handleConfirm() {
    if (!file) return;
    setIsImporting(true);
    setImportError(null);
    setStep(3);
    try {
      const res = await importCsv(file);
      setResult(res);
      setStep(4);
    } catch (err: any) {
      setImportError(err.message || "Import failed. Please try again.");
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

  return (
    <main style={{ maxWidth: 980, margin: "0 auto", padding: "3rem 1.5rem 5rem" }}>
      <header style={{ marginBottom: "2.5rem" }}>
        <p style={{ fontFamily: "var(--mono)", fontSize: 12, color: "var(--accent)", margin: "0 0 6px", fontWeight: 600, letterSpacing: 0.5 }}>
          GROWEASY
        </p>
        <h1 style={{ fontSize: 28, fontWeight: 700, margin: "0 0 8px" }}>CSV lead importer</h1>
        <p style={{ fontSize: 14, color: "var(--ink-soft)", margin: 0, maxWidth: 560 }}>
          Upload a CSV in any layout. The AI maps it to GrowEasy CRM fields once you confirm.
        </p>
      </header>

      <StepRail current={step} />

      {step === 1 && <UploadZone onFileSelected={handleFileSelected} error={uploadError} />}

      {step === 2 && (
        <section>
          <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: 12 }}>
            <h2 style={{ fontSize: 15, fontWeight: 600, margin: 0 }}>
              Preview &mdash; {rawRows.length} row{rawRows.length !== 1 ? "s" : ""} detected
            </h2>
            <button onClick={reset} style={ghostButtonStyle}>
              Choose a different file
            </button>
          </div>
          <DataTable columns={rawColumns} rows={rawRows} />
          <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 16 }}>
            <button onClick={handleConfirm} style={primaryButtonStyle}>
              Confirm and import &rarr;
            </button>
          </div>
        </section>
      )}

      {step === 3 && (
        <section style={{ textAlign: "center", padding: "4rem 0" }}>
          <div className="mono" style={{ fontSize: 13, color: "var(--ink-soft)", marginBottom: 12 }}>
            Mapping fields with AI&hellip;
          </div>
          <div
            style={{
              width: 28,
              height: 28,
              margin: "0 auto",
              border: "2.5px solid var(--line)",
              borderTopColor: "var(--accent)",
              borderRadius: "50%",
              animation: "spin 0.8s linear infinite",
            }}
          />
          <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
          {importError && (
            <div style={{ marginTop: 24 }}>
              <p style={{ color: "var(--bad)", fontSize: 14 }}>{importError}</p>
              <button onClick={handleConfirm} style={primaryButtonStyle}>
                Retry
              </button>
            </div>
          )}
        </section>
      )}

      {step === 4 && result && (
        <section>
          <div style={{ display: "flex", gap: 12, marginBottom: 20 }}>
            <StatCard label="Total imported" value={result.totalImported} tone="good" />
            <StatCard label="Total skipped" value={result.totalSkipped} tone={result.totalSkipped > 0 ? "bad" : "neutral"} />
          </div>

          <h2 style={{ fontSize: 15, fontWeight: 600, margin: "0 0 12px" }}>Imported records</h2>
          <DataTable columns={CRM_FIELD_ORDER} rows={result.imported} emptyLabel="No records were imported" />

          {result.skipped.length > 0 && (
            <>
              <h2 style={{ fontSize: 15, fontWeight: 600, margin: "24px 0 12px" }}>Skipped records</h2>
              <DataTable
                columns={[...(rawColumns.length ? rawColumns : Object.keys(result.skipped[0]?.row || {})), "reason"]}
                rows={result.skipped.map((s) => ({ ...s.row, reason: s.reason }))}
              />
            </>
          )}

          <div style={{ marginTop: 24 }}>
            <button onClick={reset} style={primaryButtonStyle}>
              Import another file
            </button>
          </div>
        </section>
      )}
    </main>
  );
}

const primaryButtonStyle: React.CSSProperties = {
  background: "var(--accent)",
  color: "#fff",
  border: "none",
  borderRadius: 8,
  padding: "10px 18px",
  fontSize: 13,
  fontWeight: 600,
  cursor: "pointer",
};

const ghostButtonStyle: React.CSSProperties = {
  background: "transparent",
  color: "var(--ink-soft)",
  border: "1px solid var(--line)",
  borderRadius: 8,
  padding: "6px 12px",
  fontSize: 12,
  cursor: "pointer",
};
