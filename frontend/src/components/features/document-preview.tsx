"use client";

import { BookOpenIcon } from "lucide-react";

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { DocumentItem } from "@/lib/api-client";

interface DocumentPreviewProps {
  document: DocumentItem | null;
  chunks: Array<{
    id: string;
    page_number: number | null;
    section_title: string | null;
    text: string;
    chunk_index: number;
  }> | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function DocumentPreview({
  document,
  chunks,
  open,
  onOpenChange,
}: DocumentPreviewProps) {
  if (!document) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[80vh] max-w-2xl overflow-hidden p-0">
        <DialogHeader className="border-b px-6 py-4">
          <DialogTitle className="flex items-center gap-2">
            <BookOpenIcon className="size-5 text-muted-foreground" />
            {document.filename}
          </DialogTitle>
        </DialogHeader>
        <ScrollArea className="h-[60vh] px-6 py-4">
          {chunks && chunks.length > 0 ? (
            <div className="space-y-4">
              {chunks.map((chunk) => (
                <div
                  key={chunk.id}
                  className="rounded-lg border bg-muted/30 p-3 text-sm"
                >
                  <div className="mb-1 flex items-center gap-2 text-xs text-muted-foreground">
                    {chunk.page_number && <span>Page {chunk.page_number}</span>}
                    {chunk.section_title && (
                      <span className="font-medium">{chunk.section_title}</span>
                    )}
                    <span>· Chunk {chunk.chunk_index + 1}</span>
                  </div>
                  <p className="whitespace-pre-wrap text-foreground">
                    {chunk.text}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center gap-2 py-12 text-muted-foreground">
              <BookOpenIcon className="size-8" />
              <p>
                {document.extraction_status === "processing"
                  ? "Processing document..."
                  : document.extraction_status === "pending"
                    ? "Waiting to process..."
                    : document.extraction_status === "failed"
                      ? "Extraction failed. Click Retry."
                      : "No text extracted."}
              </p>
            </div>
          )}
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
