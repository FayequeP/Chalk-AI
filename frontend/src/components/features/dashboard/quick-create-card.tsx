"use client";

import {
  AlignLeftIcon,
  ChevronRightIcon,
  ClipboardCheckIcon,
  PenLineIcon,
} from "lucide-react";
import Link from "next/link";

const createItems = [
  {
    label: "Quiz",
    icon: ClipboardCheckIcon,
    color: "text-primary",
    bg: "bg-primary/10",
  },
  {
    label: "Notes",
    icon: PenLineIcon,
    color: "text-emerald-500",
    bg: "bg-emerald-50",
  },
  {
    label: "Summary",
    icon: AlignLeftIcon,
    color: "text-amber-500",
    bg: "bg-amber-50",
  },
];

export function QuickCreateCard() {
  return (
    <div className="flex flex-col gap-3.5 rounded-xl border border-border bg-card p-6 shadow-sm">
      <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
        Quick Create
      </span>
      <div className="flex flex-col gap-2">
        {createItems.map((it) => (
          <Link
            key={it.label}
            className="flex items-center gap-3 rounded-lg border-[1.5px] border-border bg-card px-3.5 py-3 transition-colors hover:border-primary/30"
            href="/create"
          >
            <div
              className={`flex size-[34px] shrink-0 items-center justify-center rounded-lg ${it.bg}`}
            >
              <it.icon className={`size-[17px] ${it.color}`} />
            </div>
            <div className="flex-1">
              <div className="text-sm font-semibold text-foreground">
                {it.label}
              </div>
              <div className="text-xs text-muted-foreground">
                Generate from your materials
              </div>
            </div>
            <ChevronRightIcon className="size-3.5 text-border" />
          </Link>
        ))}
      </div>
    </div>
  );
}
