"use client";

import { ChevronDownIcon, LogOutIcon, MenuIcon } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";
import { authClient } from "@/lib/neon-auth";
import { cn } from "@/lib/utils";
import type { UserRole } from "@/types";

type TopBarProps = {
  onMenuClick?: () => void;
  role: UserRole;
  sidebarCollapsed?: boolean;
  title: string;
};

export function TopBar({
  onMenuClick,
  role,
  sidebarCollapsed,
  title,
}: TopBarProps) {
  const { user } = useAuth();
  const displayName = user?.name ?? "User";
  const initials = displayName
    .split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  return (
    <header
      className={cn(
        "fixed right-0 top-0 z-40 border-b border-border bg-card",
        "left-0",
        role === "teacher" && (sidebarCollapsed ? "md:left-16" : "md:left-60"),
        role === "student" && "md:left-72",
      )}
    >
      <div className="flex h-14 items-center justify-between px-4 md:px-7">
        <div className="flex items-center gap-3">
          {role === "teacher" && (
            <Button
              aria-label="Open navigation menu"
              className="md:hidden"
              onClick={onMenuClick}
              size="icon-lg"
              variant="ghost"
            >
              <MenuIcon className="size-5" />
            </Button>
          )}
          <div>
            <h1 className="text-lg font-semibold text-foreground">{title}</h1>
            <p className="text-xs text-muted-foreground">
              {greeting}, {displayName}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <details className="group relative">
            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-lg border border-border bg-muted/30 px-2.5 py-1.5 text-sm font-medium text-foreground marker:hidden">
              <span className="flex size-7 items-center justify-center rounded-full bg-primary/10 text-[11px] font-bold text-primary">
                {initials || "U"}
              </span>
              <span className="hidden text-[13px] font-medium sm:inline">
                {displayName}
              </span>
              <ChevronDownIcon className="size-3.5 text-muted-foreground transition group-open:rotate-180 motion-reduce:transition-none" />
            </summary>
            <div className="absolute right-0 mt-2 w-52 rounded-2xl border border-border bg-popover p-2 text-sm text-popover-foreground shadow-lg">
              <Link
                className="flex w-full items-center rounded-xl px-3 py-2 text-left hover:bg-muted"
                href="/profile"
              >
                Profile settings
              </Link>
              <hr className="my-1 border-border" />
              <button
                className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-destructive hover:bg-muted"
                onClick={() => {
                  authClient.signOut().then(() => {
                    window.location.href = "/auth/login";
                  });
                }}
                type="button"
              >
                <LogOutIcon className="size-4" />
                Log out
              </button>
            </div>
          </details>
        </div>
      </div>
    </header>
  );
}
