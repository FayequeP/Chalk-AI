"use client";

import { CheckCircleIcon, Loader2Icon, XCircleIcon } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/hooks/use-auth";
import { joinClass } from "@/lib/api-client";

export default function JoinPage() {
  const router = useRouter();
  const params = useParams();
  const token = params.token as string;
  const { user, isLoading, isAuthenticated } = useAuth();
  const [status, setStatus] = useState<"loading" | "success" | "error">(
    "loading",
  );
  const [message, setMessage] = useState("Joining class...");

  useEffect(() => {
    if (isLoading) return;
    if (!isAuthenticated) {
      router.push(`/auth/login?redirect=/join/${token}`);
      return;
    }
    if (user?.role !== "student") {
      setStatus("error");
      setMessage("Only students can join classes using invite links.");
      return;
    }
    joinClass(token)
      .then(() => {
        setStatus("success");
        setMessage("You have successfully joined the class!");
      })
      .catch((err) => {
        setStatus("error");
        setMessage(err instanceof Error ? err.message : "Failed to join class");
      });
  }, [isLoading, isAuthenticated, user, token, router]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4">
      <Card className="w-full max-w-md rounded-3xl">
        <CardHeader className="items-center text-center">
          {status === "loading" && (
            <Loader2Icon className="size-12 animate-spin text-primary" />
          )}
          {status === "success" && (
            <CheckCircleIcon className="size-12 text-success" />
          )}
          {status === "error" && <XCircleIcon className="size-12 text-error" />}
          <CardTitle className="type-h3">
            {status === "loading" && "Joining Class"}
            {status === "success" && "Welcome!"}
            {status === "error" && "Could Not Join"}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-center">
          <p className="text-muted-foreground">{message}</p>
          {status === "success" && (
            <Button
              className="w-full"
              onClick={() => router.push("/dashboard")}
            >
              Go to Dashboard
            </Button>
          )}
          {status === "error" && (
            <Button
              className="w-full"
              onClick={() => router.push("/dashboard")}
              variant="outline"
            >
              Go to Dashboard
            </Button>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
