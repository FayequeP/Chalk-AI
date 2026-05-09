import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

async function read(path) {
  return readFile(new URL(`../${path}`, import.meta.url), "utf8");
}

test("api client covers epic 4 content contracts", async () => {
  const source = await read("src/lib/api-client.ts");

  for (const snippet of [
    "generateContent",
    "saveContent",
    "listSavedContent",
    "shareContent",
    "exportContentPdf",
    "getStudentMaterials",
    "getStudentMaterial",
    "exportStudentMaterialPdf",
    "/api/content/generate",
    "/api/content/save",
    "/api/student/materials",
    "share_token",
    "expires_at",
    "regenerated",
    "limit?: number",
    "offset?: number",
  ]) {
    assert.ok(
      source.includes(snippet),
      `${snippet} should be present in API client`,
    );
  }
});

test("create page supports generation, edit, save, export, and explicit share", async () => {
  const source = await read("src/app/create/page.tsx");
  const utils = await read("src/lib/content-utils.ts");

  for (const snippet of [
    "ContentEditor",
    "ShareDialog",
    'getDocuments({ status: "complete"',
    "generateContent({",
    "saveContent({",
    "exportContentPdf(content, answerKeyVisible)",
    "shareContent(savedItem.id)",
    "disabled={!content || !savedItem || sharing}",
    "Save to Library before sharing.",
    "Previous link expired, so a new link was generated.",
    "beforeunload",
  ]) {
    assert.ok(
      source.includes(snippet),
      `${snippet} should be present in create page`,
    );
  }
  assert.ok(utils.includes("downloadBlob"), "download helper should be shared");
  assert.ok(
    !source.includes("function downloadBlob"),
    "create page should use shared download helper",
  );
});

test("content editor supports inline edits, reorder, answer key, citations, and undo", async () => {
  const source = await read("src/components/features/content-editor.tsx");

  for (const snippet of [
    "DndContext",
    "SortableContext",
    "arrayMove",
    "answerKeyVisible",
    "CitationChip",
    "ConfidenceBadge",
    'toast.warning("Question removed"',
    'label: "Undo"',
    "contentRef",
    "currentQuestions",
    "previousId",
    "nextId",
    'status: "approved"',
    'status: "rejected"',
  ]) {
    assert.ok(
      source.includes(snippet),
      `${snippet} should be present in content editor`,
    );
  }
});

test("student materials page is read-only and supports token view plus PDF download", async () => {
  const source = await read("src/app/materials/page.tsx");

  for (const snippet of [
    "getStudentMaterials",
    "getStudentMaterial(token)",
    "exportStudentMaterialPdf(item.share_token)",
    "MaterialPreview",
    "CitationChip",
    "Download PDF",
    "View",
  ]) {
    assert.ok(
      source.includes(snippet),
      `${snippet} should be present in materials page`,
    );
  }

  for (const disallowed of ["ContentEditor", "saveContent", "shareContent("]) {
    assert.ok(
      !source.includes(disallowed),
      `${disallowed} should not be present in student materials page`,
    );
  }
  assert.ok(
    !source.includes("function downloadBlob"),
    "materials page should use shared download helper",
  );
});
