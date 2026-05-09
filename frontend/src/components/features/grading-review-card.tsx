"use client";

import { useMemo, useState } from "react";

import { CitationChip } from "@/components/features/citation-chip";
import { ConfidenceBadge } from "@/components/features/confidence-badge";
import { StatusBadge } from "@/components/features/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type {
  CitationItem,
  GradingCriterionFeedback,
  GradingFeedback,
  GradingSessionItem,
} from "@/lib/api-client";

function criterionKey(criterion: GradingCriterionFeedback) {
  return [
    criterion.criterion,
    criterion.score,
    criterion.max_score,
    criterion.feedback,
  ].join("|");
}

function citationKey(citation: CitationItem) {
  return [
    citation.source_document,
    citation.page ?? "",
    citation.section ?? "",
    citation.text ?? "",
  ].join("|");
}

export function GradingReviewCard({
  session,
  onEdit,
}: {
  session: GradingSessionItem;
  onEdit?: (feedback: GradingFeedback) => void;
}) {
  const feedback = session.final_feedback ?? session.ai_feedback;
  const [editing, setEditing] = useState(false);
  const [feedbackText, setFeedbackText] = useState(
    feedback?.feedback_text ?? "",
  );
  const criteria = useMemo(
    () => feedback?.per_criteria_breakdown ?? [],
    [feedback],
  );

  const saveEdit = () => {
    if (!feedback) return;
    onEdit?.({ ...feedback, feedback_text: feedbackText });
    setEditing(false);
  };

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Student answer</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <p className="text-xs font-medium uppercase text-muted-foreground">
              Question
            </p>
            <p className="mt-1 whitespace-pre-wrap text-sm leading-6">
              {session.question}
            </p>
          </div>
          <div>
            <p className="text-xs font-medium uppercase text-muted-foreground">
              Response
            </p>
            <p className="mt-1 whitespace-pre-wrap text-sm leading-6">
              {session.student_answer}
            </p>
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle>AI feedback</CardTitle>
            <div className="flex flex-wrap gap-2">
              <StatusBadge status={session.status} />
              {session.confidence && (
                <ConfidenceBadge
                  level={session.confidence}
                  percentage={session.confidence_score}
                />
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="rounded-2xl bg-muted/50 p-3">
            <div className="flex items-center justify-between text-sm font-medium">
              <span>Total</span>
              <span>
                {session.total_score ?? feedback?.total_score ?? "—"} /{" "}
                {session.max_score ?? feedback?.max_score ?? "—"}
              </span>
            </div>
          </div>
          <div className="space-y-3">
            {criteria.map((criterion) => {
              const ratio = criterion.max_score
                ? criterion.score / criterion.max_score
                : 0;
              const bar =
                ratio >= 0.8
                  ? "bg-emerald-500"
                  : ratio >= 0.5
                    ? "bg-amber-500"
                    : "bg-red-500";
              return (
                <div
                  key={criterionKey(criterion)}
                  className="rounded-2xl border p-3"
                >
                  <div className="flex items-center justify-between gap-3 text-sm font-medium">
                    <span>{criterion.criterion}</span>
                    <span>
                      {criterion.score} / {criterion.max_score}
                    </span>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
                    <div
                      className={bar}
                      style={{
                        width: `${Math.min(100, ratio * 100)}%`,
                        height: "100%",
                      }}
                    />
                  </div>
                  <p className="mt-2 text-sm text-muted-foreground">
                    {criterion.feedback}
                  </p>
                  {criterion.citations?.length ? (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {criterion.citations.map((citation) => (
                        <CitationChip
                          key={citationKey(citation)}
                          citation={citation}
                        />
                      ))}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
          {editing ? (
            <div className="space-y-2">
              <textarea
                className="min-h-28 w-full rounded-lg border border-input bg-transparent p-3 text-sm"
                value={feedbackText}
                onChange={(e) => setFeedbackText(e.target.value)}
              />
              <Button type="button" onClick={saveEdit}>
                Save edits
              </Button>
            </div>
          ) : (
            <div className="space-y-2">
              <p className="whitespace-pre-wrap text-sm leading-6">
                {feedback?.feedback_text ?? "No feedback text available."}
              </p>
              {onEdit && session.status === "pending_review" ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEditing(true)}
                >
                  Edit feedback
                </Button>
              ) : null}
            </div>
          )}
          {feedback?.citations?.length ? (
            <div className="flex flex-wrap gap-2 border-t pt-3">
              {feedback.citations.map((citation) => (
                <CitationChip key={citationKey(citation)} citation={citation} />
              ))}
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
