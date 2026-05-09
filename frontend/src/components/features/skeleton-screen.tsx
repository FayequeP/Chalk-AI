import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

type SkeletonScreenProps = {
  className?: string;
  rows?: number;
};

export function SkeletonScreen({ className, rows = 3 }: SkeletonScreenProps) {
  const rowKeys = Array.from(
    { length: rows },
    (_, itemIndex) => `row-${itemIndex + 1}`,
  );

  return (
    <div
      aria-busy="true"
      aria-live="polite"
      className={cn(
        "flex w-full flex-col gap-4 rounded-3xl border border-border bg-card p-6",
        className,
      )}
      role="status"
    >
      <Skeleton className="h-10 w-48 rounded-full" />
      <Skeleton className="h-24 w-full rounded-2xl" />
      <div className="space-y-3">
        {rowKeys.map((rowKey) => (
          <Skeleton className="h-5 w-full rounded-full" key={rowKey} />
        ))}
      </div>
    </div>
  );
}
