"use client";

import { ClipboardCheckIcon } from "lucide-react";
import Link from "next/link";

export function PendingCard() {
  return (
    <div className="flex flex-col gap-2.5 rounded-xl border border-border bg-card p-6 shadow-sm">
      <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
        Papers Pending Review
      </span>
      <span className="text-4xl font-bold leading-tight text-foreground">
        0
      </span>
      <p className="text-[13px] text-muted-foreground">
        No papers pending review.
      </p>
      <Link
        className="mt-1 inline-flex items-center gap-1.5 self-start rounded-lg bg-primary px-4 py-2 text-[13px] font-semibold text-primary-foreground"
        href="/grading"
      >
        <ClipboardCheckIcon className="size-3.5" />
        Start Grading
      </Link>
    </div>
  );
}
