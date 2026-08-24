"use client";

interface StepRailProps {
  current: number;
}

const STEPS = [
  { id: 1, label: "Upload", sub: "Select CSV file" },
  { id: 2, label: "Preview", sub: "Inspect raw rows" },
  { id: 3, label: "AI Mapping", sub: "Schema extraction" },
  { id: 4, label: "Results", sub: "CRM lead summary" },
];

export default function StepRail({ current }: StepRailProps) {
  return (
    <div
      style={{
        background: "var(--surface)",
        border: "1px solid var(--line)",
        borderRadius: "var(--radius)",
        padding: "1rem 1.5rem",
        marginBottom: "2.25rem",
        boxShadow: "var(--shadow-sm)",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          position: "relative",
        }}
      >
        {STEPS.map((step, i) => {
          const isCurrent = step.id === current;
          const isDone = step.id < current;
          const isPending = step.id > current;

          return (
            <div
              key={step.id}
              style={{
                display: "flex",
                alignItems: "center",
                flex: i < STEPS.length - 1 ? 1 : "initial",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  position: "relative",
                  zIndex: 2,
                }}
              >
                <div
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: "50%",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 13,
                    fontFamily: "var(--mono)",
                    fontWeight: 700,
                    transition: "all 0.25s ease",
                    background: isDone
                      ? "var(--good)"
                      : isCurrent
                      ? "var(--accent)"
                      : "var(--surface-secondary)",
                    color: isDone || isCurrent ? "#ffffff" : "var(--ink-muted)",
                    border: isCurrent
                      ? "2px solid var(--accent-light)"
                      : isDone
                      ? "2px solid var(--good-border)"
                      : "1px solid var(--line-strong)",
                    boxShadow: isCurrent
                      ? "0 0 0 4px var(--accent-glow), var(--shadow-sm)"
                      : isDone
                      ? "0 0 0 3px rgba(5, 150, 105, 0.15)"
                      : "none",
                  }}
                >
                  {isDone ? (
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  ) : (
                    step.id
                  )}
                </div>

                <div style={{ display: "flex", flexDirection: "column" }}>
                  <span
                    style={{
                      fontSize: 13,
                      fontWeight: isCurrent ? 700 : isDone ? 600 : 500,
                      color: isCurrent
                        ? "var(--ink)"
                        : isDone
                        ? "var(--ink-secondary)"
                        : "var(--ink-muted)",
                      letterSpacing: -0.1,
                    }}
                  >
                    {step.label}
                  </span>
                  <span
                    style={{
                      fontSize: 11,
                      color: isCurrent ? "var(--accent)" : "var(--ink-muted)",
                      fontWeight: isCurrent ? 600 : 400,
                    }}
                  >
                    {step.sub}
                  </span>
                </div>
              </div>

              {i < STEPS.length - 1 && (
                <div
                  style={{
                    flex: 1,
                    height: 2,
                    background: isDone ? "var(--good-border)" : "var(--line)",
                    margin: "0 16px",
                    position: "relative",
                    borderRadius: 9999,
                    overflow: "hidden",
                  }}
                >
                  <div
                    style={{
                      width: isDone ? "100%" : isCurrent ? "50%" : "0%",
                      height: "100%",
                      background: isDone ? "var(--good)" : "var(--accent)",
                      transition: "width 0.3s ease",
                    }}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
