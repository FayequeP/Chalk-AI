"use client";

import { ArrowLeftIcon, Loader2Icon, PlusIcon, SearchIcon } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import {
  RubricBuilder,
  type RubricFormPayload,
} from "@/components/features/rubric-builder";
import { RubricCard } from "@/components/features/rubric-card";
import { AppShell } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  createRubric,
  deleteRubric,
  duplicateRubric,
  getRubrics,
  type RubricItem,
  updateRubric,
} from "@/lib/api-client";
import { showError, showSuccess } from "@/lib/toast-utils";

export default function RubricsPage() {
  const [rubrics, setRubrics] = useState<RubricItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<RubricItem | null>(null);
  const [deleting, setDeleting] = useState<RubricItem | null>(null);
  const [open, setOpen] = useState(false);

  const fetchRubrics = useCallback(async () => {
    setLoading(true);
    try {
      const response = await getRubrics({ search, limit: 100 });
      setRubrics(response.data.items);
    } catch (error) {
      showError(
        error instanceof Error ? error.message : "Failed to load rubrics",
      );
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    void fetchRubrics();
  }, [fetchRubrics]);

  const handleSubmit = async (payload: RubricFormPayload) => {
    setSaving(true);
    try {
      if (editing && !editing.is_template) {
        await updateRubric(editing.id, payload);
        showSuccess("Rubric updated.");
      } else {
        await createRubric(payload);
        showSuccess("Rubric saved.");
      }
      setOpen(false);
      setEditing(null);
      await fetchRubrics();
    } catch (error) {
      showError(
        error instanceof Error ? error.message : "Failed to save rubric",
      );
    } finally {
      setSaving(false);
    }
  };

  const templates = rubrics.filter((rubric) => rubric.is_template);
  const custom = rubrics.filter((rubric) => !rubric.is_template);

  const confirmDelete = async () => {
    if (!deleting) return;
    await deleteRubric(deleting.id);
    showSuccess("Rubric deleted.");
    setDeleting(null);
    await fetchRubrics();
  };

  return (
    <AppShell activeHref="/grading" title="Rubrics" userRole="teacher">
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="space-y-2">
            <Button asChild variant="outline">
              <Link href="/grading">
                <ArrowLeftIcon className="size-4" /> Back to grading
              </Link>
            </Button>
            <h1 className="text-2xl font-semibold">Rubric library</h1>
            <p className="text-sm text-muted-foreground">
              Create, edit, duplicate, and reuse custom grading rubrics.
            </p>
          </div>
          <Button
            onClick={() => {
              setEditing(null);
              setOpen(true);
            }}
          >
            <PlusIcon className="size-4" /> Create Rubric
          </Button>
        </div>
        <div className="relative max-w-xl">
          <SearchIcon className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Search by name or subject"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        {loading ? (
          <div className="flex justify-center py-12">
            <Loader2Icon className="size-8 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <div className="space-y-8">
            <section className="space-y-3">
              <h2 className="font-medium">Start from a template</h2>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {templates.map((rubric) => (
                  <RubricCard
                    key={rubric.id}
                    rubric={rubric}
                    onEdit={(item) => {
                      setEditing(item);
                      setOpen(true);
                    }}
                    onDuplicate={async (id) => {
                      await duplicateRubric(id);
                      showSuccess("Template duplicated.");
                      await fetchRubrics();
                    }}
                    onDelete={() => undefined}
                  />
                ))}
              </div>
            </section>
            <section className="space-y-3">
              <h2 className="font-medium">Your rubrics</h2>
              {custom.length === 0 ? (
                <p className="rounded-3xl border bg-card p-6 text-sm text-muted-foreground">
                  No custom rubrics yet.
                </p>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {custom.map((rubric) => (
                    <RubricCard
                      key={rubric.id}
                      rubric={rubric}
                      onEdit={(item) => {
                        setEditing(item);
                        setOpen(true);
                      }}
                      onDuplicate={async (id) => {
                        await duplicateRubric(id);
                        showSuccess("Rubric duplicated.");
                        await fetchRubrics();
                      }}
                      onDelete={async (id) => {
                        setDeleting(
                          rubrics.find((rubric) => rubric.id === id) ?? null,
                        );
                      }}
                    />
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>
              {editing ? "Edit rubric" : "Create rubric"}
            </DialogTitle>
          </DialogHeader>
          <RubricBuilder
            initialRubric={editing}
            onSubmit={handleSubmit}
            saving={saving}
          />
        </DialogContent>
      </Dialog>
      <Dialog
        open={!!deleting}
        onOpenChange={(nextOpen) => !nextOpen && setDeleting(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete rubric?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Delete {deleting?.name}? This removes it from future grading.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleting(null)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={confirmDelete}>
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
