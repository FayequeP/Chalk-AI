import type { FeedbackStats } from "@/lib/api-client";

type ProgressWidgetProps = {
  stats: FeedbackStats;
};

function StatRow({
  label,
  value,
  color,
}: {
  label: string;
  value: number;
  color: string;
}) {
  return (
    <div className="flex items-center justify-between py-2">
      <div className="flex items-center gap-2">
        <span className={`size-2.5 rounded-full ${color}`} />
        <span className="text-sm">{label}</span>
      </div>
      <span className="text-sm font-semibold">{value}%</span>
    </div>
  );
}

export function ProgressWidget({ stats }: ProgressWidgetProps) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <h3 className="mb-2 text-sm font-semibold">Progress</h3>
      <div className="divide-y divide-border">
        <StatRow
          color="bg-violet-500"
          label="This test"
          value={stats.this_test_pct}
        />
        <StatRow
          color="bg-blue-500"
          label="Class average"
          value={stats.class_avg_pct}
        />
        <StatRow
          color="bg-emerald-500"
          label="Your best"
          value={stats.personal_best_pct}
        />
      </div>
    </div>
  );
}
