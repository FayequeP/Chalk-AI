"use client";

import { TagIcon } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { updateDocumentMetadata } from "@/lib/api-client";
import { showError, showSuccess } from "@/lib/toast-utils";

const BOARDS = ["CBSE", "ICSE", "State Board", "IB", "IGCSE"];
const GRADES = [
  "1",
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
  "10",
  "11",
  "12",
  "Undergraduate",
  "Postgraduate",
];

interface TagEditorProps {
  documentId: string;
  currentMetadata: {
    board: string | null;
    subject: string | null;
    grade: string | null;
    chapter: string | null;
  };
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved?: () => void;
}

export function TagEditor({
  documentId,
  currentMetadata,
  open,
  onOpenChange,
  onSaved,
}: TagEditorProps) {
  const [board, setBoard] = useState(currentMetadata.board ?? "");
  const [subject, setSubject] = useState(currentMetadata.subject ?? "");
  const [grade, setGrade] = useState(currentMetadata.grade ?? "");
  const [chapter, setChapter] = useState(currentMetadata.chapter ?? "");
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    try {
      await updateDocumentMetadata(documentId, {
        board: board || null,
        subject: subject || null,
        grade: grade || null,
        chapter: chapter || null,
      });
      showSuccess("Metadata saved.");
      onOpenChange(false);
      onSaved?.();
    } catch (err: unknown) {
      showError(err instanceof Error ? err.message : "Failed to save metadata");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <TagIcon className="size-4" />
            Edit Tags
          </DialogTitle>
          <DialogDescription>
            Add metadata to help organize and search this document.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor="board">Board</Label>
            <Select value={board} onValueChange={setBoard}>
              <SelectTrigger id="board">
                <SelectValue placeholder="Select board..." />
              </SelectTrigger>
              <SelectContent>
                {BOARDS.map((b) => (
                  <SelectItem key={b} value={b}>
                    {b}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="subject">Subject</Label>
            <Input
              id="subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="e.g. Mathematics"
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="grade">Grade</Label>
            <Select value={grade} onValueChange={setGrade}>
              <SelectTrigger id="grade">
                <SelectValue placeholder="Select grade..." />
              </SelectTrigger>
              <SelectContent>
                {GRADES.map((g) => (
                  <SelectItem key={g} value={g}>
                    {g}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="chapter">Chapter</Label>
            <Input
              id="chapter"
              value={chapter}
              onChange={(e) => setChapter(e.target.value)}
              placeholder="e.g. Quadratic Equations"
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={saving}>
            {saving ? "Saving..." : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
