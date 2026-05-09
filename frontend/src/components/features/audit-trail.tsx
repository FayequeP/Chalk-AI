import type { AuditLogItem } from "@/lib/api-client";

export function AuditTrail({ items }: { items: AuditLogItem[] }) {
  if (items.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">No audit entries yet.</p>
    );
  }

  return (
    <ol className="space-y-3" aria-label="Audit trail">
      {items.map((item) => (
        <li key={item.id} className="rounded-2xl border bg-card p-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-medium">
              {item.action.replaceAll("_", " ")}
            </span>
            <time
              className="text-xs text-muted-foreground"
              dateTime={item.created_at}
            >
              {new Date(item.created_at).toLocaleString()}
            </time>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Teacher {item.teacher_id} · Student {item.pseudo_student_id}
          </p>
        </li>
      ))}
    </ol>
  );
}
