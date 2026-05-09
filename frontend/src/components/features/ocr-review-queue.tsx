"use client";

import { CheckIcon, PencilIcon } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { OcrReviewItem } from "@/lib/api-client";

export function OcrReviewQueue({
  items,
  onAccept,
  onCorrect,
}: {
  items: OcrReviewItem[];
  onAccept: (id: string) => Promise<void>;
  onCorrect: (id: string, correction: string) => Promise<void>;
}) {
  const pending = useMemo(
    () => items.filter((item) => item.status === "pending"),
    [items],
  );
  const [index, setIndex] = useState(0);
  const item = pending[index];
  const [correction, setCorrection] = useState("");

  useEffect(() => {
    setCorrection(item?.extracted_text ?? "");
  }, [item]);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (!item) return;
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (event.key === "Enter") void onAccept(item.id);
      if (event.key.toLowerCase() === "e") {
        const input = document.getElementById("ocr-correction");
        input?.focus();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [item, onAccept]);

  if (!item) {
    return (
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
        All handwriting segments reviewed ✓
      </div>
    );
  }

  return (
    <div className="space-y-4 rounded-3xl border bg-card p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-medium">OCR review queue</h2>
        <p className="text-sm text-muted-foreground">
          Segment {index + 1} of {pending.length}
        </p>
      </div>
      <div className="rounded-2xl bg-muted p-4 text-center text-sm text-muted-foreground">
        {item.image_url ? (
          <div
            role="img"
            aria-label="Flagged handwriting segment"
            className="mx-auto h-48 max-w-xl rounded-xl bg-contain bg-center bg-no-repeat"
            style={{ backgroundImage: `url(${item.image_url})` }}
          />
        ) : (
          "Handwriting image unavailable"
        )}
      </div>
      <div className="space-y-2">
        <p className="text-xs font-medium uppercase text-muted-foreground">
          OCR interpretation
        </p>
        <Input
          id="ocr-correction"
          value={correction}
          onChange={(event) => setCorrection(event.target.value)}
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={() => onAccept(item.id)}>
          <CheckIcon className="size-4" /> Accept
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => onCorrect(item.id, correction)}
        >
          <PencilIcon className="size-4" /> Correct
        </Button>
        {index + 1 < pending.length ? (
          <Button
            type="button"
            variant="ghost"
            onClick={() => setIndex((current) => current + 1)}
          >
            Next segment
          </Button>
        ) : null}
      </div>
      <p className="text-xs text-muted-foreground">
        Shortcuts: Enter accepts, E edits.
      </p>
    </div>
  );
}
