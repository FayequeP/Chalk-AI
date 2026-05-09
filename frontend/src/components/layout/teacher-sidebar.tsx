"use client";

import Link from "next/link";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useAuth } from "@/hooks/use-auth";
import { cn } from "@/lib/utils";
import type { NavigationItem } from "@/types";

type TeacherSidebarProps = {
  activeHref: string;
  collapsed: boolean;
  items: NavigationItem[];
  mobile?: boolean;
  onCollapsedChange?: (collapsed: boolean) => void;
  onNavigate?: () => void;
};

export function TeacherSidebar({
  activeHref,
  collapsed,
  items,
  mobile = false,
  onNavigate,
}: TeacherSidebarProps) {
  const { user } = useAuth();
  const displayName = user?.name ?? "Teacher";
  const initials = displayName
    .split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  const content = (
    <div className="flex h-full flex-col bg-card">
      {/* Logo row */}
      <div
        className={cn(
          "flex items-center border-b border-border px-5 py-5",
          collapsed && !mobile ? "justify-center" : "justify-between",
        )}
      >
        {(!collapsed || mobile) && (
          <div className="flex items-center gap-2">
            <div className="flex size-7 items-center justify-center rounded-md bg-primary">
              <span className="text-[13px] font-bold text-white">C</span>
            </div>
            <span className="text-[15px] font-bold tracking-tight text-foreground">
              Chalk-AI
            </span>
          </div>
        )}
        {collapsed && !mobile && (
          <div className="flex size-7 items-center justify-center rounded-md bg-primary">
            <span className="text-[13px] font-bold text-white">C</span>
          </div>
        )}
      </div>

      {/* Nav */}
      <nav aria-label="Teacher navigation" className="flex-1 py-3">
        {items.map((item) => {
          const active = item.href === activeHref;
          const link = (
            <Link
              key={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex min-h-11 items-center gap-3 border-l-[3px] px-5 py-[11px] text-sm transition-colors",
                collapsed && !mobile ? "justify-center px-0" : "justify-start",
                active
                  ? "border-l-primary bg-primary/5 font-semibold text-primary"
                  : "border-l-transparent text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
              href={item.href}
              onClick={onNavigate}
            >
              <item.icon className="size-[18px] shrink-0" />
              {(!collapsed || mobile) && <span>{item.label}</span>}
            </Link>
          );

          return collapsed && !mobile ? (
            <Tooltip key={item.href}>
              <TooltipTrigger asChild>{link}</TooltipTrigger>
              <TooltipContent side="right">{item.label}</TooltipContent>
            </Tooltip>
          ) : (
            <div key={item.href}>{link}</div>
          );
        })}
      </nav>

      {/* Bottom user info */}
      {(!collapsed || mobile) && (
        <div className="flex items-center gap-2.5 border-t border-border px-5 py-4">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10">
            <span className="text-xs font-bold text-primary">{initials}</span>
          </div>
          <div className="overflow-hidden">
            <div className="truncate text-[13px] font-semibold text-foreground">
              {displayName}
            </div>
            <div className="text-[11px] text-muted-foreground">
              {user?.class_name ?? "Teacher"}
            </div>
          </div>
        </div>
      )}
    </div>
  );

  if (mobile) {
    return content;
  }

  return (
    <aside
      className={cn(
        "fixed inset-y-0 left-0 z-50 hidden border-r border-border bg-card transition-[width] duration-200 md:flex",
        collapsed ? "w-16" : "w-60",
      )}
    >
      {content}
    </aside>
  );
}
