"use client";

import { BotIcon, UserIcon } from "lucide-react";

import { CitationChip } from "@/components/features/citation-chip";
import type { CitationItem } from "@/lib/api-client";

import { ChatRating } from "./chat-rating";

export type ChatMessageData = {
  id: string;
  role: "user" | "assistant";
  content: string;
  citations?: CitationItem[];
  timestamp: string;
  isStreaming?: boolean;
};

export function ChatMessage({
  message,
  tenantId,
}: {
  message: ChatMessageData;
  tenantId: string;
}) {
  const isUser = message.role === "user";

  return (
    <div
      className={`flex gap-3 ${isUser ? "flex-row-reverse" : "flex-row"}`}
      id={`chat-msg-${message.id}`}
    >
      {/* Avatar */}
      <div
        className={`flex size-8 shrink-0 items-center justify-center rounded-full ${
          isUser
            ? "bg-violet-100 text-violet-700"
            : "bg-gray-100 text-gray-600"
        }`}
      >
        {isUser ? (
          <UserIcon className="size-4" />
        ) : (
          <BotIcon className="size-4" />
        )}
      </div>

      {/* Bubble */}
      <div
        className={`max-w-[80%] rounded-2xl px-4 py-3 ${
          isUser
            ? "bg-violet-600 text-white"
            : "border border-gray-200 bg-white text-gray-900"
        }`}
      >
        <p className="whitespace-pre-wrap text-sm leading-relaxed">
          {message.content}
          {message.isStreaming ? (
            <span className="ml-1 inline-block animate-pulse">▌</span>
          ) : null}
        </p>

        {/* Citations */}
        {!isUser && message.citations && message.citations.length > 0 ? (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {message.citations.map((c, i) => (
              <CitationChip citation={c} key={`${c.source_document}-${i}`} />
            ))}
          </div>
        ) : null}

        {/* Rating (AI messages only, not while streaming) */}
        {!isUser && !message.isStreaming ? (
          <ChatRating messageId={message.id} tenantId={tenantId} />
        ) : null}
      </div>
    </div>
  );
}
