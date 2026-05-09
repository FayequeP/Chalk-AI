"use client";

import { BookOpenIcon, Loader2Icon } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { type FormEvent, Suspense, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ApiError, getMe } from "@/lib/api-client";
import { authClient } from "@/lib/neon-auth";
import { showError, showSuccess } from "@/lib/toast-utils";

type AuthMode = "sign-in" | "sign-up";

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginPageInner />
    </Suspense>
  );
}

function LoginPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectTo = getSafeRedirect(searchParams.get("redirect"));
  const [mode, setMode] = useState<AuthMode>("sign-in");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isSignUp = mode === "sign-up";

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setIsSubmitting(true);

    try {
      const result = isSignUp
        ? await authClient.signUp.email({
            email: email.trim(),
            password,
            name: name.trim(),
          })
        : await authClient.signIn.email({
            email: email.trim(),
            password,
          });

      if (result.error) {
        throw new Error(result.error.message ?? "Authentication failed.");
      }

      if (isSignUp) {
        showSuccess("Account created. Complete your profile to continue.");
        router.replace(
          `/auth/onboarding?redirect=${encodeURIComponent(redirectTo)}`,
        );
        return;
      }

      try {
        await getMe();
        showSuccess("Signed in successfully.");
        router.replace(redirectTo);
      } catch (err) {
        if (err instanceof ApiError && err.code === "ONBOARDING_REQUIRED") {
          router.replace(
            `/auth/onboarding?redirect=${encodeURIComponent(redirectTo)}`,
          );
          return;
        }
        throw err;
      }

      router.refresh();
    } catch (err: unknown) {
      const message = getErrorMessage(
        err,
        "Authentication failed. Please try again.",
      );
      setError(message);
      showError("Authentication failed", { description: message });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen">
      <div className="hidden w-1/2 flex-col justify-between bg-gradient-to-br from-blue-600 to-blue-800 p-12 text-white lg:flex">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/20">
            <BookOpenIcon className="h-6 w-6" />
          </div>
          <span className="text-xl font-bold">Chalk-AI</span>
        </div>
        <div className="space-y-4">
          <h2 className="text-3xl font-bold">AI for Indian classrooms</h2>
          <ul className="space-y-2 text-blue-100">
            <li>AI grading with human-in-the-loop approval</li>
            <li>Curriculum-based student chatbot</li>
            <li>Instant content generation from your documents</li>
          </ul>
        </div>
        <p className="text-sm text-blue-200">Chalk-AI for Indian educators</p>
      </div>
      <div className="flex w-full flex-col items-center justify-center bg-gray-50 px-6 py-12 lg:w-1/2">
        <Card className="w-full max-w-sm">
          <CardHeader className="space-y-2 text-center">
            <CardTitle>
              {isSignUp ? "Create your account" : "Welcome back"}
            </CardTitle>
            <CardDescription>
              {isSignUp
                ? "Use your email and password to start with Chalk-AI."
                : "Sign in with your Neon Auth account."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form className="space-y-4" onSubmit={handleSubmit}>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  variant={mode === "sign-in" ? "default" : "outline"}
                  onClick={() => setMode("sign-in")}
                >
                  Sign in
                </Button>
                <Button
                  type="button"
                  variant={mode === "sign-up" ? "default" : "outline"}
                  onClick={() => setMode("sign-up")}
                >
                  Sign up
                </Button>
              </div>

              {isSignUp ? (
                <div className="space-y-1.5">
                  <label className="text-sm font-medium" htmlFor="name">
                    Full name
                  </label>
                  <Input
                    id="name"
                    autoComplete="name"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    required={isSignUp}
                  />
                </div>
              ) : null}

              <div className="space-y-1.5">
                <label className="text-sm font-medium" htmlFor="email">
                  Email
                </label>
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-medium" htmlFor="password">
                  Password
                </label>
                <Input
                  id="password"
                  type="password"
                  autoComplete={isSignUp ? "new-password" : "current-password"}
                  minLength={8}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                />
              </div>

              {error ? (
                <p className="text-sm text-red-600" role="alert">
                  {error}
                </p>
              ) : null}

              <Button className="w-full" disabled={isSubmitting} type="submit">
                {isSubmitting ? (
                  <Loader2Icon className="mr-2 h-4 w-4 animate-spin" />
                ) : null}
                {isSignUp ? "Create account" : "Sign in"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function getSafeRedirect(value: string | null) {
  if (!value?.startsWith("/") || value.startsWith("//")) {
    return "/dashboard";
  }

  return value;
}

function getErrorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}
