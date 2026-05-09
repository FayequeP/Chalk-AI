"use client";

import {
  BookOpenIcon,
  ClipboardCheckIcon,
  HistoryIcon,
  HouseIcon,
  LayoutDashboardIcon,
  LibraryBigIcon,
  MessageCircleQuestionIcon,
  SparklesIcon,
  UsersIcon,
} from "lucide-react";
import { useState } from "react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import type { NavigationItem, UserRole } from "@/types";

import { SkipToContent } from "./skip-to-content";
import { StudentSidebar } from "./student-sidebar";
import { StudentTabBar } from "./student-tab-bar";
import { TeacherSidebar } from "./teacher-sidebar";
import { TopBar } from "./top-bar";

const teacherItems: NavigationItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboardIcon },
  { href: "/knowledge", label: "Content Library", icon: LibraryBigIcon },
  { href: "/grading", label: "Grade & Review", icon: ClipboardCheckIcon },
  { href: "/create", label: "Create", icon: SparklesIcon },
  { href: "/history", label: "History", icon: HistoryIcon },
  { href: "/my-class", label: "My Class", icon: UsersIcon },
];

const studentItems: NavigationItem[] = [
  { href: "/dashboard", label: "Home", icon: HouseIcon },
  { href: "/materials", label: "Materials", icon: BookOpenIcon },
  { href: "/chat", label: "Ask for Help", icon: MessageCircleQuestionIcon },
];

type AppShellProps = {
  activeHref: string;
  children: React.ReactNode;
  title: string;
  userRole: UserRole;
};

export function AppShell({
  activeHref,
  children,
  title,
  userRole,
}: AppShellProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const teacherShell = userRole === "teacher";
  const items = teacherShell ? teacherItems : studentItems;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SkipToContent />
      {teacherShell ? (
        <TeacherSidebar
          activeHref={activeHref}
          collapsed={collapsed}
          items={items}
          onCollapsedChange={setCollapsed}
        />
      ) : (
        <StudentSidebar activeHref={activeHref} items={items} />
      )}
      <div
        className={cn(
          "min-h-screen transition-[padding] duration-200",
          teacherShell ? (collapsed ? "md:pl-16" : "md:pl-60") : "md:pl-72",
        )}
      >
        <TopBar
          onMenuClick={teacherShell ? () => setMobileOpen(true) : undefined}
          role={userRole}
          sidebarCollapsed={collapsed}
          title={title}
        />
        <main className="px-4 pb-24 pt-20 md:px-7 md:pb-10" id="main-content">
          {children}
        </main>
        {teacherShell ? null : (
          <StudentTabBar activeHref={activeHref} items={items} />
        )}
      </div>
      {teacherShell ? (
        <Sheet onOpenChange={setMobileOpen} open={mobileOpen}>
          <SheetContent
            className="w-[18rem] border-l-0 p-0"
            showCloseButton
            side="left"
          >
            <SheetHeader className="sr-only">
              <SheetTitle>Teacher navigation</SheetTitle>
              <SheetDescription>
                Open the teacher workspace sections.
              </SheetDescription>
            </SheetHeader>
            <TeacherSidebar
              activeHref={activeHref}
              collapsed={false}
              items={items}
              mobile
              onNavigate={() => setMobileOpen(false)}
            />
          </SheetContent>
        </Sheet>
      ) : null}
    </div>
  );
}
