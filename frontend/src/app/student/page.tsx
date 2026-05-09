"use client";

import { Loader2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { EmptyState } from "@/components/features/empty-state";
import { AppShell } from "@/components/layout/app-shell";
import { useAuth } from "@/hooks/use-auth";

export default function StudentHomePage() {
  const router = useRouter();
  const { user, isLoading, isAuthenticated } = useAuth();

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push("/auth/login?redirect=/student");
    }
  }, [isLoading, isAuthenticated, router]);

  if (isLoading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <Loader2Icon className="size-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!user) return null;

  return (
    <AppShell activeHref="/student" title="Home" userRole={user.role}>
      <EmptyState
        action={{ href: "/materials", label: "Browse materials" }}
        description="The student experience shell is ready with desktop and mobile navigation, accessible affordances, and space for approved feedback and shared materials."
        heading="Student home is ready"
      />
    </AppShell>
  );
}
