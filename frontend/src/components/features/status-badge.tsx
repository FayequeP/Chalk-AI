import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const STATUS_LABELS = {
  draft: "Draft",
  pending_review: "Pending",
  approved: "Approved",
  edited: "Edited",
  rejected: "Rejected",
} as const;

const STATUS_CLASSES = {
  draft: "bg-muted text-muted-foreground",
  pending_review:
    "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200",
  approved:
    "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200",
  edited: "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-200",
  rejected: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200",
} as const;

type Status = keyof typeof STATUS_LABELS;

export function StatusBadge({ status }: { status: Status }) {
  return (
    <Badge className={cn("border-transparent", STATUS_CLASSES[status])}>
      {STATUS_LABELS[status]}
    </Badge>
  );
}
