"use client";

import { Loader2Icon } from "lucide-react";
import { use, useCallback, useEffect, useState } from "react";

import { AntiRubberStampTimer } from "@/components/features/anti-rubber-stamp-timer";
import { AuditTrail } from "@/components/features/audit-trail";
import { GradingReviewCard } from "@/components/features/grading-review-card";
import { GradingStepper } from "@/components/features/grading-stepper";
import { OcrReviewQueue } from "@/components/features/ocr-review-queue";
import { AppShell } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  type AuditLogItem,
  acceptOcrReview,
  approveGrade,
  correctOcrReview,
  editGrade,
  type GradingFeedback,
  type GradingSessionItem,
  getGradingAudit,
  getGradingSession,
  getOcrReview,
  getOcrStatus,
  type OcrReviewItem,
  rejectGrade,
  startReview,
} from "@/lib/api-client";
import { showError, showSuccess } from "@/lib/toast-utils";

export default function ReviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const [session, setSession] = useState<GradingSessionItem | null>(null);
  const [audit, setAudit] = useState<AuditLogItem[]>([]);
  const [ocrItems, setOcrItems] = useState<OcrReviewItem[]>([]);
  const [ocrResolved, setOcrResolved] = useState(true);
  const [loading, setLoading] = useState(true);
  const [ready, setReady] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectNotes, setRejectNotes] = useState("");
  const [rejecting, setRejecting] = useState(false);

  const refresh = useCallback(async () => {
    const [sessionRes, auditRes, ocrRes, ocrStatus] = await Promise.all([
      getGradingSession(id),
      getGradingAudit(id),
      getOcrReview(id),
      getOcrStatus(id),
    ]);
    setSession(sessionRes.data);
    setAudit(auditRes.data.items);
    setOcrItems(ocrRes.data.items);
    setOcrResolved(ocrStatus.data.resolved);
  }, [id]);

  useEffect(() => {
    void (async () => {
      setLoading(true);
      try {
        await startReview(id);
        await refresh();
      } catch (error) {
        showError(
          error instanceof Error ? error.message : "Failed to load review",
        );
      } finally {
        setLoading(false);
      }
    })();
  }, [id, refresh]);

  const handleApprove = async () => {
    try {
      await approveGrade(id);
      showSuccess("Grade approved.");
      await refresh();
    } catch (error) {
      showError(error instanceof Error ? error.message : "Approval failed");
    }
  };

  const handleEdit = async (feedback: GradingFeedback) => {
    try {
      await editGrade(id, feedback);
      showSuccess("Draft saved.");
      await refresh();
    } catch (error) {
      showError(error instanceof Error ? error.message : "Edit failed");
    }
  };

  const handleReject = async () => {
    setRejecting(true);
    try {
      const response = await rejectGrade(id, rejectNotes);
      setSession(response.data);
      showSuccess("Grade regenerated.");
      setRejectOpen(false);
      setRejectNotes("");
      await refresh();
    } catch (error) {
      showError(error instanceof Error ? error.message : "Reject failed");
    } finally {
      setRejecting(false);
    }
  };

  if (loading || !session) {
    return (
      <AppShell activeHref="/grading" title="Review Grade" userRole="teacher">
        <div className="flex justify-center py-12">
          <Loader2Icon className="size-8 animate-spin text-muted-foreground" />
        </div>
      </AppShell>
    );
  }

  const canAct = session.status === "pending_review";

  return (
    <AppShell activeHref="/grading" title="Review Grade" userRole="teacher">
      <div className="space-y-6">
        <GradingStepper
          currentStep={5}
          warningStep={ocrResolved ? undefined : 2}
        />
        {ocrItems.length > 0 ? (
          <OcrReviewQueue
            items={ocrItems}
            onAccept={async (itemId) => {
              await acceptOcrReview(itemId);
              await refresh();
            }}
            onCorrect={async (itemId, correction) => {
              await correctOcrReview(itemId, correction);
              await refresh();
            }}
          />
        ) : null}
        <GradingReviewCard
          session={session}
          onEdit={canAct ? handleEdit : undefined}
        />
        {canAct ? (
          <div className="sticky bottom-4 flex flex-wrap items-center justify-end gap-2 rounded-3xl border bg-card/95 p-3 shadow-lg backdrop-blur">
            <Button variant="outline" onClick={() => setRejectOpen(true)}>
              Reject
            </Button>
            <Button variant="outline" onClick={() => setReady(true)}>
              Mark reviewed
            </Button>
            <Button disabled={!ready || !ocrResolved} onClick={handleApprove}>
              {ready ? (
                "Approve"
              ) : (
                <AntiRubberStampTimer onReady={() => setReady(true)} />
              )}
            </Button>
            {!ocrResolved ? (
              <span className="text-xs text-muted-foreground">
                Resolve all flagged handwriting segments before approving
              </span>
            ) : null}
          </div>
        ) : null}
        <section className="space-y-3">
          <h2 className="font-medium">Audit trail</h2>
          <AuditTrail items={audit} />
        </section>
      </div>
      <Dialog open={rejectOpen} onOpenChange={setRejectOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject grade</DialogTitle>
          </DialogHeader>
          <textarea
            className="min-h-28 rounded-lg border border-input bg-transparent p-3 text-sm"
            placeholder="Optional notes for regeneration"
            value={rejectNotes}
            onChange={(event) => setRejectNotes(event.target.value)}
          />
          <DialogFooter>
            <Button
              variant="destructive"
              onClick={handleReject}
              disabled={rejecting}
            >
              {rejecting ? "Regenerating..." : "Confirm reject"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
