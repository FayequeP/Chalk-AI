"use client";

import { ClockIcon, DownloadIcon, XIcon } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

const IDLE_WARNING_MS = 25 * 60 * 1000; // 25 minutes
const IDLE_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes

export function SessionTimer({
  hasMessages,
  onExport,
  onSessionEnd,
}: {
  hasMessages: boolean;
  onExport: () => void;
  onSessionEnd: () => void;
}) {
  const [showWarning, setShowWarning] = useState(false);
  const [countdown, setCountdown] = useState(300); // 5 minutes in seconds
  const warningTimerRef = useRef<ReturnType<typeof setTimeout>>(null);
  const timeoutTimerRef = useRef<ReturnType<typeof setTimeout>>(null);
  const countdownRef = useRef<ReturnType<typeof setInterval>>(null);

  const clearTimers = useCallback(() => {
    if (warningTimerRef.current) clearTimeout(warningTimerRef.current);
    if (timeoutTimerRef.current) clearTimeout(timeoutTimerRef.current);
    if (countdownRef.current) clearInterval(countdownRef.current);
  }, []);

  const resetTimers = useCallback(() => {
    clearTimers();
    setShowWarning(false);
    setCountdown(300);

    if (!hasMessages) return;

    warningTimerRef.current = setTimeout(() => {
      setShowWarning(true);
      setCountdown(300);
      countdownRef.current = setInterval(() => {
        setCountdown((prev) => {
          if (prev <= 1) {
            clearTimers();
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }, IDLE_WARNING_MS);

    timeoutTimerRef.current = setTimeout(() => {
      clearTimers();
      onSessionEnd();
    }, IDLE_TIMEOUT_MS);
  }, [hasMessages, clearTimers, onSessionEnd]);

  // Reset on message activity
  useEffect(() => {
    resetTimers();
    return clearTimers;
  }, [hasMessages, resetTimers, clearTimers]);

  if (!showWarning) return null;

  const minutes = Math.floor(countdown / 60);
  const seconds = countdown % 60;

  return (
    <div
      className="flex items-center gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900"
      id="session-timeout-warning"
      role="alert"
    >
      <ClockIcon className="size-4 shrink-0" />
      <span className="flex-1">
        Your session will end in {minutes}:{seconds.toString().padStart(2, "0")}
        . Export your conversation if you need it.
      </span>
      <button
        className="flex items-center gap-1 rounded-md bg-amber-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-amber-700"
        id="session-timeout-export"
        onClick={onExport}
        type="button"
      >
        <DownloadIcon className="size-3" />
        Export PDF
      </button>
      <button
        aria-label="Dismiss timeout warning"
        className="rounded-md p-1 text-amber-600 hover:bg-amber-100"
        onClick={() => setShowWarning(false)}
        type="button"
      >
        <XIcon className="size-4" />
      </button>
    </div>
  );
}
