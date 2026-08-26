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
    <div className="step-rail-card">
      <div className="step-rail-inner">
        {STEPS.map((step, i) => {
          const isCurrent = step.id === current;
          const isDone = step.id < current;

          return (
            <div
              key={step.id}
              className="step-item"
              style={{
                flex: i < STEPS.length - 1 ? 1 : "initial",
              }}
            >
              <div className="step-node">
                <div
                  className="step-circle"
                  style={{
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
                      ? "0 0 0 3px var(--accent-glow), var(--shadow-sm)"
                      : isDone
                      ? "0 0 0 2px rgba(5, 150, 105, 0.15)"
                      : "none",
                  }}
                >
                  {isDone ? (
                    <svg
                      width="15"
                      height="15"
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

                <div className="step-labels">
                  <span
                    className="step-title"
                    style={{
                      fontWeight: isCurrent ? 700 : isDone ? 600 : 500,
                      color: isCurrent
                        ? "var(--ink)"
                        : isDone
                        ? "var(--ink-secondary)"
                        : "var(--ink-muted)",
                    }}
                  >
                    {step.label}
                  </span>
                  <span
                    className="step-subtitle"
                    style={{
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
                  className="step-divider"
                  style={{
                    background: isDone ? "var(--good-border)" : "var(--line)",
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
