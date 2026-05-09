import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

async function read(path) {
  return readFile(new URL(`../${path}`, import.meta.url), "utf8");
}

test("global accessibility CSS enforces 44x44 touch targets and disabled reduced motion", async () => {
  const css = await read("src/app/globals.css");

  assert.match(css, /min-height:\s*44px;/);
  assert.match(css, /min-width:\s*44px;/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(css, /animation:\s*none !important;/);
  assert.match(css, /transition:\s*none !important;/);
});

test("toast utilities provide polite success, assertive errors, inline errors, and persistent warning/error toasts", async () => {
  const source = await read("src/lib/toast-utils.ts");

  assert.match(source, /announce\(message, "polite"\)/);
  assert.match(source, /announce\(message, "assertive"\)/);
  assert.match(source, /getElementById\(options\.errorId\)/);
  assert.match(source, /setAttribute\("role", "alert"\)/);
  assert.match(source, /duration:\s*3000/);
  assert.match(source, /duration:\s*Number\.POSITIVE_INFINITY/);
});

test("API client guards non-JSON responses before parsing", async () => {
  const source = await read("src/lib/api-client.ts");

  assert.match(source, /content-type/);
  assert.match(source, /includes\("application\/json"\)/);
  assert.match(source, /Expected JSON response/);
});

test("responsive shell exposes required teacher and student navigation", async () => {
  const source = await read("src/components/layout/app-shell.tsx");

  for (const label of [
    "Dashboard",
    "Content Library",
    "Grade & Review",
    "Create",
    "History",
    "My Class",
    "Home",
    "Feedback",
    "Materials",
    "Ask for Help",
  ]) {
    assert.match(
      source,
      new RegExp(label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
    );
  }

  assert.match(source, /SheetContent/);
  assert.match(source, /StudentTabBar/);
});
