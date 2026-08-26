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
      className="stat-card"
      style={{
        background: bg,
        border: `1px solid ${border}`,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
        <p
          style={{
            fontSize: 11,
            color: "var(--ink-soft)",
            fontWeight: 700,
            textTransform: "uppercase",
            letterSpacing: 0.5,
            margin: 0,
          }}
        >
          {label}
        </p>
        {icon && <span style={{ fontSize: 15 }}>{icon}</span>}
      </div>

      <div style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
        <p
          className="stat-card-value"
          style={{
            color,
          }}
        >
          {value}
        </p>
        {subValue && (
          <span
            style={{
              fontSize: 11.5,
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
