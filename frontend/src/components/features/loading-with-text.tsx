import { cn } from "@/lib/utils";

import { LoadingSpinner } from "./loading-spinner";

type LoadingWithTextProps = {
  className?: string;
  message?: string;
};

export function LoadingWithText({
  className,
  message = "Loading your workspace",
}: LoadingWithTextProps) {
  return (
    <div
      aria-busy="true"
      aria-live="polite"
      className={cn(
        "inline-flex min-h-11 items-center gap-3 rounded-full border border-border bg-card px-4 py-2 text-sm text-muted-foreground",
        className,
      )}
      role="status"
    >
      <LoadingSpinner />
      <span>{message}</span>
    </div>
  );
}
