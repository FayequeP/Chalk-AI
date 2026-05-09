"use client";

import { CloudUploadIcon, Loader2Icon } from "lucide-react";
import { useCallback, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { uploadDocument } from "@/lib/api-client";
import { showError, showSuccess } from "@/lib/toast-utils";

const ALLOWED_TYPES = [
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "text/plain",
  "image/jpeg",
  "image/png",
];

const ALLOWED_EXTENSIONS = [".pdf", ".docx", ".txt", ".jpg", ".jpeg", ".png"];

const MAX_SIZE = 50 * 1024 * 1024;

function isAllowedFile(file: File): boolean {
  if (ALLOWED_TYPES.includes(file.type)) return true;
  return ALLOWED_EXTENSIONS.some((ext) =>
    file.name.toLowerCase().endsWith(ext),
  );
}

interface UploadDropzoneProps {
  onUploadComplete?: () => void;
}

export function UploadDropzone({ onUploadComplete }: UploadDropzoneProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duplicateDialog, setDuplicateDialog] = useState<{
    open: boolean;
    file: File | null;
    duplicateId: string | null;
  }>({ open: false, file: null, duplicateId: null });
  const inputRef = useRef<HTMLInputElement>(null);

  const handleUpload = useCallback(
    async (file: File, force: boolean = false) => {
      if (!isAllowedFile(file)) {
        showError(
          "Unsupported format. Please upload PDF, DOCX, TXT, JPEG, or PNG.",
        );
        return;
      }
      if (file.size > MAX_SIZE) {
        showError("File too large. Maximum size is 50MB.");
        return;
      }

      setIsUploading(true);
      setProgress(0);

      try {
        const result = await uploadDocument(
          file,
          (percent) => {
            setProgress(percent);
          },
          force,
        );

        if (result.duplicate_warning) {
          setDuplicateDialog({
            open: true,
            file,
            duplicateId: result.duplicate_id ?? null,
          });
          setIsUploading(false);
          return;
        }

        showSuccess(`"${file.name}" uploaded successfully.`, {
          description: "Document is being processed...",
        });
        onUploadComplete?.();
      } catch (err: unknown) {
        showError(err instanceof Error ? err.message : "Upload failed");
      } finally {
        setIsUploading(false);
        setProgress(0);
      }
    },
    [onUploadComplete],
  );

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragging(false);
      const files = e.dataTransfer.files;
      if (files.length > 0) {
        handleUpload(files[0]);
      }
    },
    [handleUpload],
  );

  const onDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const onDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const onFileSelect = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = e.target.files;
      if (files && files.length > 0) {
        handleUpload(files[0]);
      }
      e.target.value = "";
    },
    [handleUpload],
  );

  return (
    <>
      <button
        type="button"
        className={
          "flex w-full flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed p-8 text-left transition-colors " +
          (isDragging
            ? "border-primary bg-primary/5"
            : "border-border bg-muted/50 hover:bg-muted")
        }
        onDragLeave={onDragLeave}
        onDragOver={onDragOver}
        onDrop={onDrop}
        onClick={() => inputRef.current?.click()}
        aria-label="Upload document. Click or drag and drop a file here."
      >
        {isUploading ? (
          <div className="flex w-full flex-col items-center gap-3">
            <Loader2Icon className="size-8 animate-spin text-primary" />
            <div className="w-full max-w-xs">
              <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-primary transition-all duration-200"
                  style={{ width: `${progress}%` }}
                  aria-valuemax={100}
                  aria-valuemin={0}
                  aria-valuenow={progress}
                  role="progressbar"
                />
              </div>
              <p className="mt-1 text-center text-xs text-muted-foreground">
                {progress}%
              </p>
            </div>
          </div>
        ) : (
          <>
            <CloudUploadIcon className="size-10 text-muted-foreground" />
            <div className="text-center">
              <p className="text-sm font-medium text-foreground">
                Click to upload or drag and drop
              </p>
              <p className="text-xs text-muted-foreground">
                PDF, DOCX, TXT, JPEG, PNG (max 50MB)
              </p>
            </div>
          </>
        )}
      </button>

      <input
        ref={inputRef}
        type="file"
        className="hidden"
        accept=".pdf,.docx,.txt,.jpg,.jpeg,.png"
        onChange={onFileSelect}
      />

      <Dialog
        open={duplicateDialog.open}
        onOpenChange={(open) => {
          if (!open)
            setDuplicateDialog({ open: false, file: null, duplicateId: null });
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Duplicate Document</DialogTitle>
            <DialogDescription>
              This document appears to already exist in your library. Upload
              anyway?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() =>
                setDuplicateDialog({
                  open: false,
                  file: null,
                  duplicateId: null,
                })
              }
            >
              Cancel
            </Button>
            <Button
              onClick={() => {
                if (duplicateDialog.file) {
                  setDuplicateDialog({
                    open: false,
                    file: null,
                    duplicateId: null,
                  });
                  handleUpload(duplicateDialog.file, true);
                }
              }}
            >
              Upload Anyway
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
