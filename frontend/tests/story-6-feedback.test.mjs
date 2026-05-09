import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

async function read(path) {
  return readFile(new URL(`../${path}`, import.meta.url), "utf8");
}

test("api client covers epic 6 student feedback contracts", async () => {
  const source = await read("src/lib/api-client.ts");

  for (const snippet of [
    "StudentFeedbackItem",
    "FeedbackStats",
    "StudentDashboardData",
    "getStudentFeedback",
    "getStudentFeedbackDetail",
    "getStudentFeedbackStats",
    "getStudentDashboard",
    "/api/student/feedback",
    "/api/student/dashboard",
    "this_test_pct",
    "class_avg_pct",
    "personal_best_pct",
    "teacher_name",
    "recent_feedback",
    "recommended_materials",
  ]) {
    assert.ok(
      source.includes(snippet),
      `${snippet} should be present in API client`,
    );
  }
});

test("feedback list page fetches data and renders cards", async () => {
  const source = await read("src/app/feedback/page.tsx");

  for (const snippet of [
    "getStudentFeedback",
    "StudentFeedbackItem",
    "/feedback/",
    "No feedback yet",
    "EmptyState",
  ]) {
    assert.ok(
      source.includes(snippet),
      `${snippet} should be present in feedback page`,
    );
  }
});

test("feedback detail page has encouragement header, criteria, sidebar widgets", async () => {
  const source = await read("src/app/feedback/[id]/page.tsx");

  for (const snippet of [
    "EncouragementHeader",
    "CriteriaBreakdown",
    "ProgressWidget",
    "CitationChip",
    "Ask AI about this topic",
    "getStudentFeedbackDetail",
    "getStudentFeedbackStats",
    "Suggested materials",
    "verified: true",
  ]) {
    assert.ok(
      source.includes(snippet),
      `${snippet} should be present in feedback detail page`,
    );
  }

  // Must NOT contain student-unsafe fields
  for (const disallowed of ["ai_feedback", "confidence_score"]) {
    assert.ok(
      !source.includes(disallowed),
      `${disallowed} should NOT be in student feedback detail page`,
    );
  }
});

test("encouragement header has 3 tiers and confetti with reduced motion support", async () => {
  const source = await read("src/components/features/encouragement-header.tsx");

  for (const snippet of [
    "Great work!",
    "Good progress!",
    "Keep going!",
    "canvas-confetti",
    "disableForReducedMotion",
    "prefers-reduced-motion",
  ]) {
    assert.ok(
      source.includes(snippet),
      `${snippet} should be present in encouragement header`,
    );
  }
});

test("criteria breakdown shows per-criteria rows with progress bars", async () => {
  const source = await read("src/components/features/criteria-breakdown.tsx");

  for (const snippet of [
    "GradingCriterionFeedback",
    "teacherName",
    "Reviewed and approved by",
    "bg-green-500",
    "bg-amber-500",
    "bg-red-500",
  ]) {
    assert.ok(
      source.includes(snippet),
      `${snippet} should be present in criteria breakdown`,
    );
  }
});

test("progress widget shows three stat categories", async () => {
  const source = await read("src/components/features/progress-widget.tsx");

  for (const snippet of [
    "FeedbackStats",
    "This test",
    "Class average",
    "Your best",
  ]) {
    assert.ok(
      source.includes(snippet),
      `${snippet} should be present in progress widget`,
    );
  }
});

test("student dashboard shows recent feedback, materials, and ask for help", async () => {
  const source = await read("src/app/dashboard/page.tsx");

  for (const snippet of [
    "getStudentDashboard",
    "StudentDashboardData",
    "Recent Feedback",
    "Ask for Help",
    "No feedback yet",
    "No materials shared yet",
    'href="/chat"',
    'href="/feedback"',
  ]) {
    assert.ok(
      source.includes(snippet),
      `${snippet} should be present in dashboard page`,
    );
  }
});

test("student shell routes home to dashboard and chat privacy omits DPDP line", async () => {
  const shell = await read("src/components/layout/app-shell.tsx");
  const chat = await read("src/components/features/ephemeral-chat.tsx");

  assert.ok(
    shell.includes('href: "/dashboard", label: "Home"'),
    "Student Home nav should route to dashboard",
  );
  assert.ok(
    !chat.includes("DPDP Act 2023 compliant"),
    "Chat privacy banner should not include DPDP line",
  );
});

test("materials page has correct empty state text per AC-4", async () => {
  const source = await read("src/app/materials/page.tsx");

  assert.ok(
    source.includes("No materials shared yet. Check back soon!"),
    "Materials page should have AC-4 empty state text",
  );
});
