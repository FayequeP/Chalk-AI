"use client";

import { CheckIcon, FileTextIcon } from "lucide-react";
import { useState } from "react";

import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type { CitationItem } from "@/lib/api-client";

export function CitationChip({ citation }: { citation: CitationItem }) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const page = citation.page ? `, Page ${citation.page}` : "";
  const openSource = () => {
    setLoading(true);
    setOpen(true);
    window.setTimeout(() => setLoading(false), 0);
  };

  return (
    <>
      <button
        type="button"
        className="inline-flex items-center gap-1 rounded-full border border-violet-200 bg-violet-50 px-2.5 py-1 text-xs font-medium text-violet-800 transition hover:bg-violet-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        onClick={openSource}
        aria-label={`View source: ${citation.source_document}`}
        title={citation.text || "Source unavailable"}
      >
        <FileTextIcon className="size-3" />
        {citation.verified ? (
          <>
            <span>Verified</span>
            <CheckIcon className="size-3" />
          </>
        ) : null}
        <span>
          {citation.source_document}
          {page}
        </span>
      </button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent className="sm:max-w-lg">
          <SheetHeader>
            <SheetTitle>{citation.source_document}</SheetTitle>
            <SheetDescription>
              {citation.page
                ? `Page ${citation.page}`
                : "Knowledge base source"}
              {citation.section ? ` · ${citation.section}` : ""}
            </SheetDescription>
          </SheetHeader>
          <div className="px-4 pb-4 text-sm leading-6 text-foreground">
            {loading
              ? "Loading source..."
              : citation.text || "Source passage unavailable."}
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
