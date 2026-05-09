"use client";

import { Loader2Icon, UsersIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { EmptyState } from "@/components/features/empty-state";
import { InviteDialog } from "@/components/features/invite-dialog";
import { AppShell } from "@/components/layout/app-shell";
import { Card, CardContent } from "@/components/ui/card";
import { useAuth } from "@/hooks/use-auth";
import { getRoster } from "@/lib/api-client";

type RosterStudent = {
  id: string;
  student_id: string;
  student_name: string;
  created_at: string;
};

export default function MyClassPage() {
  const router = useRouter();
  const { user, isLoading, isAuthenticated } = useAuth();
  const [roster, setRoster] = useState<RosterStudent[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push("/auth/login?redirect=/my-class");
    }
  }, [isLoading, isAuthenticated, router]);

  useEffect(() => {
    if (user?.role === "teacher") {
      getRoster()
        .then(({ data }) => setRoster(data))
        .catch(() => setRoster([]))
        .finally(() => setLoading(false));
    }
  }, [user]);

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
    <AppShell activeHref="/my-class" title="My Class" userRole={user.role}>
      {isTeacher ? (
        <div className="mx-auto max-w-3xl space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="type-h3">Class Roster</h2>
            <InviteDialog />
          </div>

          {loading ? (
            <div className="flex h-40 items-center justify-center">
              <Loader2Icon className="size-6 animate-spin text-muted-foreground" />
            </div>
          ) : roster.length === 0 ? (
            <EmptyState
              action={undefined}
              description="No students have joined yet. Click Invite Students to generate a shareable link."
              heading="Your class is empty"
              icon={<UsersIcon className="size-8 text-primary" />}
            />
          ) : (
            <div className="grid gap-3">
              {roster.map((student) => (
                <Card className="rounded-2xl" key={student.id}>
                  <CardContent className="flex items-center justify-between p-4">
                    <div>
                      <p className="font-medium">{student.student_name}</p>
                      <p className="text-xs text-muted-foreground">
                        Joined{" "}
                        {new Date(student.created_at).toLocaleDateString()}
                      </p>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      ) : (
        <EmptyState
          action={{ href: "/dashboard", label: "Go to dashboard" }}
          description="Your class information and teacher details will appear here once you are enrolled."
          heading="My Class"
          icon={<UsersIcon className="size-8 text-student-primary" />}
        />
      )}
    </AppShell>
  );
}
