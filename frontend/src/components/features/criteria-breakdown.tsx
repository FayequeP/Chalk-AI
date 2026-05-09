import type { GradingCriterionFeedback } from "@/lib/api-client";

type CriteriaBreakdownProps = {
  criteria: GradingCriterionFeedback[];
  teacherName: string;
};

function barColor(pct: number) {
  if (pct >= 70) return "bg-green-500";
  if (pct >= 50) return "bg-amber-500";
  return "bg-red-500";
}

export function CriteriaBreakdown({
  criteria,
  teacherName,
}: CriteriaBreakdownProps) {
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Reviewed and approved by {teacherName}
      </p>
      <div className="space-y-3">
        {criteria.map((c) => {
          const pct = c.max_score > 0 ? (c.score / c.max_score) * 100 : 0;
          return (
            <div
              className="rounded-xl border border-border bg-card p-4"
              key={c.criterion}
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">{c.criterion}</span>
                <span className="text-sm text-muted-foreground">
                  {c.score}/{c.max_score}
                </span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
                <div
                  className={`h-full rounded-full transition-all ${barColor(pct)}`}
                  style={{ width: `${Math.min(pct, 100)}%` }}
                />
              </div>
              {c.feedback ? (
                <p className="mt-2 text-sm text-muted-foreground">
                  {c.feedback}
                </p>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
