"use client";

import { useEffect } from "react";

type EncouragementHeaderProps = {
  scorePct: number;
};

type TierConfig = {
  emoji: string;
  headline: string;
  message: string;
  className: string;
};

function getTier(pct: number): TierConfig {
  if (pct > 70) {
    return {
      emoji: "🎉",
      headline: "Great work!",
      message: "You've shown excellent understanding of the material. Keep it up!",
      className:
        "bg-gradient-to-r from-violet-600 to-purple-500 text-white",
    };
  }
  if (pct >= 50) {
    return {
      emoji: "💪",
      headline: "Good progress!",
      message:
        "You're on the right track. Review the areas below to strengthen your understanding.",
      className: "bg-amber-50 text-amber-900 border border-amber-200",
    };
  }
  return {
    emoji: "🌟",
    headline: "Keep going!",
    message:
      "Every step forward counts. Check the suggested materials to help you improve.",
    className: "bg-sky-50 text-sky-900 border border-sky-200",
  };
}

export function EncouragementHeader({ scorePct }: EncouragementHeaderProps) {
  const tier = getTier(scorePct);

  useEffect(() => {
    if (scorePct <= 70) return;
    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (prefersReduced) return;

    let cancelled = false;
    import("canvas-confetti").then((mod) => {
      if (cancelled) return;
      const confetti = mod.default;
      confetti({
        particleCount: 80,
        spread: 70,
        origin: { y: 0.3 },
        disableForReducedMotion: true,
      });
    });
    return () => {
      cancelled = true;
    };
  }, [scorePct]);

  return (
    <div className={`rounded-2xl px-6 py-5 ${tier.className}`}>
      <p className="text-3xl" aria-hidden="true">
        {tier.emoji}
      </p>
      <h2 className="mt-2 text-xl font-bold">{tier.headline}</h2>
      <p className="mt-1 text-sm opacity-90">{tier.message}</p>
    </div>
  );
}
