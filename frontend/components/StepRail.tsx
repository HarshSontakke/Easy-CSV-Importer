"use client";

const STEPS = ["Upload", "Preview", "Confirm", "Result"];

export default function StepRail({ current }: { current: number }) {
  return (
    <div style={{ display: "flex", gap: 0, marginBottom: "2rem" }}>
      {STEPS.map((label, i) => {
        const stepNum = i + 1;
        const active = stepNum === current;
        const done = stepNum < current;
        return (
          <div key={label} style={{ display: "flex", alignItems: "center", flex: i < STEPS.length - 1 ? 1 : "initial" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <div
                style={{
                  width: 26,
                  height: 26,
                  borderRadius: "50%",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 12,
                  fontFamily: "var(--mono)",
                  fontWeight: 600,
                  background: active || done ? "var(--accent)" : "transparent",
                  color: active || done ? "#fff" : "var(--ink-soft)",
                  border: active || done ? "none" : "1px solid var(--line)",
                }}
              >
                {done ? "\u2713" : stepNum}
              </div>
              <span
                style={{
                  fontSize: 13,
                  fontWeight: active ? 600 : 400,
                  color: active ? "var(--ink)" : "var(--ink-soft)",
                }}
              >
                {label}
              </span>
            </div>
            {i < STEPS.length - 1 && (
              <div style={{ flex: 1, height: 1, background: "var(--line)", margin: "0 12px" }} />
            )}
          </div>
        );
      })}
    </div>
  );
}
