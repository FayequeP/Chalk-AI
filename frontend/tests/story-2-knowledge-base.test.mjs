import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

async function read(path) {
  return readFile(new URL(`../${path}`, import.meta.url), "utf8");
}

test("knowledge page exposes epic 2 filters, paging, and upload anchor", async () => {
  const source = await read("src/app/knowledge/page.tsx");

  for (const snippet of [
    "uploadedAfter",
    "chapter",
    "Load more",
    "#upload",
    "uploaded_after",
    "subject",
  ]) {
    assert.ok(
      source.includes(snippet),
      `${snippet} should be present in the knowledge page`,
    );
  }
});

test("document cards and KB card surface page counts and tags", async () => {
  const card = await read("src/components/features/document-card.tsx");
  const kbCard = await read("src/components/features/dashboard/kb-card.tsx");

  assert.match(card, /page_count/);
  assert.match(card, /pages/);
  assert.match(kbCard, /page_count/);
  assert.match(kbCard, /Badge/);
  assert.match(kbCard, /#upload/);
});

test("api client supports epic 2 document filters and page count fields", async () => {
  const source = await read("src/lib/api-client.ts");

  for (const snippet of [
    "page_count",
    "chapter",
    "uploaded_after",
    "getDocuments",
    "getDocumentStats",
    "storage_path",
  ]) {
    assert.ok(
      source.includes(snippet),
      `${snippet} should be present in the API client`,
    );
  }

  assert.ok(
    !source.includes("s3_key"),
    "S3 response key should not be used for MVP local storage",
  );
});
