"use client";

interface Props {
  columns: string[];
  rows: Record<string, unknown>[];
  maxHeight?: number;
  emptyLabel?: string;
}

export default function DataTable({ columns, rows, maxHeight = 420, emptyLabel = "No rows" }: Props) {
  if (rows.length === 0) {
    return (
      <div
        style={{
          padding: "2rem",
          textAlign: "center",
          color: "var(--ink-soft)",
          fontSize: 14,
          border: "1px solid var(--line)",
          borderRadius: "var(--radius)",
          background: "var(--surface)",
        }}
      >
        {emptyLabel}
      </div>
    );
  }

  return (
    <div
      style={{
        border: "1px solid var(--line)",
        borderRadius: "var(--radius)",
        overflow: "auto",
        maxHeight,
        background: "var(--surface)",
      }}
    >
      <table>
        <thead>
          <tr>
            {columns.map((col) => (
              <th
                key={col}
                style={{
                  position: "sticky",
                  top: 0,
                  background: "var(--accent)",
                  color: "#fff",
                  textAlign: "left",
                  padding: "10px 14px",
                  fontSize: 12,
                  fontWeight: 600,
                  letterSpacing: 0.2,
                  whiteSpace: "nowrap",
                  zIndex: 1,
                }}
              >
                {col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} style={{ background: i % 2 === 0 ? "var(--surface)" : "#fafaf8" }}>
              {columns.map((col) => (
                <td
                  key={col}
                  style={{
                    padding: "9px 14px",
                    fontSize: 13,
                    borderTop: "1px solid var(--line)",
                    whiteSpace: "nowrap",
                    fontFamily: "var(--mono)",
                    color: row[col] ? "var(--ink)" : "var(--ink-soft)",
                  }}
                >
                  {row[col] != null && row[col] !== "" ? String(row[col]) : "\u2014"}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
