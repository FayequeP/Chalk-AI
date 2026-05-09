"use client";

import { DownloadIcon, EyeIcon, Loader2Icon } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";

import { CitationChip } from "@/components/features/citation-chip";
import { EmptyState } from "@/components/features/empty-state";
import { AppShell } from "@/components/layout/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  exportStudentMaterialPdf,
  type GeneratedContent,
  getStudentMaterial,
  getStudentMaterials,
  type SavedContentItem,
} from "@/lib/api-client";
import { citationKey, downloadBlob, OPTION_KEYS } from "@/lib/content-utils";
import { showError } from "@/lib/toast-utils";

function MaterialPreview({ content }: { content: GeneratedContent }) {
  if (content.summary) {
    return (
      <div className="space-y-4">
        <p className="whitespace-pre-line text-sm leading-6">
          {content.summary}
        </p>
        <div className="flex flex-wrap gap-2">
          {(content.citations ?? []).map((citation) => (
            <CitationChip
              citation={citation}
              key={`summary-citation-${citationKey(citation)}`}
            />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {(content.questions ?? []).map((question, index) => (
        <article
          className="rounded-xl border border-border p-4"
          key={question.id}
        >
          <h3 className="font-medium">
            {index + 1}. {question.question}
          </h3>
          {question.options ? (
            <ol className="mt-3 grid gap-2 text-sm sm:grid-cols-2" type="A">
              {question.options.map((option, optionIndex) => (
                <li
                  className="rounded-lg bg-muted/40 px-3 py-2"
                  key={`${question.id}-${OPTION_KEYS[optionIndex] ?? option}`}
                >
                  {option}
                </li>
              ))}
            </ol>
          ) : null}
          <div className="mt-3 flex flex-wrap gap-2">
            {question.citations.map((citation) => (
              <CitationChip
                citation={citation}
                key={`${question.id}-${citationKey(citation)}`}
              />
            ))}
          </div>
        </article>
      ))}
    </div>
  );
}

function MaterialsFallback() {
  return (
    <AppShell activeHref="/materials" title="Materials" userRole="student">
      <div className="flex min-h-64 items-center justify-center text-sm text-muted-foreground">
        <Loader2Icon className="mr-2 size-4 animate-spin" />
        Loading materials...
      </div>
    </AppShell>
  );
}

function MaterialsPageContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token");
  const [items, setItems] = useState<SavedContentItem[]>([]);
  const [selected, setSelected] = useState<SavedContentItem | null>(null);
  const [viewOpen, setViewOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [downloadingToken, setDownloadingToken] = useState<string | null>(null);

  const loadMaterials = useCallback(async () => {
    setLoading(true);
    try {
      const response = await getStudentMaterials();
      setItems(response.data.items);
    } catch (error) {
      showError(
        error instanceof Error ? error.message : "Failed to load materials",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMaterials();
  }, [loadMaterials]);

  useEffect(() => {
    const loadSharedToken = async () => {
      if (!token) return;
      try {
        const response = await getStudentMaterial(token);
        setSelected(response.data);
        setViewOpen(true);
      } catch (error) {
        showError(
          error instanceof Error
            ? error.message
            : "This content is no longer available.",
        );
      }
    };
    void loadSharedToken();
  }, [token]);

  const download = async (item: SavedContentItem) => {
    if (!item.share_token) return;
    setDownloadingToken(item.share_token);
    try {
      const blob = await exportStudentMaterialPdf(item.share_token);
      downloadBlob(blob, "chalk-ai-material.pdf");
    } catch (error) {
      showError(error instanceof Error ? error.message : "Download failed");
    } finally {
      setDownloadingToken(null);
    }
  };

  return (
    <AppShell activeHref="/materials" title="Materials" userRole="student">
      {loading ? (
        <div className="flex min-h-64 items-center justify-center text-sm text-muted-foreground">
          <Loader2Icon className="mr-2 size-4 animate-spin" />
          Loading materials...
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          action={{ href: "/dashboard", label: "Return home" }}
          description="No materials shared yet. Check back soon!"
          heading="No materials shared yet"
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {items.map((item) => (
            <article
              className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 shadow-sm"
              key={item.id}
            >
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <h2 className="truncate text-base font-semibold">
                    {item.title}
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    Shared{" "}
                    {item.shared_at
                      ? new Date(item.shared_at).toLocaleDateString()
                      : "recently"}
                  </p>
                </div>
                <Badge variant="outline">{item.content_type}</Badge>
              </div>
              <p className="line-clamp-3 text-sm text-muted-foreground">
                {item.content.summary ??
                  `${item.content.questions?.length ?? 0} question material`}
              </p>
              <div className="mt-auto flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setSelected(item);
                    setViewOpen(true);
                  }}
                >
                  <EyeIcon className="size-4" />
                  View
                </Button>
                <Button
                  type="button"
                  onClick={() => void download(item)}
                  disabled={downloadingToken === item.share_token}
                >
                  <DownloadIcon className="size-4" />
                  {downloadingToken === item.share_token
                    ? "Downloading..."
                    : "Download PDF"}
                </Button>
              </div>
            </article>
          ))}
        </div>
      )}
      <Dialog open={viewOpen} onOpenChange={setViewOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>{selected?.title ?? "Shared material"}</DialogTitle>
            <DialogDescription>
              {selected?.expires_at
                ? `Available until ${new Date(selected.expires_at).toLocaleString()}`
                : "Teacher-shared classroom material"}
            </DialogDescription>
          </DialogHeader>
          {selected ? <MaterialPreview content={selected.content} /> : null}
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}

export default function MaterialsPage() {
  return (
    <Suspense fallback={<MaterialsFallback />}>
      <MaterialsPageContent />
    </Suspense>
  );
}
