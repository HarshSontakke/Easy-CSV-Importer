"use client";

import { useCallback, useRef, useState } from "react";

interface Props {
  onFileSelected: (file: File) => void;
  error?: string | null;
}

export default function UploadZone({ onFileSelected, error }: Props) {
  const [isDragging, setIsDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFiles = useCallback(
    (files: FileList | null) => {
      if (!files || files.length === 0) return;
      const file = files[0];
      if (!file.name.toLowerCase().endsWith(".csv")) {
        return;
      }
      onFileSelected(file);
    },
    [onFileSelected]
  );

  return (
    <div>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          handleFiles(e.dataTransfer.files);
        }}
        onClick={() => inputRef.current?.click()}
        style={{
          border: `1.5px dashed ${isDragging ? "var(--accent)" : "var(--line)"}`,
          borderRadius: "var(--radius)",
          background: isDragging ? "var(--accent-soft)" : "var(--surface)",
          padding: "4rem 2rem",
          textAlign: "center",
          cursor: "pointer",
          transition: "border-color .15s, background .15s",
        }}
      >
        <div
          style={{
            width: 40,
            height: 40,
            margin: "0 auto 1rem",
            borderRadius: "50%",
            background: "var(--accent-soft)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "var(--accent)",
            fontSize: 18,
          }}
        >
          &#8593;
        </div>
        <p style={{ fontSize: 15, fontWeight: 600, margin: "0 0 4px" }}>
          Drop a CSV file here, or click to browse
        </p>
        <p style={{ fontSize: 13, color: "var(--ink-soft)", margin: 0 }}>
          Any column layout works &mdash; Facebook, Google Ads, Excel, CRM exports, anything.
        </p>
        <input
          ref={inputRef}
          type="file"
          accept=".csv,text/csv"
          hidden
          onChange={(e) => handleFiles(e.target.files)}
        />
      </div>
      {error && (
        <p style={{ color: "var(--bad)", fontSize: 13, marginTop: 12 }}>{error}</p>
      )}
    </div>
  );
}
