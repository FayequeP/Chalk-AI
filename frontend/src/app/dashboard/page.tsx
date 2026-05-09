"use client";

import {
  BookOpenIcon,
  Loader2Icon,
  MessageCircleQuestionIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { KnowledgeBaseCard } from "@/components/features/dashboard/kb-card";
import { PendingCard } from "@/components/features/dashboard/pending-card";
import { QuickCreateCard } from "@/components/features/dashboard/quick-create-card";
import { EmptyState } from "@/components/features/empty-state";
import { AppShell } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/hooks/use-auth";
import {
  getStudentDashboard,
  type StudentDashboardData,
} from "@/lib/api-client";
import { showError } from "@/lib/toast-utils";

function StudentDashboardContent() {
  const [data, setData] = useState<StudentDashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getStudentDashboard();
      setData(res.data);
    } catch (e) {
      showError(e instanceof Error ? e.message : "Failed to load dashboard");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <div className="flex min-h-64 items-center justify-center text-sm text-muted-foreground">
        <Loader2Icon className="mr-2 size-4 animate-spin" />
        Loading dashboard...
      </div>
    );
  }

  if (!data) return null;

  const hasMaterials = data.recommended_materials.length > 0;

  return (
    <div className="space-y-6">
      {/* Recommended Materials + Ask for Help */}
      <div className="grid gap-4 md:grid-cols-2">
        <section>
          <h2 className="mb-3 text-lg font-semibold">Materials</h2>
          {hasMaterials ? (
            <Card>
              <CardContent className="space-y-3 pt-4">
                {data.recommended_materials.map((m) => (
                  <Link
                    className="flex items-center gap-3 rounded-lg p-2 transition hover:bg-muted"
                    href="/materials"
                    key={m.id}
                  >
                    <BookOpenIcon className="size-4 text-muted-foreground" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{m.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {m.content_type}
                      </p>
                    </div>
                  </Link>
                ))}
              </CardContent>
            </Card>
          ) : (
            <Card className="border-dashed">
              <CardContent className="py-8 text-center">
                <BookOpenIcon className="mx-auto size-8 text-muted-foreground" />
                <p className="mt-2 text-sm text-muted-foreground">
                  No materials shared yet. Check back soon!
                </p>
              </CardContent>
            </Card>
          )}
        </section>

        <section>
          <h2 className="mb-3 text-lg font-semibold">Need Help?</h2>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <MessageCircleQuestionIcon className="size-5 text-primary" />
                Ask for Help
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="mb-4 text-sm text-muted-foreground">
                Chat with our AI assistant about any topic from your coursework.
              </p>
              <Button asChild>
                <Link href="/chat">Start a conversation</Link>
              </Button>
            </CardContent>
          </Card>
        </section>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const router = useRouter();
  const { user, isLoading, isAuthenticated } = useAuth();

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push("/auth/login?redirect=/dashboard");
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

  const isTeacher = user.role === "teacher";

  return (
    <AppShell activeHref="/dashboard" title="Dashboard" userRole={user.role}>
      {isTeacher ? (
        <div className="grid gap-4 lg:grid-cols-3">
          <PendingCard />
          <KnowledgeBaseCard />
          <QuickCreateCard />
        </div>
      ) : (
        <StudentDashboardContent />
      )}
    </AppShell>
  );
}
