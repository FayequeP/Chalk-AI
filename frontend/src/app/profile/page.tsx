"use client";

import { Loader2Icon, LogOutIcon, SaveIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/hooks/use-auth";
import { updateMe } from "@/lib/api-client";
import { authClient } from "@/lib/neon-auth";
import { showError, showSuccess } from "@/lib/toast-utils";

export default function ProfilePage() {
  const router = useRouter();
  const { user, isLoading: authLoading, isAuthenticated } = useAuth();
  const [name, setName] = useState("");
  const [className, setClassName] = useState("");
  const [section, setSection] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      router.push("/auth/login?redirect=/profile");
    }
  }, [authLoading, isAuthenticated, router]);

  useEffect(() => {
    if (user?.name) {
      setName(user.name);
    }
    if (user?.class_name !== undefined) {
      setClassName(user.class_name ?? "");
    }
    if (user?.section !== undefined) {
      setSection(user.section ?? "");
    }
  }, [user]);

  const handleSave = async () => {
    if (!name.trim()) {
      showError("Name is required");
      return;
    }
    setIsSaving(true);
    try {
      await updateMe({
        name: name.trim(),
        class_name: className.trim() || null,
        section: section.trim() || null,
      });
      showSuccess("Profile updated");
    } catch (err) {
      showError(
        err instanceof Error ? err.message : "Failed to update profile",
      );
    } finally {
      setIsSaving(false);
    }
  };

  if (authLoading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <Loader2Icon className="size-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!user) return null;

  return (
    <AppShell activeHref="/profile" title="Profile" userRole={user.role}>
      <div className="mx-auto max-w-xl space-y-6">
        <Card className="rounded-3xl">
          <CardHeader>
            <CardTitle className="type-h3">Your Profile</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-medium" htmlFor="profile-name">
                Name
              </label>
              <Input
                id="profile-name"
                onChange={(e) => setName(e.target.value)}
                placeholder="Your full name"
                value={name}
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium" htmlFor="profile-class">
                Class
              </label>
              <Input
                id="profile-class"
                onChange={(e) => setClassName(e.target.value)}
                placeholder="e.g. 10-A"
                value={className}
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium" htmlFor="profile-section">
                Section
              </label>
              <Input
                id="profile-section"
                onChange={(e) => setSection(e.target.value)}
                placeholder="e.g. B"
                value={section}
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium" htmlFor="profile-email">
                Email
              </label>
              <Input disabled id="profile-email" value={user.email ?? ""} />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium" htmlFor="profile-role">
                Role
              </label>
              <Input
                className="capitalize"
                disabled
                id="profile-role"
                value={user.role ?? ""}
              />
            </div>
            <Button className="w-full" disabled={isSaving} onClick={handleSave}>
              {isSaving ? (
                <>
                  <Loader2Icon className="mr-2 size-4 animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  <SaveIcon className="mr-2 size-4" />
                  Save Changes
                </>
              )}
            </Button>
          </CardContent>
        </Card>
        <Button
          className="w-full"
          onClick={() => {
            authClient.signOut().then(() => {
              window.location.href = "/auth/login";
            });
          }}
          variant="outline"
        >
          <LogOutIcon className="mr-2 size-4" />
          Log out
        </Button>
      </div>
    </AppShell>
  );
}
