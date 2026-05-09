"use client";

import { BookOpenIcon, Loader2Icon, SearchIcon } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { DocumentCard } from "@/components/features/document-card";
import { DocumentPreview } from "@/components/features/document-preview";
import { TagEditor } from "@/components/features/tag-editor";
import { UploadDropzone } from "@/components/features/upload-dropzone";
import { AppShell } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  type DocumentItem,
  getDocument,
  getDocuments,
  retryExtraction,
} from "@/lib/api-client";
import { showError, showSuccess } from "@/lib/toast-utils";

const PAGE_SIZE = 12;
const BOARDS = ["", "CBSE", "ICSE", "State Board", "IB", "IGCSE"];
const GRADES = [
  "",
  "1",
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
  "10",
  "11",
  "12",
  "Undergraduate",
  "Postgraduate",
];

export default function KnowledgePage() {
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState({
    board: "",
    subject: "",
    grade: "",
    chapter: "",
    status: "",
    uploadedAfter: "",
  });
  const [previewDoc, setPreviewDoc] = useState<DocumentItem | null>(null);
  const [previewChunks, setPreviewChunks] = useState<null | Array<{
    id: string;
    page_number: number | null;
    section_title: string | null;
    text: string;
    chunk_index: number;
  }>>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [tagDoc, setTagDoc] = useState<DocumentItem | null>(null);
  const [tagOpen, setTagOpen] = useState(false);

  const fetchDocuments = useCallback(
    async ({
      append = false,
      nextOffset = 0,
    }: {
      append?: boolean;
      nextOffset?: number;
    } = {}) => {
      append ? setLoadingMore(true) : setLoading(true);
      try {
        const params: NonNullable<Parameters<typeof getDocuments>[0]> = {
          limit: PAGE_SIZE,
          offset: nextOffset,
        };
        if (search) params.search = search;
        if (filters.board) params.board = filters.board;
        if (filters.subject) params.subject = filters.subject;
        if (filters.grade) params.grade = filters.grade;
        if (filters.chapter) params.chapter = filters.chapter;
        if (filters.status) params.status = filters.status;
        if (filters.uploadedAfter)
          params.uploaded_after = filters.uploadedAfter;

        const res = await getDocuments(params);
        const items = res.data.items;

        setDocuments((current) => (append ? [...current, ...items] : items));
        setTotal(res.data.total);
        setOffset(nextOffset + items.length);
        setHasMore(nextOffset + items.length < res.data.total);
      } catch (err: unknown) {
        showError(
          err instanceof Error ? err.message : "Failed to load documents",
        );
      } finally {
        append ? setLoadingMore(false) : setLoading(false);
      }
    },
    [search, filters],
  );

  useEffect(() => {
    setDocuments([]);
    setOffset(0);
    setHasMore(false);
    void fetchDocuments({ nextOffset: 0 });
  }, [fetchDocuments]);

  const refreshDocuments = useCallback(() => {
    setDocuments([]);
    setOffset(0);
    setHasMore(false);
    void fetchDocuments({ nextOffset: 0 });
  }, [fetchDocuments]);

  const handleLoadMore = useCallback(() => {
    if (loadingMore || !hasMore) return;
    void fetchDocuments({ append: true, nextOffset: offset });
  }, [fetchDocuments, hasMore, loadingMore, offset]);

  const handleSelect = async (id: string) => {
    const doc = documents.find((d) => d.id === id);
    if (!doc) return;
    setPreviewDoc(doc);
    setPreviewOpen(true);
    setPreviewChunks(null);
    try {
      const res = await getDocument(id);
      setPreviewChunks(res.data.chunks ?? []);
    } catch {
      showError("Failed to load document preview");
    }
  };

  const handleRetry = async (id: string) => {
    try {
      await retryExtraction(id);
      showSuccess("Extraction queued for retry.");
      refreshDocuments();
    } catch (err: unknown) {
      showError(err instanceof Error ? err.message : "Retry failed");
    }
  };

  const _handleTag = (id: string) => {
    const doc = documents.find((d) => d.id === id);
    if (doc) {
      setTagDoc(doc);
      setTagOpen(true);
    }
  };

  return (
    <AppShell
      activeHref="/knowledge"
      title="Content Library"
      userRole="teacher"
    >
      <div className="space-y-5">
        {/* Upload area */}
        <div
          id="upload"
          className="rounded-xl border border-border bg-card p-6 shadow-sm"
        >
          <h2 className="mb-3 text-[15px] font-semibold text-foreground">
            Upload Document
          </h2>
          <UploadDropzone onUploadComplete={fetchDocuments} />
        </div>

        {/* Search and filters */}
        <div className="rounded-xl border border-border bg-card p-6 shadow-sm">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="text-[15px] font-semibold text-foreground">
              Documents
            </h2>
            <a className="text-sm text-primary hover:underline" href="#upload">
              Upload
            </a>
          </div>
          <div className="grid gap-3 xl:grid-cols-[minmax(0,1.5fr)_repeat(3,minmax(0,1fr))]">
            <div className="relative">
              <SearchIcon className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="pl-9"
                placeholder="Search by name..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <Input
              placeholder="Subject"
              value={filters.subject}
              onChange={(e) =>
                setFilters((f) => ({ ...f, subject: e.target.value }))
              }
            />
            <Input
              placeholder="Chapter / topic"
              value={filters.chapter}
              onChange={(e) =>
                setFilters((f) => ({ ...f, chapter: e.target.value }))
              }
            />
            <Input
              type="date"
              value={filters.uploadedAfter}
              onChange={(e) =>
                setFilters((f) => ({ ...f, uploadedAfter: e.target.value }))
              }
              aria-label="Filter by upload date"
            />
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            <select
              className="h-8 rounded-lg border border-input bg-transparent px-2.5 text-sm"
              value={filters.board}
              onChange={(e) =>
                setFilters((f) => ({ ...f, board: e.target.value }))
              }
              aria-label="Filter by board"
            >
              <option value="">All Boards</option>
              {BOARDS.filter(Boolean).map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
            <select
              className="h-8 rounded-lg border border-input bg-transparent px-2.5 text-sm"
              value={filters.grade}
              onChange={(e) =>
                setFilters((f) => ({ ...f, grade: e.target.value }))
              }
              aria-label="Filter by grade"
            >
              <option value="">All Grades</option>
              {GRADES.filter(Boolean).map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
            <select
              className="h-8 rounded-lg border border-input bg-transparent px-2.5 text-sm"
              value={filters.status}
              onChange={(e) =>
                setFilters((f) => ({ ...f, status: e.target.value }))
              }
              aria-label="Filter by status"
            >
              <option value="">All Status</option>
              <option value="pending">Pending</option>
              <option value="processing">Processing</option>
              <option value="complete">Complete</option>
              <option value="failed">Failed</option>
            </select>
          </div>
        </div>

        {/* Document list */}
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2Icon className="size-8 animate-spin text-muted-foreground" />
          </div>
        ) : documents.length === 0 ? (
          <div className="rounded-xl border border-border bg-card p-12 text-center shadow-sm">
            <BookOpenIcon className="mx-auto size-10 text-primary/40" />
            <h3 className="mt-4 text-lg font-semibold text-foreground">
              Your knowledge base is empty
            </h3>
            <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
              Upload syllabi, notes, or marking schemes to power AI grading,
              tutoring, and content generation.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-sm text-muted-foreground">
                {documents.length} of {total} document{total !== 1 ? "s" : ""}
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {documents.map((doc) => (
                <DocumentCard
                  key={doc.id}
                  document={doc}
                  onSelect={handleSelect}
                  onRetry={handleRetry}
                />
              ))}
            </div>
            {hasMore && (
              <div className="flex justify-center pt-2">
                <Button
                  variant="outline"
                  onClick={handleLoadMore}
                  disabled={loadingMore}
                >
                  {loadingMore ? (
                    <span className="inline-flex items-center gap-2">
                      <Loader2Icon className="size-4 animate-spin" />
                      Loading more
                    </span>
                  ) : (
                    "Load more"
                  )}
                </Button>
              </div>
            )}
          </div>
        )}
      </div>

      <DocumentPreview
        document={previewDoc}
        chunks={previewChunks}
        open={previewOpen}
        onOpenChange={setPreviewOpen}
      />

      {tagDoc && (
        <TagEditor
          documentId={tagDoc.id}
          currentMetadata={{
            board: tagDoc.board,
            subject: tagDoc.subject,
            grade: tagDoc.grade,
            chapter: tagDoc.chapter,
          }}
          open={tagOpen}
          onOpenChange={setTagOpen}
          onSaved={fetchDocuments}
        />
      )}
    </AppShell>
  );
}
