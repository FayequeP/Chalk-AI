"use client";

import { DownloadIcon, LockIcon, SendIcon } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import type { CitationItem } from "@/lib/api-client";
import { chatExportPdf, chatKbStatus } from "@/lib/api-client";

import type { ChatMessageData } from "./chat-message";
import { ChatMessage } from "./chat-message";
import { SessionTimer } from "./session-timer";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000";

export function EphemeralChat() {
  const { user } = useAuth();
  const tenantId = user?.tenant_id ?? "";

  const [messages, setMessages] = useState<ChatMessageData[]>([]);
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [hasKb, setHasKb] = useState<boolean | null>(null); // null = loading
  const [showNudge, setShowNudge] = useState(false);
  const [nudgeShown, setNudgeShown] = useState(false);
  const [sessionEnded, setSessionEnded] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Check KB status on mount
  useEffect(() => {
    chatKbStatus()
      .then((res) => setHasKb(res.data.has_content))
      .catch(() => setHasKb(false));
  }, []);

  // Scroll to bottom on new messages
  // biome-ignore lint/correctness/useExhaustiveDependencies: rerun when message objects change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Export nudge after 3+ messages (shown once)
  useEffect(() => {
    const userMessages = messages.filter((m) => m.role === "user").length;
    if (userMessages >= 3 && !nudgeShown) {
      setShowNudge(true);
      setNudgeShown(true);
      setTimeout(() => setShowNudge(false), 10000);
    }
  }, [messages, nudgeShown]);

  // beforeunload warning
  useEffect(() => {
    if (messages.length === 0) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [messages.length]);

  const handleExport = useCallback(async () => {
    if (messages.length === 0) return;
    try {
      const exportMessages = messages.map((m) => ({
        role: m.role,
        content: m.content,
        timestamp: m.timestamp,
      }));
      const blob = await chatExportPdf(exportMessages);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "chalk-ai-chat-export.pdf";
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      // Silent fail for export
    }
  }, [messages]);

  const handleSessionEnd = useCallback(() => {
    setSessionEnded(true);
    setMessages([]);
  }, []);

  const sendMessage = async () => {
    const question = input.trim();
    if (!question || isStreaming || sessionEnded) return;

    const userMsg: ChatMessageData = {
      id: `user-${Date.now()}`,
      role: "user",
      content: question,
      timestamp: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setIsStreaming(true);

    const assistantId = `assistant-${Date.now()}`;
    const assistantMsg: ChatMessageData = {
      id: assistantId,
      role: "assistant",
      content: "",
      citations: [],
      timestamp: new Date().toISOString(),
      isStreaming: true,
    };
    setMessages((prev) => [...prev, assistantMsg]);

    try {
      const response = await fetch(`${API_BASE_URL}/api/chat/message`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ question }),
      });

      if (!response.ok || !response.body) {
        throw new Error("Stream failed");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          if (line.startsWith("data: ")) {
            try {
              const event = JSON.parse(line.slice(6));
              if (event.type === "token") {
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === assistantId
                      ? { ...m, content: m.content + event.content }
                      : m,
                  ),
                );
              } else if (event.type === "citations") {
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === assistantId
                      ? { ...m, citations: event.data as CitationItem[] }
                      : m,
                  ),
                );
              } else if (event.type === "no_kb") {
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === assistantId ? { ...m, content: event.content } : m,
                  ),
                );
              } else if (event.type === "error") {
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === assistantId ? { ...m, content: event.content } : m,
                  ),
                );
              }
            } catch {
              // Skip malformed SSE lines
            }
          }
        }
      }
    } catch {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? { ...m, content: "Something went wrong. Please try again." }
            : m,
        ),
      );
    }

    // Mark streaming done
    setMessages((prev) =>
      prev.map((m) =>
        m.id === assistantId ? { ...m, isStreaming: false } : m,
      ),
    );
    setIsStreaming(false);
    inputRef.current?.focus();
  };

  // Session ended screen
  if (sessionEnded) {
    return (
      <div className="flex h-[60vh] flex-col items-center justify-center gap-4 text-center">
        <div className="rounded-full bg-violet-100 p-4">
          <LockIcon className="size-8 text-violet-600" />
        </div>
        <h2 className="text-xl font-semibold text-gray-900">Session ended</h2>
        <p className="text-sm text-gray-500">
          Start a new conversation anytime.
        </p>
        <button
          className="rounded-lg bg-violet-600 px-6 py-2.5 text-sm font-medium text-white transition hover:bg-violet-700"
          id="new-session-btn"
          onClick={() => {
            setSessionEnded(false);
            setMessages([]);
            setNudgeShown(false);
          }}
          type="button"
        >
          New Conversation
        </button>
      </div>
    );
  }

  const kbLoading = hasKb === null;
  const kbEmpty = hasKb === false;

  return (
    <div className="flex h-[calc(100vh-8rem)] flex-col">
      {/* Session timer */}
      <SessionTimer
        hasMessages={messages.length > 0}
        onExport={handleExport}
        onSessionEnd={handleSessionEnd}
      />

      {/* Export nudge */}
      {showNudge ? (
        <div
          className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs text-blue-800"
          id="export-nudge"
          role="status"
        >
          💡 Remember: this conversation won&apos;t be saved. Tap Export to keep
          a copy.
        </div>
      ) : null}

      {/* Messages area */}
      <div className="flex-1 space-y-4 overflow-y-auto py-4">
        {kbLoading ? (
          <div className="flex justify-center py-12">
            <div className="size-6 animate-spin rounded-full border-2 border-violet-600 border-t-transparent" />
          </div>
        ) : kbEmpty ? (
          <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
            <div className="rounded-full bg-gray-100 p-3">
              <LockIcon className="size-6 text-gray-400" />
            </div>
            <p className="text-sm font-medium text-gray-600">
              Your teacher hasn&apos;t added materials yet. Check back soon!
            </p>
          </div>
        ) : messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
            <p className="text-sm text-gray-500">
              Ask a question about your course materials.
            </p>
          </div>
        ) : (
          messages.map((msg) => (
            <ChatMessage key={msg.id} message={msg} tenantId={tenantId} />
          ))
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Typing indicator */}
      {isStreaming ? (
        <div className="flex items-center gap-2 px-1 py-2 text-sm text-gray-500">
          <span className="flex gap-1">
            <span className="size-1.5 animate-bounce rounded-full bg-violet-400 [animation-delay:0ms]" />
            <span className="size-1.5 animate-bounce rounded-full bg-violet-400 [animation-delay:150ms]" />
            <span className="size-1.5 animate-bounce rounded-full bg-violet-400 [animation-delay:300ms]" />
          </span>
          AI is thinking...
        </div>
      ) : null}

      {/* Input bar */}
      <div className="border-t border-gray-200 pt-3">
        <div className="flex gap-2">
          <input
            aria-label="Type your question"
            className="flex-1 rounded-xl border border-gray-300 bg-white px-4 py-3 text-sm transition placeholder:text-gray-400 focus:border-violet-400 focus:outline-none focus:ring-2 focus:ring-violet-100 disabled:bg-gray-50 disabled:text-gray-400"
            disabled={kbLoading || kbEmpty || isStreaming || sessionEnded}
            id="chat-input"
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                sendMessage();
              }
            }}
            placeholder={
              kbEmpty ? "Materials not available yet" : "Ask a question..."
            }
            ref={inputRef}
            type="text"
            value={input}
          />
          <button
            aria-label="Send message"
            className="flex items-center justify-center rounded-xl bg-violet-600 px-4 py-3 text-white transition hover:bg-violet-700 disabled:bg-gray-300 disabled:text-gray-500"
            disabled={!input.trim() || isStreaming || kbEmpty || sessionEnded}
            id="chat-send-btn"
            onClick={sendMessage}
            type="button"
          >
            <SendIcon className="size-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
