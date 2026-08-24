"use client";

interface Props {
  label: string;
  value: number;
  subValue?: string;
  tone?: "good" | "bad" | "primary" | "neutral";
  icon?: string;
}

export default function StatCard({
  label,
  value,
  subValue,
  tone = "neutral",
  icon,
}: Props) {
  const isGood = tone === "good";
  const isBad = tone === "bad";
  const isPrimary = tone === "primary";

  const bg = isGood
    ? "var(--good-bg)"
    : isBad
    ? "var(--bad-bg)"
    : isPrimary
    ? "var(--primary-soft)"
    : "var(--surface)";

  const border = isGood
    ? "var(--good-border)"
    : isBad
    ? "var(--bad-border)"
    : isPrimary
    ? "var(--primary-border)"
    : "var(--line)";

  const color = isGood
    ? "var(--good)"
    : isBad
    ? "var(--bad)"
    : isPrimary
    ? "var(--primary)"
    : "var(--ink)";

  return (
    <div
      style={{
        background: bg,
        border: `1px solid ${border}`,
        borderRadius: "var(--radius)",
        padding: "1.25rem 1.5rem",
        flex: 1,
        boxShadow: "var(--shadow-sm)",
        position: "relative",
        overflow: "hidden",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
        <p
          style={{
            fontSize: 11.5,
            color: "var(--ink-soft)",
            fontWeight: 700,
            textTransform: "uppercase",
            letterSpacing: 0.5,
            margin: 0,
          }}
        >
          {label}
        </p>
        {icon && <span style={{ fontSize: 16 }}>{icon}</span>}
      </div>

      <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
        <p
          style={{
            fontSize: 32,
            fontWeight: 800,
            margin: 0,
            color,
            fontFamily: "var(--mono)",
            letterSpacing: -1,
          }}
        >
          {value}
        </p>
        {subValue && (
          <span
            style={{
              fontSize: 12,
              fontWeight: 600,
              color: "var(--ink-soft)",
            }}
          >
            {subValue}
          </span>
        )}
      </div>
    </div>
  );
}
