import type { CitationItem } from "@/lib/api-client";

export const OPTION_KEYS = ["A", "B", "C", "D"] as const;

export function citationKey(citation: CitationItem) {
  return [
    citation.document_id,
    citation.chunk_index,
    citation.source_document,
    citation.page,
    citation.section,
    citation.text,
  ]
    .filter(Boolean)
    .join("-");
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}
