"use client";

import { useEffect, useState } from "react";

import { type GradingStats, getGradingStats } from "@/lib/api-client";

export function GradingStatCards() {
  const [stats, setStats] = useState<GradingStats | null>(null);

  useEffect(() => {
    void getGradingStats()
      .then((response) => setStats(response.data))
      .catch(() => setStats(null));
  }, []);

  const avgConfidence =
    stats?.avg_confidence == null
      ? "—"
      : `${Math.round(stats.avg_confidence)}%`;
  const avgReview =
    stats?.avg_review_seconds == null
      ? "—"
      : `${Math.round(stats.avg_review_seconds)}s`;

  return (
    <div className="flex flex-col gap-4">
      <StatCard
        accent="text-primary"
        label="Papers Graded Today"
        sub="68% of daily target"
        value={String(stats?.papers_graded_today ?? 0)}
      />
      <StatCard
        accent="text-emerald-500"
        label="Avg. Confidence"
        sub="AI accuracy this week"
        value={avgConfidence}
      />
      <StatCard
        accent="text-foreground"
        label="Avg. Review Time"
        sub="per paper this week"
        value={avgReview}
      />
    </div>
  );
}

function StatCard({
  accent,
  label,
  sub,
  value,
}: {
  accent: string;
  label: string;
  sub: string;
  value: string;
}) {
  return (
    <div className="flex flex-col gap-1.5 rounded-xl border border-border bg-card p-6 shadow-sm">
      <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
        {label}
      </span>
      <span className={`text-4xl font-bold leading-tight ${accent}`}>
        {value}
      </span>
      <span className="text-[13px] text-muted-foreground">{sub}</span>
    </div>
  );
}
