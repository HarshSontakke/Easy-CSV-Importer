"use client";

import { useCallback, useRef, useState } from "react";

interface Props {
  onFileSelected: (file: File) => void;
  error?: string | null;
}

const SAMPLE_CSV_CONTENT = `Full Name,Email Address,Phone,City,State,Company Name,Inquiry Note,Ad Source,Deal Stage
Sophia Miller,sophia.m@acmeholdings.com,+1-415-555-0199,San Francisco,California,Acme Holdings,Interested in enterprise tier,Facebook Ads,New
Liam Patel,liam.patel@techcorp.io,,Austin,Texas,TechCorp,Looking for 20 seats,Google Search,Qualified
Emma Watson,,+44-7700-900077,London,,Apex Global,Requested pricing deck,LinkedIn Lead Gen,Contacted
Anonymous Buyer,,,,,,,Newsletter,
Marcus Vance,marcus.vance@solardrive.com,+1-312-555-0144,Chicago,Illinois,SolarDrive Solutions,Immediate requirement for Q3,Referral,Won`;

export default function UploadZone({ onFileSelected, error }: Props) {
  const [isDragging, setIsDragging] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const dragCounter = useRef(0);

  const processFile = useCallback(
    (file: File | null) => {
      setLocalError(null);
      if (!file) return;

      const name = file.name.toLowerCase();
      const isSpreadsheet =
        name.endsWith(".csv") ||
        name.endsWith(".xlsx") ||
        name.endsWith(".xls") ||
        file.type === "text/csv" ||
        file.type === "application/vnd.ms-excel" ||
        file.type === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" ||
        file.type === "application/octet-stream";

      if (!isSpreadsheet) {
        setLocalError(
          `"${file.name}" is not a supported spreadsheet. Please upload a .csv, .xlsx, or .xls file.`
        );
        return;
      }

      onFileSelected(file);
    },
    [onFileSelected]
  );

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounter.current += 1;
    if (e.dataTransfer.items && e.dataTransfer.items.length > 0) {
      setIsDragging(true);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = "copy";
    }
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounter.current -= 1;
    if (dragCounter.current <= 0) {
      setIsDragging(false);
      dragCounter.current = 0;
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    dragCounter.current = 0;

    const files = e.dataTransfer.files;
    if (files && files.length > 0) {
      processFile(files[0]);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      processFile(files[0]);
    }
    // Reset value so re-uploading the same file still triggers onChange
    if (inputRef.current) {
      inputRef.current.value = "";
    }
  };

  function loadSampleCsv(e: React.MouseEvent) {
    e.stopPropagation();
    setLocalError(null);
    const blob = new Blob([SAMPLE_CSV_CONTENT], { type: "text/csv" });
    const sampleFile = new File([blob], "easy_csv_sample_leads.csv", {
      type: "text/csv",
    });
    onFileSelected(sampleFile);
  }

  const activeError = error || localError;

  return (
    <div>
      <div
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => inputRef.current?.click()}
        className="upload-dropzone"
        style={{
          border: `2px dashed ${
            isDragging ? "var(--accent)" : "var(--line-strong)"
          }`,
          background: isDragging
            ? "var(--accent-soft)"
            : "linear-gradient(180deg, var(--surface) 0%, rgba(248, 250, 252, 0.6) 100%)",
          boxShadow: isDragging
            ? "0 0 0 4px var(--accent-glow), var(--shadow-md)"
            : "var(--shadow-sm)",
        }}
      >
        {/* Animated Upload Icon Container */}
        <div
          className="upload-icon-box"
          style={{
            background: isDragging ? "var(--accent)" : "var(--accent-soft)",
            border: "1px solid var(--accent-border)",
            color: isDragging ? "#ffffff" : "var(--accent)",
            transform: isDragging ? "scale(1.08)" : "scale(1)",
          }}
        >
          <svg
            width="26"
            height="26"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="17 8 12 3 7 8" />
            <line x1="12" y1="3" x2="12" y2="15" />
          </svg>
        </div>

        <h3
          className="upload-title"
          style={{
            color: isDragging ? "var(--accent)" : "var(--ink)",
          }}
        >
          {isDragging ? (
            "Drop CSV or Excel file here now"
          ) : (
            <>
              Drop your CSV or Excel file here, or{" "}
              <span style={{ color: "var(--accent)", textDecoration: "underline" }}>
                browse
              </span>
            </>
          )}
        </h3>

        <p className="upload-desc">
          Supports any format (.CSV, .XLSX, .XLS): Facebook Ads, Google Ads, Real Estate CRMs,
          HubSpot/Salesforce exports, or custom spreadsheets.
        </p>

        {/* Feature Badges */}
        <div className="upload-badges">
          <span
            style={{
              background: "var(--surface-secondary)",
              border: "1px solid var(--line)",
              padding: "4px 10px",
              borderRadius: "var(--radius-full)",
              fontSize: 11,
              fontWeight: 600,
              color: "var(--ink-secondary)",
              fontFamily: "var(--mono)",
            }}
          >
            .CSV &amp; Excel (.XLSX, .XLS)
          </span>
          <span
            style={{
              background: "var(--accent-soft)",
              border: "1px solid var(--accent-border)",
              padding: "4px 10px",
              borderRadius: "var(--radius-full)",
              fontSize: 11,
              fontWeight: 600,
              color: "var(--accent)",
            }}
          >
            ✦ AI Schema Auto-Mapping
          </span>
          <span
            style={{
              background: "var(--good-bg)",
              border: "1px solid var(--good-border)",
              padding: "4px 10px",
              borderRadius: "var(--radius-full)",
              fontSize: 11,
              fontWeight: 600,
              color: "var(--good)",
            }}
          >
            Instant Parser
          </span>
        </div>

        {/* Sample CSV Quick Trigger */}
        <div style={{ position: "relative", zIndex: 10 }}>
          <button
            type="button"
            onClick={loadSampleCsv}
            className="upload-sample-btn"
            onMouseOver={(e) => {
              e.currentTarget.style.borderColor = "var(--accent)";
              e.currentTarget.style.color = "var(--accent)";
            }}
            onMouseOut={(e) => {
              e.currentTarget.style.borderColor = "var(--line-strong)";
              e.currentTarget.style.color = "var(--ink-secondary)";
            }}
          >
            <span>💡</span>
            <span>Load Sample Leads CSV</span>
          </button>
        </div>

        <input
          ref={inputRef}
          type="file"
          accept=".csv,.xlsx,.xls,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          hidden
          onChange={handleInputChange}
        />
      </div>

      {activeError && (
        <div
          style={{
            marginTop: 14,
            padding: "12px 16px",
            background: "var(--bad-bg)",
            border: "1px solid var(--bad-border)",
            borderRadius: "var(--radius)",
            display: "flex",
            alignItems: "center",
            gap: 10,
            color: "var(--bad)",
            fontSize: 13,
            fontWeight: 500,
          }}
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            style={{ flexShrink: 0 }}
          >
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
          <span>{activeError}</span>
        </div>
      )}
    </div>
  );
}
