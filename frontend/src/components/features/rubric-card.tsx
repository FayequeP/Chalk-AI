"use client";

import { CopyIcon, PencilIcon, Trash2Icon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { RubricItem } from "@/lib/api-client";

function formatLastUsed(value: string | null) {
  return value ? new Date(value).toLocaleDateString() : "Never";
}

export function RubricCard({
  rubric,
  onEdit,
  onDuplicate,
  onDelete,
}: {
  rubric: RubricItem;
  onEdit: (rubric: RubricItem) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  return (
    <Card className="h-full">
      <CardHeader>
        <div className="flex items-start justify-between gap-2">
          <CardTitle>{rubric.name}</CardTitle>
          <Badge variant={rubric.is_template ? "secondary" : "outline"}>
            {rubric.is_template ? "Template" : rubric.format.replace("_", " ")}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm text-muted-foreground">
          {rubric.description || "Reusable grading rubric"}
        </p>
        <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
          <span>{rubric.criteria.length} criteria</span>
          {rubric.subject ? <span>· {rubric.subject}</span> : null}
          <span>
            · Updated {new Date(rubric.updated_at).toLocaleDateString()}
          </span>
          <span>· Last used {formatLastUsed(rubric.last_used_at)}</span>
        </div>
        <div className="flex flex-wrap gap-2 pt-1">
          <Button size="sm" variant="outline" onClick={() => onEdit(rubric)}>
            <PencilIcon className="size-3.5" /> Edit
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => onDuplicate(rubric.id)}
          >
            <CopyIcon className="size-3.5" /> Duplicate
          </Button>
          {!rubric.is_template && (
            <Button
              size="sm"
              variant="destructive"
              onClick={() => onDelete(rubric.id)}
            >
              <Trash2Icon className="size-3.5" /> Delete
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
