"use client";

import { useEffect, useRef, useState } from "react";

const REVIEW_FOCUS = ["Score", "Feedback", "Citations"];

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function AntiRubberStampTimer({
  seconds = 5,
  onReady,
}: {
  seconds?: number;
  onReady?: () => void;
}) {
  const [remaining, setRemaining] = useState(seconds);
  const [reviewStartedAt, setReviewStartedAt] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;

  useEffect(() => {
    setReducedMotion(prefersReducedMotion());
  }, []);

  useEffect(() => {
    const reset = () => setReviewStartedAt(Date.now());
    window.addEventListener("scroll", reset, { passive: true });
    window.addEventListener("pointerdown", reset);
    window.addEventListener("keydown", reset);
    return () => {
      window.removeEventListener("scroll", reset);
      window.removeEventListener("pointerdown", reset);
      window.removeEventListener("keydown", reset);
    };
  }, []);

  useEffect(() => {
    setRemaining(seconds);
    const started = reviewStartedAt || Date.now();
    const interval = window.setInterval(() => {
      const elapsed = Math.floor((Date.now() - started) / 1000);
      const next = Math.max(0, seconds - elapsed);
      setRemaining(next);
      if (next === 0) {
        window.clearInterval(interval);
        onReadyRef.current?.();
      }
    }, 250);
    return () => window.clearInterval(interval);
  }, [seconds, reviewStartedAt]);

  const progress = ((seconds - remaining) / seconds) * 100;
  const focus =
    REVIEW_FOCUS[Math.min(REVIEW_FOCUS.length - 1, seconds - remaining)];

  return (
    <span className="inline-flex items-center gap-2" aria-live="polite">
      {reducedMotion ? null : (
        <span
          className="size-4 rounded-full border-2 border-primary/20"
          style={{
            background: `conic-gradient(var(--primary) ${progress}%, transparent 0)`,
          }}
          aria-hidden="true"
        />
      )}
      {remaining > 0 ? `${remaining}s review ${focus}` : "Ready"}
    </span>
  );
}
