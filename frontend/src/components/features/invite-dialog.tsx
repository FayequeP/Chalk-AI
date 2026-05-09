"use client";

import {
  CopyIcon,
  LinkIcon,
  Loader2Icon,
  PlusIcon,
  RefreshCwIcon,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { createInvite, listInvites } from "@/lib/api-client";
import { showError, showSuccess } from "@/lib/toast-utils";

type Invite = {
  id: string;
  token?: string;
  expires_at: string;
  created_at: string;
  revoked_at: string | null;
};

function timeRemaining(expiresAt: string): string {
  const diff = new Date(expiresAt).getTime() - Date.now();
  if (diff <= 0) return "Expired";
  const hours = Math.floor(diff / (1000 * 60 * 60));
  const mins = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
  if (hours > 0) return `${hours}h ${mins}m remaining`;
  return `${mins}m remaining`;
}

export function InviteDialog() {
  const [open, setOpen] = useState(false);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [loading, setLoading] = useState(false);
  const [latestToken, setLatestToken] = useState("");
  const [copied, setCopied] = useState(false);

  const joinUrl = (token: string) => `${window.location.origin}/join/${token}`;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await listInvites();
      setInvites(data);
    } catch {
      showError("Failed to load invites");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) load();
  }, [open, load]);

  const handleCreate = async () => {
    setLoading(true);
    try {
      const { data } = await createInvite();
      setLatestToken(data.token);
      setInvites((prev) => [data, ...prev]);
    } catch {
      showError("Failed to create invite");
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async (token: string) => {
    try {
      await navigator.clipboard.writeText(joinUrl(token));
      setCopied(true);
      showSuccess("Link copied to clipboard");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showError("Failed to copy");
    }
  };

  return (
    <Dialog onOpenChange={setOpen} open={open}>
      <DialogTrigger asChild>
        <Button>
          <PlusIcon className="mr-2 size-4" />
          Invite Students
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-lg rounded-2xl">
        <DialogHeader>
          <DialogTitle className="type-h3">Invite Students</DialogTitle>
          <DialogDescription>
            Generate a shareable link for students to join your class.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="flex gap-2">
            <Button
              className="w-full"
              disabled={loading}
              onClick={handleCreate}
              variant="outline"
            >
              {loading && !latestToken ? (
                <Loader2Icon className="mr-2 size-4 animate-spin" />
              ) : (
                <RefreshCwIcon className="mr-2 size-4" />
              )}
              Generate New Link
            </Button>
          </div>

          {latestToken && (
            <div className="space-y-2">
              <label className="text-sm font-medium" htmlFor="new-invite-link">
                New invite link
              </label>
              <div className="flex gap-2">
                <Input
                  id="new-invite-link"
                  readOnly
                  value={joinUrl(latestToken)}
                />
                <Button
                  onClick={() => handleCopy(latestToken)}
                  size="icon"
                  variant="outline"
                >
                  {copied ? (
                    <span className="text-xs">Copied</span>
                  ) : (
                    <CopyIcon className="size-4" />
                  )}
                </Button>
              </div>
            </div>
          )}

          <div>
            <p className="mb-2 text-sm font-medium">Active invites</p>
            {loading && invites.length === 0 ? (
              <div className="flex h-20 items-center justify-center">
                <Loader2Icon className="size-5 animate-spin text-muted-foreground" />
              </div>
            ) : invites.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No invites yet. Generate one to get started.
              </p>
            ) : (
              <div className="space-y-2">
                {invites.map((invite) => {
                  const expired =
                    new Date(invite.expires_at).getTime() < Date.now();
                  const token = invite.token;
                  return (
                    <div
                      className={`flex items-center justify-between rounded-xl border p-3 ${expired ? "opacity-60" : ""}`}
                      key={invite.id}
                    >
                      <div className="flex items-center gap-2">
                        <LinkIcon className="size-4 text-muted-foreground" />
                        {token ? (
                          <span className="text-sm font-mono">
                            {token.slice(0, 12)}...
                          </span>
                        ) : (
                          <span className="text-sm text-muted-foreground">
                            Invite
                          </span>
                        )}
                        <span className="text-xs text-muted-foreground">
                          {timeRemaining(invite.expires_at)}
                        </span>
                      </div>
                      {token && (
                        <Button
                          onClick={() => handleCopy(token)}
                          size="sm"
                          variant="ghost"
                        >
                          <CopyIcon className="size-4" />
                        </Button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
