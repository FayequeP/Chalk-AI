"use client";

import { ArrowLeftIcon, Loader2Icon, MessageCircleQuestionIcon } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { CitationChip } from "@/components/features/citation-chip";
import { CriteriaBreakdown } from "@/components/features/criteria-breakdown";
import { EncouragementHeader } from "@/components/features/encouragement-header";
import { ProgressWidget } from "@/components/features/progress-widget";
import { AppShell } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import {
  type FeedbackStats,
  getStudentFeedbackDetail,
  getStudentFeedbackStats,
  getStudentMaterials,
  type SavedContentItem,
  type StudentFeedbackItem,
} from "@/lib/api-client";
import { showError } from "@/lib/toast-utils";

export default function FeedbackDetailPage() {
  const params = useParams<{ id: string }>();
  const [feedback, setFeedback] = useState<StudentFeedbackItem | null>(null);
  const [stats, setStats] = useState<FeedbackStats | null>(null);
  const [materials, setMaterials] = useState<SavedContentItem[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [fbRes, statsRes] = await Promise.all([
        getStudentFeedbackDetail(params.id),
        getStudentFeedbackStats(params.id),
      ]);
      setFeedback(fbRes.data);
      setStats(statsRes.data);

      // Load suggested materials for mid/low tiers
      const pct =
        fbRes.data.max_score && fbRes.data.max_score > 0
          ? ((fbRes.data.total_score ?? 0) / fbRes.data.max_score) * 100
          : 0;
      if (pct <= 70) {
        const matRes = await getStudentMaterials({ limit: 3 });
        setMaterials(matRes.data.items);
      }
    } catch (e) {
      showError(e instanceof Error ? e.message : "Failed to load feedback");
    } finally {
      setLoading(false);
    }
  }, [params.id]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <AppShell activeHref="/feedback" title="Feedback" userRole="student">
        <div className="flex min-h-64 items-center justify-center text-sm text-muted-foreground">
          <Loader2Icon className="mr-2 size-4 animate-spin" />
          Loading feedback...
        </div>
      </AppShell>
    );
  }

  if (!feedback || !stats) {
    return (
      <AppShell activeHref="/feedback" title="Feedback" userRole="student">
        <p className="text-muted-foreground">Feedback not found.</p>
      </AppShell>
    );
  }

  const scorePct =
    feedback.max_score && feedback.max_score > 0
      ? Math.round(((feedback.total_score ?? 0) / feedback.max_score) * 100)
      : 0;

  const criteria =
    feedback.final_feedback?.per_criteria_breakdown ?? [];
  const citations = feedback.final_feedback?.citations ?? [];

  return (
    <AppShell activeHref="/feedback" title="Feedback" userRole="student">
      <Link
        className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        href="/feedback"
      >
        <ArrowLeftIcon className="size-4" />
        Back to feedback
      </Link>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        {/* Main column */}
        <div className="space-y-6">
          <EncouragementHeader scorePct={scorePct} />

          <div>
            <h3 className="text-sm font-medium text-muted-foreground">
              {feedback.rubric_subject ?? "Assessment"} —{" "}
              {feedback.rubric_name ?? "Feedback"}
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">
              {feedback.question}
            </p>
          </div>

          {criteria.length > 0 ? (
            <CriteriaBreakdown
              criteria={criteria}
              teacherName={feedback.teacher_name}
            />
          ) : (
            <p className="text-sm text-muted-foreground">
              Reviewed and approved by {feedback.teacher_name}
            </p>
          )}
        </div>

        {/* Right sidebar */}
        <aside className="space-y-4">
          <ProgressWidget stats={stats} />

          {citations.length > 0 ? (
            <div className="rounded-xl border border-border bg-card p-4">
              <h3 className="mb-2 text-sm font-semibold">Sources</h3>
              <div className="flex flex-wrap gap-2">
                {citations.map((c) => (
                  <CitationChip
                    citation={{ ...c, verified: true }}
                    key={`${c.source_document}-${c.page ?? ""}`}
                  />
                ))}
              </div>
            </div>
          ) : null}

          {materials.length > 0 ? (
            <div className="rounded-xl border border-border bg-card p-4">
              <h3 className="mb-2 text-sm font-semibold">
                Suggested materials
              </h3>
              <ul className="space-y-2">
                {materials.map((m) => (
                  <li key={m.id}>
                    <Link
                      className="text-sm text-primary hover:underline"
                      href="/materials"
                    >
                      {m.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <Button asChild className="w-full" variant="outline">
            <Link href="/chat">
              <MessageCircleQuestionIcon className="size-4" />
              Ask AI about this topic
            </Link>
          </Button>
        </aside>
      </div>
    </AppShell>
  );
}
