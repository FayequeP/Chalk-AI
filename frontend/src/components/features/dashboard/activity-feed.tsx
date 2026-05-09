"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { type GradingActivityItem, getGradingActivity } from "@/lib/api-client";

function timeAgo(date: string): string {
  const seconds = Math.floor((Date.now() - new Date(date).getTime()) / 1000);
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr${hours > 1 ? "s" : ""} ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days > 1 ? "s" : ""} ago`;
}

const statusColors: Record<string, { text: string; bg: string }> = {
  approved: { text: "text-emerald-500", bg: "bg-emerald-500/10" },
  edited: { text: "text-amber-500", bg: "bg-amber-500/10" },
  pending_review: { text: "text-red-500", bg: "bg-red-500/10" },
  rejected: { text: "text-red-500", bg: "bg-red-500/10" },
  draft: { text: "text-muted-foreground", bg: "bg-muted" },
};

const statusLabels: Record<string, string> = {
  approved: "Approved",
  edited: "Edited",
  pending_review: "Pending",
  rejected: "Rejected",
  draft: "Draft",
};

export function ActivityFeed() {
  const [items, setItems] = useState<GradingActivityItem[]>([]);

  useEffect(() => {
    void getGradingActivity()
      .then((response) => setItems(response.data.items))
      .catch(() => setItems([]));
  }, []);

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
      <div className="flex items-center justify-between border-b border-border px-6 py-5">
        <div>
          <div className="text-[15px] font-semibold text-foreground">
            Recent Activity
          </div>
          <div className="text-[13px] text-muted-foreground">
            Latest grading actions
          </div>
        </div>
        <Link className="text-[13px] font-medium text-primary" href="/history">
          View all
        </Link>
      </div>
      {items.length === 0 ? (
        <div className="px-6 py-8 text-center text-sm text-muted-foreground">
          No grading activity yet.
        </div>
      ) : (
        items.map((item, i) => {
          const initials = item.student_label
            .split(" ")
            .map((w) => w[0])
            .join("")
            .toUpperCase();
          const colors = statusColors[item.status] ?? statusColors.draft;
          const label = statusLabels[item.status] ?? item.status;
          const sub = [
            item.rubric_name,
            item.score != null && item.max_score != null
              ? `${item.score}/${item.max_score}`
              : null,
          ]
            .filter(Boolean)
            .join(" — ");

          return (
            <div
              key={item.id}
              className={`flex items-center gap-3.5 px-6 py-3.5 ${
                i < items.length - 1 ? "border-b border-muted/60" : ""
              }`}
            >
              <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-800">
                {initials}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium text-foreground">
                  {item.student_label}{" "}
                  <span className="font-normal text-muted-foreground">
                    — {item.action}
                  </span>
                </div>
                {sub && (
                  <div className="mt-0.5 text-xs text-muted-foreground">
                    {sub}
                  </div>
                )}
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${colors.text} ${colors.bg}`}
                >
                  {label}
                </span>
                <span className="text-[11px] text-muted-foreground/70">
                  {timeAgo(item.created_at)}
                </span>
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}
