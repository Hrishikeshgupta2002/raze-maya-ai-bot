"use client";

import { useChat } from "@/hooks/use-chat";
import { useEffect, useRef } from "react";
import { ChatMessage } from "./chat-message";
import { ChatComposer } from "./chat-composer";
import { ChatWelcome } from "./chat-welcome";
import { cn } from "@/lib/utils";

export const ChatThread = () => {
  const { messages, isLoading, error, sendMessage, regenerate, stop } = useChat({
    api: "/api/chat",
  });

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom when new messages arrive
  // Throttle scroll updates to reduce stuttering during streaming
  useEffect(() => {
    if (!isLoading) {
      // Only smooth scroll when not loading (final position)
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    } else {
      // During streaming, use instant scroll to reduce stutter
      // Use requestAnimationFrame for smoother updates
      requestAnimationFrame(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "auto" });
      });
    }
  }, [messages, isLoading]);

  return (
    <div
      className="flex h-full flex-col bg-background"
      style={{
        ["--thread-max-width" as string]: "44rem",
      }}
    >
      <div
        ref={viewportRef}
        className="relative flex flex-1 flex-col overflow-x-auto overflow-y-scroll px-4"
      >
        {messages.length === 0 ? (
          <ChatWelcome onSendMessage={sendMessage} />
        ) : (
          <>
            <div className="mx-auto w-full max-w-[var(--thread-max-width)]">
              {messages.map((message) => (
                <ChatMessage
                  key={message.id}
                  message={message}
                  onReload={regenerate}
                />
              ))}
              {isLoading && (
                <div className="py-4">
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <div className="h-2 w-2 animate-pulse rounded-full bg-current" />
                    <span className="text-sm">Thinking...</span>
                  </div>
                </div>
              )}
              {error && (
                <div className="mt-2 rounded-md border border-destructive bg-destructive/10 p-3 text-sm text-destructive dark:bg-destructive/5 dark:text-red-200">
                  {error.message || "An error occurred"}
                </div>
              )}
            </div>
            <div ref={messagesEndRef} className="min-h-8 grow" />
          </>
        )}
      </div>

      <div className="sticky bottom-0 mx-auto flex w-full max-w-[var(--thread-max-width)] flex-col gap-4 overflow-visible rounded-t-3xl bg-background pb-4 md:pb-6">
        <ChatComposer
          onSend={sendMessage}
          onStop={stop}
          isLoading={isLoading}
        />
      </div>
    </div>
  );
};

