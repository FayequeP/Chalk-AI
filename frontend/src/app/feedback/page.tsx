"use client";

import { ClipboardCheckIcon, Loader2Icon } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { EmptyState } from "@/components/features/empty-state";
import { AppShell } from "@/components/layout/app-shell";
import { Badge } from "@/components/ui/badge";
import {
  getStudentFeedback,
  type StudentFeedbackItem,
} from "@/lib/api-client";
import { showError } from "@/lib/toast-utils";

function scorePct(item: StudentFeedbackItem) {
  if (!item.max_score || item.max_score <= 0) return 0;
  return Math.round(((item.total_score ?? 0) / item.max_score) * 100);
}

export default function FeedbackPage() {
  const [items, setItems] = useState<StudentFeedbackItem[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getStudentFeedback();
      setItems(res.data.items);
    } catch (e) {
      showError(e instanceof Error ? e.message : "Failed to load feedback");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <AppShell activeHref="/feedback" title="Feedback" userRole="student">
      {loading ? (
        <div className="flex min-h-64 items-center justify-center text-sm text-muted-foreground">
          <Loader2Icon className="mr-2 size-4 animate-spin" />
          Loading feedback...
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          action={{ href: "/chat", label: "Ask for help" }}
          description="No feedback yet. Your teacher will share graded work here."
          heading="No feedback available yet"
          icon={<ClipboardCheckIcon className="size-8" />}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {items.map((item) => {
            const pct = scorePct(item);
            return (
              <Link
                className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-sm transition hover:shadow-md"
                href={`/feedback/${item.id}`}
                key={item.id}
              >
                <div className="flex items-start justify-between">
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate text-base font-semibold">
                      {item.rubric_name ?? "Feedback"}
                    </h2>
                    <p className="text-sm text-muted-foreground">
                      {new Date(item.updated_at).toLocaleDateString()}
                    </p>
                  </div>
                  <Badge variant="outline">{item.rubric_subject ?? "—"}</Badge>
                </div>
                <p className="line-clamp-2 text-sm text-muted-foreground">
                  {item.question}
                </p>
                <div className="mt-auto flex items-center gap-2">
                  <span className="text-lg font-bold">{pct}%</span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                    <div
                      className={`h-full rounded-full ${pct > 70 ? "bg-green-500" : pct >= 50 ? "bg-amber-500" : "bg-red-500"}`}
                      style={{ width: `${Math.min(pct, 100)}%` }}
                    />
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </AppShell>
  );
}
