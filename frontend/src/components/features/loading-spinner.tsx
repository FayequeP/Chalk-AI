import { Loader2Icon } from "lucide-react";

import { cn } from "@/lib/utils";

type LoadingSpinnerProps = {
  className?: string;
  label?: string;
};

export function LoadingSpinner({
  className,
  label = "Loading",
}: LoadingSpinnerProps) {
  return (
    <span
      aria-busy="true"
      aria-live="polite"
      aria-label={label}
      className={cn("inline-flex items-center justify-center", className)}
      role="status"
    >
      <Loader2Icon className="size-4 animate-spin text-primary motion-reduce:animate-none" />
      <span className="sr-only">{label}</span>
    </span>
  );
}
