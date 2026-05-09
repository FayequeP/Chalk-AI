"use client";

import {
  DownloadIcon,
  FileTextIcon,
  Loader2Icon,
  SaveIcon,
  Share2Icon,
  SparklesIcon,
} from "lucide-react";
import type { FormEvent } from "react";
import { useCallback, useEffect, useMemo, useState } from "react";

import { ContentEditor } from "@/components/features/content-editor";
import { ShareDialog } from "@/components/features/share-dialog";
import { AppShell } from "@/components/layout/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  type DocumentItem,
  exportContentPdf,
  type GeneratedContent,
  generateContent,
  getDocument,
  getDocuments,
  type SavedContentItem,
  saveContent,
  shareContent,
} from "@/lib/api-client";
import { downloadBlob } from "@/lib/content-utils";
import { showError, showSuccess } from "@/lib/toast-utils";

const COUNTS = [5, 10, 15, 20];
const CONTENT_TYPES = [
  ["mcq", "MCQ"],
  ["short_answer", "Short Answer"],
  ["long_answer", "Long Answer"],
  ["summary", "Summary"],
] as const;
const DIFFICULTIES = ["Easy", "Medium", "Hard"] as const;

export default function CreatePage() {
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [sourceDocs, setSourceDocs] = useState<string[]>([]);
  const [sourcePreview, setSourcePreview] = useState("");
  const [contentType, setContentType] =
    useState<(typeof CONTENT_TYPES)[number][0]>("mcq");
  const [count, setCount] = useState(5);
  const [difficulty, setDifficulty] =
    useState<(typeof DIFFICULTIES)[number]>("Medium");
  const [content, setContent] = useState<GeneratedContent | null>(null);
  const [savedItem, setSavedItem] = useState<SavedContentItem | null>(null);
  const [answerKeyVisible, setAnswerKeyVisible] = useState(false);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [dirty, setDirty] = useState(false);

  const selectedDocumentNames = useMemo(
    () =>
      documents
        .filter((document) => sourceDocs.includes(document.id))
        .map((document) => document.filename),
    [documents, sourceDocs],
  );

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const response = await getDocuments({ status: "complete", limit: 100 });
        setDocuments(response.data.items);
        setSourceDocs((current) => {
          if (current.length || !response.data.items[0]?.id) {
            return current;
          }
          return [response.data.items[0].id];
        });
      } catch (error) {
        showError(
          error instanceof Error ? error.message : "Failed to load documents",
        );
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, []);

  useEffect(() => {
    const loadPreview = async () => {
      if (!sourceDocs[0]) {
        setSourcePreview("");
        return;
      }
      try {
        const response = await getDocument(sourceDocs[0]);
        setSourcePreview(
          (response.data.chunks ?? [])
            .slice(0, 3)
            .map((chunk) => chunk.text)
            .join("\n\n"),
        );
      } catch {
        setSourcePreview("Source preview unavailable.");
      }
    };
    void loadPreview();
  }, [sourceDocs]);

  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  const handleGenerate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setGenerating(true);
    setSavedItem(null);
    try {
      const response = await generateContent({
        content_type: contentType,
        source_docs: sourceDocs,
        count,
        difficulty,
      });
      setContent(response.data);
      setDirty(true);
      showSuccess("Content generated", {
        description: "Review citations before saving.",
      });
    } catch (error) {
      showError(error instanceof Error ? error.message : "Generation failed");
    } finally {
      setGenerating(false);
    }
  };

  const handleSave = useCallback(async () => {
    if (!content) return;
    setSaving(true);
    try {
      const response = await saveContent({
        content_type: content.content_type,
        content,
      });
      setSavedItem(response.data);
      setDirty(false);
      showSuccess("Saved to Library");
    } catch (error) {
      showError(error instanceof Error ? error.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }, [content]);

  const handleExport = useCallback(async () => {
    if (!content) return;
    setExporting(true);
    try {
      const blob = await exportContentPdf(content, answerKeyVisible);
      downloadBlob(blob, "chalk-ai-content.pdf");
    } catch (error) {
      showError(error instanceof Error ? error.message : "Export failed");
    } finally {
      setExporting(false);
    }
  }, [answerKeyVisible, content]);

  const handleShare = useCallback(async () => {
    if (!savedItem) {
      showError("Save to Library before sharing.");
      return;
    }
    setSharing(true);
    try {
      const response = await shareContent(savedItem.id);
      setSavedItem(response.data);
      setDirty(false);
      setShareOpen(true);
      showSuccess("Share link ready", {
        description: response.data.regenerated
          ? "Previous link expired, so a new link was generated."
          : "Copy it from the share dialog.",
      });
    } catch (error) {
      showError(error instanceof Error ? error.message : "Share failed");
    } finally {
      setSharing(false);
    }
  }, [savedItem]);

  const configPanel = (
    <form
      className="space-y-4 rounded-xl border border-border bg-card p-5 shadow-sm"
      onSubmit={handleGenerate}
    >
      <div>
        <h2 className="flex items-center gap-2 text-[15px] font-semibold">
          <SparklesIcon className="size-4 text-primary" />
          Create Quiz/Questions
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Select uploaded KB material, choose type, then generate cited content.
        </p>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="source-docs">Source document(s)</Label>
        <select
          id="source-docs"
          className="min-h-28 w-full rounded-lg border border-input bg-transparent px-3 py-2 text-sm"
          multiple
          value={sourceDocs}
          onChange={(event) =>
            setSourceDocs(
              Array.from(event.target.selectedOptions).map(
                (option) => option.value,
              ),
            )
          }
        >
          {documents.map((document) => (
            <option key={document.id} value={document.id}>
              {document.filename}
            </option>
          ))}
        </select>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor="content-type">Content type</Label>
          <select
            id="content-type"
            className="h-9 w-full rounded-lg border border-input bg-transparent px-3 text-sm"
            value={contentType}
            onChange={(event) =>
              setContentType(event.target.value as typeof contentType)
            }
          >
            {CONTENT_TYPES.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="count">Count</Label>
          <select
            id="count"
            className="h-9 w-full rounded-lg border border-input bg-transparent px-3 text-sm"
            disabled={contentType === "summary"}
            value={count}
            onChange={(event) => setCount(Number(event.target.value))}
          >
            {COUNTS.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="difficulty">Difficulty</Label>
          <select
            id="difficulty"
            className="h-9 w-full rounded-lg border border-input bg-transparent px-3 text-sm"
            value={difficulty}
            onChange={(event) =>
              setDifficulty(event.target.value as typeof difficulty)
            }
          >
            {DIFFICULTIES.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="rounded-lg border border-border bg-muted/30 p-3">
        <div className="mb-2 flex items-center gap-2 text-sm font-medium">
          <FileTextIcon className="size-4" />
          Source Preview
        </div>
        <p className="line-clamp-6 whitespace-pre-line text-sm leading-6 text-muted-foreground">
          {sourcePreview ||
            "Choose a processed document to preview source material."}
        </p>
      </div>
      <Button
        type="submit"
        disabled={loading || generating || sourceDocs.length === 0}
      >
        {generating ? (
          <Loader2Icon className="size-4 animate-spin" />
        ) : (
          <SparklesIcon className="size-4" />
        )}
        {generating ? "Generating..." : "Generate"}
      </Button>
    </form>
  );

  const previewPanel = (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-card p-4 shadow-sm">
        <div className="min-w-0 flex-1">
          <h2 className="text-[15px] font-semibold">
            {content?.title ?? "Live Preview"}
          </h2>
          <p className="text-sm text-muted-foreground">
            {selectedDocumentNames.join(", ") || "No source selected"}
          </p>
        </div>
        {content ? (
          <Badge variant="outline">{content.content_type}</Badge>
        ) : null}
        <Button
          type="button"
          variant={answerKeyVisible ? "default" : "outline"}
          onClick={() => setAnswerKeyVisible((value) => !value)}
        >
          Answer Key
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={!content || exporting}
          onClick={handleExport}
        >
          <DownloadIcon className="size-4" />
          {exporting ? "Exporting..." : "Export PDF"}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={!content || saving}
          onClick={handleSave}
        >
          <SaveIcon className="size-4" />
          {saving ? "Saving..." : "Save to Library"}
        </Button>
        <Button
          type="button"
          disabled={!content || !savedItem || sharing}
          onClick={() => void handleShare()}
        >
          <Share2Icon className="size-4" />
          {sharing ? "Sharing..." : "Share with Students"}
        </Button>
      </div>
      <ContentEditor
        answerKeyVisible={answerKeyVisible}
        content={content}
        onChange={(nextContent) => {
          setContent(nextContent);
          setDirty(true);
          setSavedItem(null);
        }}
      />
    </section>
  );

  return (
    <AppShell activeHref="/create" title="Create" userRole="teacher">
      <div className="hidden gap-5 lg:grid lg:grid-cols-[minmax(18rem,24rem)_minmax(0,1fr)]">
        {configPanel}
        {previewPanel}
      </div>
      <Tabs className="lg:hidden" defaultValue="config">
        <TabsList className="mb-3 w-full">
          <TabsTrigger value="config">Configure</TabsTrigger>
          <TabsTrigger value="preview">Preview</TabsTrigger>
        </TabsList>
        <TabsContent value="config">{configPanel}</TabsContent>
        <TabsContent value="preview">{previewPanel}</TabsContent>
      </Tabs>
      <ShareDialog
        item={savedItem}
        open={shareOpen}
        onOpenChange={setShareOpen}
      />
    </AppShell>
  );
}
