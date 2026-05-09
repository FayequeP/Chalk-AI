"use client";

import { CopyIcon, LinkIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { SavedContentItem } from "@/lib/api-client";
import { showSuccess } from "@/lib/toast-utils";

export function ShareDialog({
  item,
  onOpenChange,
  open,
}: {
  item: SavedContentItem | null;
  onOpenChange: (open: boolean) => void;
  open: boolean;
}) {
  const token = item?.share_token;
  const shareUrl = token
    ? `${typeof window === "undefined" ? "" : window.location.origin}/materials?token=${token}`
    : "";
  const copy = async () => {
    if (!shareUrl) return;
    await navigator.clipboard.writeText(shareUrl);
    showSuccess("Copied!", { description: "Share link copied to clipboard." });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <LinkIcon className="size-4" />
            Share with Students
          </DialogTitle>
          <DialogDescription>
            This link is institution-scoped and expires in 7 days by default.
          </DialogDescription>
        </DialogHeader>
        <div className="rounded-lg border border-border bg-muted/30 p-3 text-sm break-all">
          {shareUrl || "Generate a share link first."}
        </div>
        {item?.expires_at ? (
          <p className="text-sm text-muted-foreground">
            Expires {new Date(item.expires_at).toLocaleString()}
          </p>
        ) : null}
        <DialogFooter>
          <Button type="button" onClick={copy} disabled={!shareUrl}>
            <CopyIcon className="size-4" />
            Copy link
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
