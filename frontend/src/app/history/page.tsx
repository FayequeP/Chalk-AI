"use client";

import { useEffect, useState } from "react";

import { AuditTrail } from "@/components/features/audit-trail";
import { StatusBadge } from "@/components/features/status-badge";
import { AppShell } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  type AuditLogItem,
  type GradingSessionItem,
  getGradingAudit,
  getGradingHistory,
} from "@/lib/api-client";
import { showError } from "@/lib/toast-utils";

const PAGE_SIZE = 25;

export default function HistoryPage() {
  const [items, setItems] = useState<GradingSessionItem[]>([]);
  const [audit, setAudit] = useState<Record<string, AuditLogItem[]>>({});
  const [status, setStatus] = useState("");
  const [subject, setSubject] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);

  useEffect(() => {
    void getGradingHistory({
      status: status || undefined,
      subject: subject || undefined,
      date_from: dateFrom || undefined,
      date_to: dateTo || undefined,
      limit: PAGE_SIZE,
      offset: page * PAGE_SIZE,
    })
      .then((response) => {
        setItems(response.data.items);
        setTotal(response.data.total);
      })
      .catch((error) =>
        showError(
          error instanceof Error ? error.message : "Failed to load history",
        ),
      );
  }, [status, subject, dateFrom, dateTo, page]);

  const toggleAudit = async (id: string) => {
    if (audit[id]) {
      setAudit((current) => {
        const next = { ...current };
        delete next[id];
        return next;
      });
      return;
    }
    const response = await getGradingAudit(id);
    setAudit((current) => ({ ...current, [id]: response.data.items }));
  };

  return (
    <AppShell activeHref="/history" title="History" userRole="teacher">
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold">Grading history</h1>
          <p className="text-sm text-muted-foreground">
            Review past sessions, decisions, and pseudonymized audit trails.
          </p>
        </div>
        <div className="grid gap-3 md:grid-cols-4">
          <Input
            placeholder="Subject"
            value={subject}
            onChange={(e) => {
              setPage(0);
              setSubject(e.target.value);
            }}
          />
          <Input
            type="date"
            value={dateFrom}
            onChange={(e) => {
              setPage(0);
              setDateFrom(e.target.value);
            }}
            aria-label="Filter from date"
          />
          <Input
            type="date"
            value={dateTo}
            onChange={(e) => {
              setPage(0);
              setDateTo(e.target.value);
            }}
            aria-label="Filter to date"
          />
          <select
            className="h-8 rounded-lg border border-input bg-transparent px-2.5 text-sm"
            value={status}
            onChange={(e) => {
              setPage(0);
              setStatus(e.target.value);
            }}
            aria-label="Filter by status"
          >
            <option value="">All statuses</option>
            <option value="approved">Approved</option>
            <option value="edited">Edited</option>
            <option value="rejected">Rejected</option>
            <option value="pending_review">Pending</option>
          </select>
        </div>
        {items.length === 0 ? (
          <div className="rounded-3xl border bg-card p-6 text-sm text-muted-foreground">
            No grading history yet.
          </div>
        ) : (
          <div className="space-y-3">
            {items.map((item) => (
              <div key={item.id} className="rounded-3xl border bg-card p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-medium">
                      {item.rubric_name ?? "Grading session"}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {new Date(item.created_at).toLocaleString()} ·{" "}
                      {item.total_score ?? "—"}/{item.max_score ?? "—"}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={item.status} />
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => toggleAudit(item.id)}
                    >
                      {audit[item.id] ? "Hide audit" : "View audit"}
                    </Button>
                  </div>
                </div>
                {audit[item.id] ? (
                  <div className="mt-4 border-t pt-4">
                    <AuditTrail items={audit[item.id]} />
                  </div>
                ) : null}
              </div>
            ))}
            <div className="flex items-center justify-between pt-2">
              <p className="text-sm text-muted-foreground">
                Page {page + 1} of {Math.max(1, Math.ceil(total / PAGE_SIZE))}
              </p>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page === 0}
                  onClick={() => setPage((current) => Math.max(0, current - 1))}
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={(page + 1) * PAGE_SIZE >= total}
                  onClick={() => setPage((current) => current + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
