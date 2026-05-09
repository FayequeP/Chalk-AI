import Link from "next/link";
import { cn } from "@/lib/utils";
import type { NavigationItem } from "@/types";

type StudentTabBarProps = {
  activeHref: string;
  items: NavigationItem[];
};

export function StudentTabBar({ activeHref, items }: StudentTabBarProps) {
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 border-t border-violet-200 bg-white/95 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 backdrop-blur md:hidden"
      aria-label="Student navigation"
    >
      <ul className="grid grid-cols-4 gap-1">
        {items.map((item) => {
          const active = item.href === activeHref;

          return (
            <li key={item.href}>
              <Link
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-11 flex-col items-center justify-center gap-1 rounded-2xl px-2 py-2 text-[0.7rem] font-medium",
                  active
                    ? "bg-student-primary text-white"
                    : "text-slate-600 hover:bg-violet-50",
                )}
                href={item.href}
              >
                <item.icon className="size-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
