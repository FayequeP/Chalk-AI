import Link from "next/link";
import { cn } from "@/lib/utils";
import type { NavigationItem } from "@/types";

type StudentSidebarProps = {
  activeHref: string;
  items: NavigationItem[];
};

export function StudentSidebar({ activeHref, items }: StudentSidebarProps) {
  return (
    <aside className="fixed inset-y-0 left-0 hidden w-72 border-r border-violet-200 bg-student-surface md:flex md:flex-col">
      <div className="border-b border-violet-200 px-6 py-6">
        <p className="text-xs font-semibold uppercase tracking-[0.24em] text-student-primary">
          Student space
        </p>
        <h2 className="mt-2 type-h3 text-foreground">Learn with confidence</h2>
      </div>
      <nav
        aria-label="Student navigation"
        className="flex-1 space-y-2 px-4 py-5"
      >
        {items.map((item) => {
          const active = item.href === activeHref;

          return (
            <Link
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex min-h-11 items-center gap-3 rounded-2xl px-4 py-3 text-sm font-medium transition-colors",
                active
                  ? "bg-student-primary text-white shadow-sm"
                  : "text-slate-700 hover:bg-white/80",
              )}
              href={item.href}
              key={item.href}
            >
              <item.icon className="size-5 shrink-0" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
