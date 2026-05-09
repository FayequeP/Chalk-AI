"use client";

import { toast } from "sonner";

type ToastOptions = {
  description?: string;
  errorId?: string;
};

function announce(message: string, politeness: "assertive" | "polite") {
  if (typeof document === "undefined") {
    return;
  }

  const liveRegion = document.createElement("div");
  liveRegion.className = "toast-live-region";
  liveRegion.setAttribute("aria-live", politeness);
  liveRegion.setAttribute(
    "role",
    politeness === "assertive" ? "alert" : "status",
  );
  liveRegion.textContent = message;
  document.body.appendChild(liveRegion);
  window.setTimeout(() => liveRegion.remove(), 4000);
}

export function showSuccess(message: string, options: ToastOptions = {}) {
  announce(message, "polite");
  return toast.success(message, {
    description: options.description,
    duration: 3000,
    closeButton: true,
  });
}

export function showError(message: string, options: ToastOptions = {}) {
  announce(message, "assertive");
  if (options.errorId) {
    const inlineError = document.getElementById(options.errorId);
    if (inlineError) {
      inlineError.textContent = options.description ?? message;
      inlineError.setAttribute("role", "alert");
      inlineError.setAttribute("aria-live", "assertive");
    }
  }

  return toast.error(message, {
    description: options.description,
    duration: Number.POSITIVE_INFINITY,
    closeButton: true,
  });
}

export function showWarning(message: string, options: ToastOptions = {}) {
  announce(message, "polite");
  return toast.warning(message, {
    description: options.description,
    duration: Number.POSITIVE_INFINITY,
    closeButton: true,
  });
}
