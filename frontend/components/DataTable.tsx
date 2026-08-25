"use client";

import { useMemo, useState, useEffect } from "react";

interface Props {
  columns: string[];
  rows: Record<string, unknown>[];
  maxHeight?: number;
  emptyLabel?: string;
  showSearch?: boolean;
}

export default function DataTable({
  columns,
  rows,
  maxHeight = 440,
  emptyLabel = "No rows to display",
  showSearch = true,
}: Props) {
  const [searchQuery, setSearchQuery] = useState("");
  const [copiedCell, setCopiedCell] = useState<string | null>(null);
  const [pageSize, setPageSize] = useState<number>(25);
  const [currentPage, setCurrentPage] = useState<number>(1);

  const filteredRows = useMemo(() => {
    if (!searchQuery.trim()) return rows;
    const q = searchQuery.toLowerCase();
    return rows.filter((r) =>
      columns.some((col) => {
        const val = r[col];
        return val != null && String(val).toLowerCase().includes(q);
      })
    );
  }, [rows, columns, searchQuery]);

  // Reset to page 1 when search or dataset changes
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, rows]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const startIndex = (safeCurrentPage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, filteredRows.length);
  const displayedRows = useMemo(
    () => filteredRows.slice(startIndex, endIndex),
    [filteredRows, startIndex, endIndex]
  );

  function copyValue(val: string, key: string) {
    navigator.clipboard?.writeText(val);
    setCopiedCell(key);
    setTimeout(() => setCopiedCell(null), 1500);
  }

  if (rows.length === 0) {
    return (
      <div
        style={{
          padding: "3rem 2rem",
          textAlign: "center",
          color: "var(--ink-soft)",
          fontSize: 14,
          border: "1px solid var(--line)",
          borderRadius: "var(--radius)",
          background: "var(--surface)",
          boxShadow: "var(--shadow-sm)",
        }}
      >
        <div style={{ fontSize: 24, marginBottom: 8 }}>📋</div>
        <p style={{ fontWeight: 500 }}>{emptyLabel}</p>
      </div>
    );
  }

  return (
    <div
      style={{
        border: "1px solid var(--line)",
        borderRadius: "var(--radius)",
        background: "var(--surface)",
        boxShadow: "var(--shadow-sm)",
        overflow: "hidden",
      }}
    >
      {/* Table Toolbar */}
      <div
        style={{
          padding: "10px 16px",
          background: "var(--surface-secondary)",
          borderBottom: "1px solid var(--line)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          flexWrap: "wrap",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <span
            style={{
              fontFamily: "var(--mono)",
              fontSize: 11,
              fontWeight: 600,
              color: "var(--ink-secondary)",
              background: "var(--surface)",
              padding: "3px 8px",
              borderRadius: "var(--radius-sm)",
              border: "1px solid var(--line)",
            }}
          >
            {filteredRows.length} {filteredRows.length === 1 ? "row" : "rows"}
          </span>
          <span
            style={{
              fontFamily: "var(--mono)",
              fontSize: 11,
              fontWeight: 600,
              color: "var(--ink-muted)",
              background: "var(--surface)",
              padding: "3px 8px",
              borderRadius: "var(--radius-sm)",
              border: "1px solid var(--line)",
            }}
          >
            {columns.length} columns
          </span>

          {filteredRows.length > 25 && (
            <span style={{ fontSize: 11.5, color: "var(--ink-soft)" }}>
              Showing {startIndex + 1}–{endIndex} of {filteredRows.length}
            </span>
          )}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          {showSearch && rows.length > 3 && (
            <div style={{ position: "relative", minWidth: 180 }}>
              <input
                type="text"
                placeholder="Search table..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{
                  width: "100%",
                  padding: "5px 10px 5px 28px",
                  fontSize: 12,
                  borderRadius: "var(--radius-sm)",
                  border: "1px solid var(--line)",
                  background: "var(--surface)",
                  color: "var(--ink)",
                  outline: "none",
                }}
              />
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                style={{
                  position: "absolute",
                  left: 8,
                  top: "50%",
                  transform: "translateY(-50%)",
                  color: "var(--ink-muted)",
                }}
              >
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
            </div>
          )}

          {filteredRows.length > 25 && (
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setCurrentPage(1);
              }}
              style={{
                padding: "4px 8px",
                fontSize: 11.5,
                borderRadius: "var(--radius-sm)",
                border: "1px solid var(--line)",
                background: "var(--surface)",
                color: "var(--ink)",
                cursor: "pointer",
              }}
            >
              <option value={25}>25 / page</option>
              <option value={50}>50 / page</option>
              <option value={100}>100 / page</option>
              <option value={250}>250 / page</option>
            </select>
          )}
        </div>
      </div>

      {/* Scrollable Table Area */}
      <div style={{ overflow: "auto", maxHeight }}>
        <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}>
          <thead>
            <tr>
              {columns.map((col) => (
                <th
                  key={col}
                  style={{
                    position: "sticky",
                    top: 0,
                    background: "#0f2e2b",
                    color: "#f8fafc",
                    textAlign: "left",
                    padding: "10px 14px",
                    fontSize: 11.5,
                    fontWeight: 600,
                    letterSpacing: 0.3,
                    whiteSpace: "nowrap",
                    zIndex: 2,
                    borderBottom: "1px solid rgba(255, 255, 255, 0.1)",
                  }}
                >
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {displayedRows.map((row, i) => (
              <tr
                key={startIndex + i}
                style={{
                  background: (startIndex + i) % 2 === 0 ? "var(--surface)" : "rgba(248, 250, 252, 0.6)",
                  transition: "background 0.15s ease",
                }}
                onMouseOver={(e) => (e.currentTarget.style.background = "var(--primary-soft)")}
                onMouseOut={(e) =>
                  (e.currentTarget.style.background =
                    (startIndex + i) % 2 === 0 ? "var(--surface)" : "rgba(248, 250, 252, 0.6)")
                }
              >
                {columns.map((col) => {
                  const val = row[col];
                  const hasVal = val != null && val !== "";
                  const strVal = hasVal ? String(val) : "—";
                  const cellId = `${startIndex + i}-${col}`;
                  const isCopied = copiedCell === cellId;

                  // Render status badge if this is CRM Status
                  if (col === "crm_status" && hasVal) {
                    return (
                      <td
                        key={col}
                        style={{
                          padding: "8px 14px",
                          fontSize: 12,
                          borderTop: "1px solid var(--line-soft)",
                          whiteSpace: "nowrap",
                        }}
                      >
                        <span
                          style={{
                            display: "inline-block",
                            padding: "2px 8px",
                            borderRadius: "var(--radius-full)",
                            fontSize: 11,
                            fontWeight: 600,
                            background: "var(--good-bg)",
                            color: "var(--good)",
                            border: "1px solid var(--good-border)",
                            fontFamily: "var(--mono)",
                          }}
                        >
                          {strVal}
                        </span>
                      </td>
                    );
                  }

                  // Render reason badge if this is skipped reason
                  if (col === "reason" && hasVal) {
                    return (
                      <td
                        key={col}
                        style={{
                          padding: "8px 14px",
                          fontSize: 12,
                          borderTop: "1px solid var(--line-soft)",
                          whiteSpace: "nowrap",
                        }}
                      >
                        <span
                          style={{
                            display: "inline-block",
                            padding: "2px 8px",
                            borderRadius: "var(--radius-full)",
                            fontSize: 11,
                            fontWeight: 600,
                            background: "var(--bad-bg)",
                            color: "var(--bad)",
                            border: "1px solid var(--bad-border)",
                          }}
                        >
                          {strVal}
                        </span>
                      </td>
                    );
                  }

                  return (
                    <td
                      key={col}
                      onClick={() => hasVal && copyValue(strVal, cellId)}
                      title={hasVal ? "Click to copy" : "Empty / Missing Field"}
                      style={{
                        padding: "8px 14px",
                        fontSize: 12.5,
                        borderTop: "1px solid var(--line-soft)",
                        whiteSpace: "nowrap",
                        fontFamily: "var(--mono)",
                        color: hasVal ? "var(--ink)" : "var(--ink-muted)",
                        cursor: hasVal ? "pointer" : "default",
                      }}
                    >
                      {!hasVal ? (
                        <span
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 4,
                            fontSize: 11,
                            fontWeight: 600,
                            padding: "2px 7px",
                            borderRadius: "4px",
                            background: "rgba(239, 68, 68, 0.08)",
                            color: "var(--bad)",
                            border: "1px dashed rgba(239, 68, 68, 0.35)",
                          }}
                        >
                          <span style={{ fontSize: 9 }}>✕</span> Empty
                        </span>
                      ) : isCopied ? (
                        <span style={{ color: "var(--good)", fontWeight: 600 }}>Copied!</span>
                      ) : (
                        strVal
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      {totalPages > 1 && (
        <div
          style={{
            padding: "8px 16px",
            background: "var(--surface-secondary)",
            borderTop: "1px solid var(--line)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 8,
          }}
        >
          <span style={{ fontSize: 12, color: "var(--ink-soft)" }}>
            Page {safeCurrentPage} of {totalPages}
          </span>
          <div style={{ display: "flex", gap: 6 }}>
            <button
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={safeCurrentPage <= 1}
              style={{
                padding: "4px 10px",
                fontSize: 12,
                fontWeight: 600,
                border: "1px solid var(--line)",
                borderRadius: "var(--radius-sm)",
                background: safeCurrentPage <= 1 ? "var(--surface)" : "var(--surface)",
                color: safeCurrentPage <= 1 ? "var(--ink-muted)" : "var(--ink)",
                cursor: safeCurrentPage <= 1 ? "not-allowed" : "pointer",
              }}
            >
              &larr; Prev
            </button>
            <button
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={safeCurrentPage >= totalPages}
              style={{
                padding: "4px 10px",
                fontSize: 12,
                fontWeight: 600,
                border: "1px solid var(--line)",
                borderRadius: "var(--radius-sm)",
                background: safeCurrentPage >= totalPages ? "var(--surface)" : "var(--surface)",
                color: safeCurrentPage >= totalPages ? "var(--ink-muted)" : "var(--ink)",
                cursor: safeCurrentPage >= totalPages ? "not-allowed" : "pointer",
              }}
            >
              Next &rarr;
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

