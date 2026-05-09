"use client";

import {
  FileTextIcon,
  LibraryBigIcon,
  Loader2Icon,
  UploadIcon,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { type DocumentItem, getDocumentStats } from "@/lib/api-client";

export function KnowledgeBaseCard() {
  const [stats, setStats] = useState<{
    total: number;
    recent: DocumentItem[];
  } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getDocumentStats()
      .then((res) => setStats(res.data))
      .catch(() => setStats({ total: 0, recent: [] }))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-xl border border-border bg-card p-6 shadow-sm">
        <Loader2Icon className="size-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const total = stats?.total ?? 0;

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-6 shadow-sm">
      <div className="flex items-start justify-between">
        <div>
          <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            Knowledge Base
          </span>
          <div className="mt-1 text-4xl font-bold leading-tight text-foreground">
            {total}
          </div>
          <span className="text-[13px] text-muted-foreground">
            documents indexed
          </span>
        </div>
        <div className="rounded-lg bg-primary/10 p-2.5">
          <LibraryBigIcon className="size-[22px] text-primary" />
        </div>
      </div>
      {stats && stats.recent.length > 0 && (
        <div className="flex flex-col gap-1.5">
          {stats.recent.slice(0, 3).map((doc) => (
            <div
              key={doc.id}
              className="flex items-center gap-2 rounded-md border border-border bg-muted/30 px-2.5 py-[7px]"
            >
              <FileTextIcon className="size-3.5 shrink-0 text-muted-foreground" />
              <span className="flex-1 truncate text-xs text-foreground">
                {doc.filename}
              </span>
              <Badge className="border-transparent bg-primary/10 text-primary">
                {doc.page_count} pages
              </Badge>
            </div>
          ))}
        </div>
      )}
      <Link
        className="inline-flex items-center gap-1.5 self-start rounded-lg border-[1.5px] border-primary px-3.5 py-2 text-[13px] font-semibold text-primary"
        href="/knowledge#upload"
      >
        <UploadIcon className="size-3.5" />
        Upload Document
      </Link>
    </div>
  );
}
