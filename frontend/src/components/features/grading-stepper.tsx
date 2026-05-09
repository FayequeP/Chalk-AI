import { CheckIcon } from "lucide-react";

import { cn } from "@/lib/utils";

const STEPS = [
  "Upload",
  "OCR Review",
  "Rubric Selection",
  "AI Grading",
  "Teacher Review",
  "Complete",
];

export function GradingStepper({
  currentStep = 5,
  warningStep,
}: {
  currentStep?: number;
  warningStep?: number;
}) {
  return (
    <ol
      className="grid gap-2 md:grid-cols-6"
      aria-label="Grading workflow steps"
    >
      {STEPS.map((step, index) => {
        const stepNumber = index + 1;
        const completed = stepNumber < currentStep;
        const current = stepNumber === currentStep;
        const warning = stepNumber === warningStep;
        return (
          <li
            key={step}
            className={cn(
              "rounded-2xl border p-3 text-sm",
              current && "border-primary bg-primary/10 text-primary",
              completed && "border-emerald-200 bg-emerald-50 text-emerald-800",
              warning && "border-amber-300 bg-amber-50 text-amber-800",
            )}
          >
            <span className="flex items-center gap-2 font-medium">
              {completed ? (
                <CheckIcon className="size-4" />
              ) : (
                <span>{stepNumber}</span>
              )}
              {step}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
