"use client";

import { cn } from "@/lib/utils";

type Stage = { label: string };

const STAGES: Stage[] = [
  { label: "Email" },
  { label: "Verify" },
  { label: "Done" },
];

type AuthProgressBarProps = {
  current: number;
};

export function AuthProgressBar({ current }: AuthProgressBarProps) {
  return (
    <div
      aria-valuemax={STAGES.length}
      aria-valuenow={current + 1}
      aria-valuetext={`Step ${current + 1} of ${STAGES.length}: ${STAGES[current]?.label}`}
      className="flex w-full items-center gap-2"
      role="progressbar"
    >
      {STAGES.map((stage, index) => {
        const completed = index < current;
        const active = index === current;
        return (
          <div key={stage.label} className="flex flex-1 items-center gap-2">
            <div className="flex flex-1 flex-col gap-1.5">
              <div
                className={cn(
                  "h-2 rounded-full transition-colors duration-200",
                  completed || active ? "bg-primary" : "bg-muted",
                )}
              />
              <span
                className={cn(
                  "text-xs font-medium",
                  active ? "text-primary" : "text-muted-foreground",
                )}
              >
                {stage.label}
              </span>
            </div>
            {index < STAGES.length - 1 && (
              <div
                className={cn(
                  "h-0.5 w-4 rounded-full",
                  completed ? "bg-primary" : "bg-muted",
                )}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
