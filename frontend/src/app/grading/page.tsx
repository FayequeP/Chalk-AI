"use client";

import {
  ChevronRightIcon,
  ClipboardCheckIcon,
  PenLineIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { AppShell } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  getRubrics,
  type RubricItem,
  submitGrading,
  submitGradingUpload,
} from "@/lib/api-client";
import { showError } from "@/lib/toast-utils";

export default function GradingPage() {
  const router = useRouter();
  const [rubrics, setRubrics] = useState<RubricItem[]>([]);
  const [loadingRubrics, setLoadingRubrics] = useState(true);
  const [startOpen, setStartOpen] = useState(false);
  const [rubricId, setRubricId] = useState("");
  const [question, setQuestion] = useState("");
  const [studentAnswer, setStudentAnswer] = useState("");
  const [studentAnswerFile, setStudentAnswerFile] = useState<File | null>(null);
  const [gradingMode, setGradingMode] = useState<"upload" | "qa">("upload");
  const [submitting, setSubmitting] = useState(false);

  const fetchRubrics = useCallback(async () => {
    setLoadingRubrics(true);
    try {
      const response = await getRubrics({ limit: 100 });
      setRubrics(response.data.items);
      setRubricId((current) => current || response.data.items[0]?.id || "");
    } catch (error) {
      showError(
        error instanceof Error ? error.message : "Failed to load rubrics",
      );
    } finally {
      setLoadingRubrics(false);
    }
  }, []);

  useEffect(() => {
    void fetchRubrics();
  }, [fetchRubrics]);

  const handleStartGrading = async (
    event: React.FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();
    setSubmitting(true);
    try {
      const response =
        gradingMode === "upload" && studentAnswerFile
          ? await submitGradingUpload({
              rubric_id: rubricId,
              question,
              file: studentAnswerFile,
            })
          : await submitGrading({
              rubric_id: rubricId,
              question,
              student_answer: studentAnswer,
            });
      router.push(`/grading/review/${response.data.id}`);
    } catch (error) {
      showError(
        error instanceof Error ? error.message : "Failed to start grading",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell activeHref="/grading" title="Grade & Review" userRole="teacher">
      <div className="grid gap-4 lg:grid-cols-2">
        {/* Rubric Builder */}
        <Link
          href="/grading/rubrics"
          className="flex items-center gap-4 rounded-xl border border-border bg-card p-6 shadow-sm transition-colors hover:border-primary/30"
        >
          <div className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-primary/10">
            <PenLineIcon className="size-6 text-primary" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[15px] font-semibold text-foreground">
              Rubric Builder
            </div>
            <div className="mt-0.5 text-sm text-muted-foreground">
              Create, edit, duplicate, and reuse rubric templates before AI
              grading.
            </div>
          </div>
          <ChevronRightIcon className="size-5 shrink-0 text-muted-foreground/50" />
        </Link>

        {/* Start Grading */}
        <button
          type="button"
          className="flex items-center gap-4 rounded-xl border border-border bg-card p-6 text-left shadow-sm transition-colors hover:border-primary/30"
          onClick={() => setStartOpen(true)}
        >
          <div className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-emerald-50">
            <ClipboardCheckIcon className="size-6 text-emerald-500" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[15px] font-semibold text-foreground">
              Start Grading
            </div>
            <div className="mt-0.5 text-sm text-muted-foreground">
              Select a rubric and begin AI-assisted grading of student papers.
            </div>
          </div>
          <ChevronRightIcon className="size-5 shrink-0 text-muted-foreground/50" />
        </button>
      </div>
      <Dialog open={startOpen} onOpenChange={setStartOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Start grading</DialogTitle>
          </DialogHeader>
          <form className="space-y-4" onSubmit={handleStartGrading}>
            <div className="space-y-1.5">
              <Label htmlFor="grading-rubric">Rubric</Label>
              <select
                id="grading-rubric"
                className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm"
                value={rubricId}
                onChange={(event) => setRubricId(event.target.value)}
                disabled={loadingRubrics || rubrics.length === 0}
              >
                {loadingRubrics ? (
                  <option value="">Loading rubrics...</option>
                ) : (
                  rubrics.map((rubric) => (
                    <option key={rubric.id} value={rubric.id}>
                      {rubric.name}
                    </option>
                  ))
                )}
              </select>
            </div>
            <Tabs
              value={gradingMode}
              onValueChange={(value) =>
                setGradingMode(value as "upload" | "qa")
              }
            >
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="upload">Upload</TabsTrigger>
                <TabsTrigger value="qa">Question & answer</TabsTrigger>
              </TabsList>
              <TabsContent value="upload" className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="grading-upload-question">Question</Label>
                  <textarea
                    id="grading-upload-question"
                    className="min-h-24 w-full rounded-lg border border-input bg-transparent px-2.5 py-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                    value={question}
                    onChange={(event) => setQuestion(event.target.value)}
                    required={gradingMode === "upload"}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="grading-answer-file">
                    Upload answer document
                  </Label>
                  <div
                    role="presentation"
                    className="rounded-xl border border-dashed border-input bg-muted/20 p-4 text-center"
                    onDragOver={(event) => event.preventDefault()}
                    onDrop={(event) => {
                      event.preventDefault();
                      setStudentAnswerFile(
                        event.dataTransfer.files?.[0] ?? null,
                      );
                    }}
                  >
                    <input
                      id="grading-answer-file"
                      type="file"
                      accept=".pdf,.docx,.txt,.jpg,.jpeg,.png,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,image/jpeg,image/png"
                      className="w-full text-sm"
                      onChange={(event) =>
                        setStudentAnswerFile(event.target.files?.[0] ?? null)
                      }
                    />
                    <p className="mt-2 text-xs text-muted-foreground">
                      Drag a PDF, DOCX, TXT, JPEG, or PNG here, or choose a
                      file.
                    </p>
                    {studentAnswerFile ? (
                      <p className="mt-2 text-xs font-medium text-foreground">
                        Selected: {studentAnswerFile.name}
                      </p>
                    ) : null}
                  </div>
                </div>
              </TabsContent>
              <TabsContent value="qa" className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="grading-question">Question</Label>
                  <textarea
                    id="grading-question"
                    className="min-h-24 w-full rounded-lg border border-input bg-transparent px-2.5 py-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                    value={question}
                    onChange={(event) => setQuestion(event.target.value)}
                    required={gradingMode === "qa"}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="grading-answer">Student answer</Label>
                  <textarea
                    id="grading-answer"
                    className="min-h-32 w-full rounded-lg border border-input bg-transparent px-2.5 py-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                    value={studentAnswer}
                    onChange={(event) => setStudentAnswer(event.target.value)}
                    required={gradingMode === "qa"}
                  />
                </div>
              </TabsContent>
            </Tabs>
            <DialogFooter>
              <Button
                type="submit"
                disabled={
                  submitting ||
                  !rubricId ||
                  !question.trim() ||
                  (gradingMode === "upload" && !studentAnswerFile) ||
                  (gradingMode === "qa" && !studentAnswer.trim())
                }
              >
                {submitting ? "Starting..." : "Start grading"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
