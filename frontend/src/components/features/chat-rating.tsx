"use client";

import { ThumbsDownIcon, ThumbsUpIcon } from "lucide-react";
import { useState } from "react";

import { chatRate } from "@/lib/api-client";

export function ChatRating({
  messageId,
  tenantId,
}: {
  messageId: string;
  tenantId: string;
}) {
  const [rated, setRated] = useState<"up" | "down" | null>(null);

  const handleRate = async (rating: "up" | "down") => {
    if (rated) return;
    setRated(rating);
    try {
      await chatRate(rating, tenantId);
    } catch {
      // Silent fail — rating is non-critical
    }
  };

  return (
    <div className="mt-2 flex gap-2">
      <button
        aria-label="Rate this response as helpful"
        className={`rounded-full p-1.5 transition ${
          rated === "up"
            ? "bg-green-100 text-green-600"
            : "text-gray-400 hover:bg-gray-100 hover:text-gray-600"
        }`}
        disabled={rated !== null}
        id={`rate-up-${messageId}`}
        onClick={() => handleRate("up")}
        type="button"
      >
        <ThumbsUpIcon className="size-3.5" />
      </button>
      <button
        aria-label="Rate this response as not helpful"
        className={`rounded-full p-1.5 transition ${
          rated === "down"
            ? "bg-amber-100 text-amber-600"
            : "text-gray-400 hover:bg-gray-100 hover:text-gray-600"
        }`}
        disabled={rated !== null}
        id={`rate-down-${messageId}`}
        onClick={() => handleRate("down")}
        type="button"
      >
        <ThumbsDownIcon className="size-3.5" />
      </button>
    </div>
  );
}
