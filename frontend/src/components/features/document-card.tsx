"use client";

import {
  CheckCircleIcon,
  ClockIcon,
  FileTextIcon,
  Loader2Icon,
  RefreshCwIcon,
  XCircleIcon,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import type { DocumentItem } from "@/lib/api-client";

function StatusBadge({ status }: { status: string }) {
  const config: Record<
    string,
    { icon: typeof CheckCircleIcon; label: string; cls: string }
  > = {
    complete: {
      icon: CheckCircleIcon,
      label: "Ready",
      cls: "bg-emerald-50 text-emerald-700",
    },
    processing: {
      icon: Loader2Icon,
      label: "Processing",
      cls: "bg-muted text-muted-foreground",
    },
    pending: {
      icon: ClockIcon,
      label: "Pending",
      cls: "bg-muted text-muted-foreground",
    },
    failed: {
      icon: XCircleIcon,
      label: "Failed",
      cls: "bg-red-50 text-red-600",
    },
  };
  const c = config[status] ?? {
    icon: ClockIcon,
    label: status,
    cls: "bg-muted text-muted-foreground",
  };
  const Icon = c.icon;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${c.cls}`}
    >
      <Icon
        className={`size-3 ${status === "processing" ? "animate-spin" : ""}`}
      />
      {c.label}
    </span>
  );
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / k ** i).toFixed(1))} ${sizes[i]}`;
}

interface DocumentCardProps {
  document: DocumentItem;
  onSelect?: (id: string) => void;
  onRetry?: (id: string) => void;
}

export function DocumentCard({
  document,
  onSelect,
  onRetry,
}: DocumentCardProps) {
  return (
    <div className="rounded-xl border border-border bg-card shadow-sm transition-colors hover:border-primary/30">
      <button
        type="button"
        className="block w-full cursor-pointer p-4 text-left"
        onClick={() => onSelect?.(document.id)}
        aria-label={`Document ${document.filename}`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 overflow-hidden">
            <FileTextIcon className="size-4 shrink-0 text-muted-foreground" />
            <span
              className="truncate text-sm font-semibold text-foreground"
              title={document.filename}
            >
              {document.filename}
            </span>
          </div>
          <StatusBadge status={document.extraction_status} />
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          <span>{formatBytes(document.size_bytes)}</span>
          <span>·</span>
          <span>{document.page_count} pages</span>
          <span>·</span>
          <span>{new Date(document.created_at).toLocaleDateString()}</span>
        </div>

        {(document.board ||
          document.subject ||
          document.grade ||
          document.chapter) && (
          <div className="mt-2 flex flex-wrap gap-1">
            {[
              document.board,
              document.subject,
              document.grade,
              document.chapter,
            ]
              .filter(Boolean)
              .map((tag) => (
                <span
                  key={tag}
                  className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary"
                >
                  {tag}
                </span>
              ))}
          </div>
        )}
      </button>

      {document.extraction_status === "failed" && onRetry && (
        <Button
          variant="outline"
          size="sm"
          className="mb-4 ml-4 w-fit gap-1"
          onClick={() => {
            onRetry(document.id);
          }}
        >
          <RefreshCwIcon className="size-3.5" />
          Retry
        </Button>
      )}
    </div>
  );
}
