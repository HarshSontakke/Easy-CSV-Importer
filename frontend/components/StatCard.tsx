"use client";

interface Props {
  label: string;
  value: number;
  tone?: "good" | "bad" | "neutral";
}

export default function StatCard({ label, value, tone = "neutral" }: Props) {
  const bg = tone === "good" ? "var(--good-bg)" : tone === "bad" ? "var(--bad-bg)" : "var(--surface)";
  const color = tone === "good" ? "var(--good)" : tone === "bad" ? "var(--bad)" : "var(--ink)";
  return (
    <div
      style={{
        background: bg,
        border: "1px solid var(--line)",
        borderRadius: "var(--radius)",
        padding: "1rem 1.25rem",
        flex: 1,
      }}
    >
      <p style={{ fontSize: 12, color: "var(--ink-soft)", margin: "0 0 6px", fontWeight: 600, textTransform: "uppercase", letterSpacing: 0.4 }}>
        {label}
      </p>
      <p style={{ fontSize: 28, fontWeight: 700, margin: 0, color, fontFamily: "var(--mono)" }}>
        {value}
      </p>
    </div>
  );
}
