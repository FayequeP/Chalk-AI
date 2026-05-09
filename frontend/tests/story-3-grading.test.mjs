import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

async function read(path) {
  return readFile(new URL(`../${path}`, import.meta.url), "utf8");
}

test("grading review supports guarded approval and reject regeneration", async () => {
  const gradingPage = await read("src/app/grading/page.tsx");
  const source = await read("src/app/grading/review/[id]/page.tsx");
  const timer = await read(
    "src/components/features/anti-rubber-stamp-timer.tsx",
  );
  const citation = await read("src/components/features/citation-chip.tsx");
  const confidence = await read("src/components/features/confidence-badge.tsx");
  const ocr = await read("src/components/features/ocr-review-queue.tsx");

  assert.equal(
    gradingPage.match(/href="\/grading\/rubrics"/g)?.length,
    1,
    "only the rubric builder card should link to rubric library",
  );
  for (const snippet of [
    "setStartOpen(true)",
    "submitGrading({",
    "submitGradingUpload({",
    "TabsTrigger",
    'value="upload"',
    'value="qa"',
    "onDrop=",
    "grading-answer-file",
    "student_answer: studentAnswer",
    "router.push(`/grading/review/",
    "response.data.id",
    "Start grading",
  ]) {
    assert.ok(
      gradingPage.includes(snippet),
      `${snippet} should be present in grading page`,
    );
  }

  for (const snippet of [
    "use(params)",
    "AntiRubberStampTimer",
    "OcrReviewQueue",
    "ocrResolved",
    "rejectGrade(id, rejectNotes)",
    "setSession(response.data)",
    "Draft saved.",
    "Mark reviewed",
    "Regenerating...",
    "disabled={!ready || !ocrResolved}",
  ]) {
    assert.ok(
      source.includes(snippet),
      `${snippet} should be present in review page`,
    );
  }

  for (const snippet of [
    "REVIEW_FOCUS",
    "prefers-reduced-motion: reduce",
    'addEventListener("scroll"',
    'addEventListener("pointerdown"',
    'addEventListener("keydown"',
    "onReadyRef",
  ]) {
    assert.ok(timer.includes(snippet), `${snippet} should be present in timer`);
  }

  for (const snippet of [
    "title={citation.text",
    "Loading source...",
    "Source passage unavailable.",
    "<Sheet open={open}",
    "citation.verified ?",
  ]) {
    assert.ok(
      citation.includes(snippet),
      `${snippet} should be present in citation chip`,
    );
  }

  for (const snippet of ["high", "medium", "low", "TooltipContent"]) {
    assert.ok(
      confidence.includes(snippet),
      `${snippet} should be present in confidence badge`,
    );
  }

  for (const snippet of [
    'event.key === "Enter"',
    'event.key.toLowerCase() === "e"',
    'tag === "INPUT" || tag === "TEXTAREA"',
    "pending.length",
  ]) {
    assert.ok(
      ocr.includes(snippet),
      `${snippet} should be present in OCR review queue`,
    );
  }
});

test("history page requests paginated grading history", async () => {
  const source = await read("src/app/history/page.tsx");

  for (const snippet of [
    "PAGE_SIZE",
    "offset: page * PAGE_SIZE",
    "response.data.total",
    "setPage(0)",
    "getGradingAudit",
    "<AuditTrail",
    "Previous",
    "Next",
  ]) {
    assert.ok(
      source.includes(snippet),
      `${snippet} should be present in history page`,
    );
  }
});

test("rubric UI exposes format hints, delete confirmation, and last used metadata", async () => {
  const builder = await read("src/components/features/rubric-builder.tsx");
  const card = await read("src/components/features/rubric-card.tsx");
  const page = await read("src/app/grading/rubrics/page.tsx");
  const api = await read("src/lib/api-client.ts");

  for (const snippet of [
    "FORMAT_HINTS",
    "MARKS_LABELS",
    "LEVEL_LABELS",
    "required",
    "Add criterion",
    "Remove criterion",
    "Add level",
  ]) {
    assert.ok(
      builder.includes(snippet),
      `${snippet} should be present in rubric builder`,
    );
  }
  assert.ok(
    card.includes("last_used_at"),
    "rubric card should show last used metadata",
  );
  assert.ok(
    page.includes("Delete rubric?"),
    "rubric page should confirm deletion",
  );
  assert.ok(
    page.includes("Back to grading"),
    "rubric page should include back navigation",
  );
  assert.ok(
    api.includes("last_used_at"),
    "API client should type last used metadata",
  );
});

test("api client covers epic 3 grading, history, and OCR contracts", async () => {
  const source = await read("src/lib/api-client.ts");

  for (const snippet of [
    "submitGrading",
    "startReview",
    "approveGrade",
    "editGrade",
    "submitGradingUpload",
    "FormData",
    "rejectGrade",
    "getGradingHistory",
    "getGradingAudit",
    "getOcrReview",
    "getOcrStatus",
    "acceptOcrReview",
    "correctOcrReview",
    "limit?: number",
    "offset?: number",
  ]) {
    assert.ok(
      source.includes(snippet),
      `${snippet} should be present in API client`,
    );
  }
});
