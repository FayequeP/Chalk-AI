"use client";

import { BookOpenIcon, Loader2Icon } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { RoleCard } from "@/components/features/role-card";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { apiFetch, jsonBody } from "@/lib/api-client";
import { authClient } from "@/lib/neon-auth";
import { showError, showSuccess } from "@/lib/toast-utils";
import type { UserRole } from "@/types";

type Stage = "role" | "details" | "success";

export default function OnboardingPage() {
  return (
    <Suspense fallback={null}>
      <OnboardingPageInner />
    </Suspense>
  );
}

function OnboardingPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectTo = searchParams.get("redirect") ?? "/dashboard";

  const [stage, setStage] = useState<Stage>("role");
  const [selectedRole, setSelectedRole] = useState<UserRole | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [className, setClassName] = useState("");
  const [section, setSection] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const { data: session } = authClient.useSession();

  useEffect(() => {
    if (session?.user?.email) {
      setEmail(session.user.email);
    }
    if (session?.user?.name) {
      setName(session.user.name);
    }
  }, [session?.user?.email, session?.user?.name]);

  const handleSubmit = useCallback(async () => {
    if (!selectedRole || !name.trim() || !email.trim()) return;
    setIsLoading(true);
    try {
      await apiFetch<{
        id: string;
        role: string;
        name: string;
      }>("/api/users/onboard", {
        method: "POST",
        body: jsonBody({
          role: selectedRole,
          name: name.trim(),
          email: email.trim(),
          class_name: className.trim() || null,
          section: section.trim() || null,
        }),
      });
      showSuccess("Profile created! Redirecting...");
      setStage("success");
      setTimeout(() => router.replace(redirectTo), 1200);
    } catch (err: unknown) {
      showError(getErrorMessage(err, "Failed to create profile"));
    } finally {
      setIsLoading(false);
    }
  }, [selectedRole, name, email, className, section, redirectTo, router]);

  return (
    <div className="flex min-h-screen">
      {/* Left panel */}
      <div className="hidden w-1/2 flex-col justify-between bg-gradient-to-br from-blue-600 to-blue-800 p-12 text-white lg:flex">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/20">
            <BookOpenIcon className="h-6 w-6" />
          </div>
          <span className="text-xl font-bold">Chalk-AI</span>
        </div>
        <div className="space-y-4">
          <h2 className="text-3xl font-bold">Welcome aboard!</h2>
          <p className="text-blue-100">
            Tell us a bit about yourself to get started.
          </p>
        </div>
        <p className="text-sm text-blue-200">Chalk-AI for Indian educators</p>
      </div>

      {/* Right panel */}
      <div className="flex w-full flex-col items-center justify-center bg-gray-50 px-6 py-12 lg:w-1/2">
        <div className="w-full max-w-md space-y-6">
          {stage === "role" && (
            <Card>
              <CardHeader>
                <CardTitle className="text-center">Select your role</CardTitle>
                <CardDescription className="text-center">
                  Are you a teacher or a student?
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <RoleCard
                  userRole="teacher"
                  selected={selectedRole === "teacher"}
                  onSelect={() => setSelectedRole("teacher")}
                />
                <RoleCard
                  userRole="student"
                  selected={selectedRole === "student"}
                  onSelect={() => setSelectedRole("student")}
                />
                <Button
                  className="w-full"
                  disabled={!selectedRole}
                  onClick={() => setStage("details")}
                >
                  Continue
                </Button>
              </CardContent>
            </Card>
          )}

          {stage === "details" && (
            <Card>
              <CardHeader>
                <CardTitle className="text-center">Your details</CardTitle>
                <CardDescription className="text-center">
                  Complete your profile
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <Input
                  placeholder="Full name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
                <Input
                  placeholder="Email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled
                />
                <div className="grid grid-cols-2 gap-3">
                  <Input
                    placeholder="Class (optional)"
                    value={className}
                    onChange={(e) => setClassName(e.target.value)}
                  />
                  <Input
                    placeholder="Section (optional)"
                    value={section}
                    onChange={(e) => setSection(e.target.value)}
                  />
                </div>
                <Button
                  className="w-full"
                  disabled={!name.trim() || isLoading}
                  onClick={handleSubmit}
                >
                  {isLoading ? (
                    <Loader2Icon className="mr-2 h-4 w-4 animate-spin" />
                  ) : null}
                  Finish
                </Button>
                <Button
                  variant="ghost"
                  className="w-full"
                  onClick={() => setStage("role")}
                >
                  Back
                </Button>
              </CardContent>
            </Card>
          )}

          {stage === "success" && (
            <div className="animate-scale-in text-center">
              <h3 className="text-2xl font-bold text-green-600">
                Profile created!
              </h3>
              <p className="mt-2 text-gray-500">Redirecting to dashboard...</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function getErrorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}
