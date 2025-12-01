"use client";

import type { ChatMessage as ChatMessageType } from "@/hooks/use-chat";
import { ChatMarkdown } from "./chat-markdown";
import { ChatMessageActions } from "./chat-message-actions";
import { cn } from "@/lib/utils";
import { memo } from "react";

interface ChatMessageProps {
  message: ChatMessageType;
  onReload?: () => void;
}

const ChatMessageComponent = ({ message, onReload }: ChatMessageProps) => {
  const isUser = message.role === "user";
  const text = message.content;

  if (isUser) {
    return (
      <div className="grid w-full auto-rows-auto grid-cols-[minmax(72px,1fr)_auto] gap-y-2 px-2 py-4 animate-in fade-in slide-in-from-bottom-1 duration-150 ease-out first:mt-3 last:mb-5 [&:where(>*)]:col-start-2">
        <div className="relative col-start-2 min-w-0">
          <div className="rounded-3xl bg-muted px-5 py-2.5 break-words text-foreground">
            <p className="whitespace-pre-wrap">{text}</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="relative mx-auto w-full max-w-[var(--thread-max-width)] animate-in py-4 duration-150 ease-out fade-in slide-in-from-bottom-1 last:mb-24"
      data-role="assistant"
    >
      <div className="mx-2 leading-7 break-words text-foreground">
        {text ? <ChatMarkdown content={text} /> : null}
      </div>

      <div className="mt-2 ml-2 flex items-center gap-2">
        <ChatMessageActions message={message} onReload={onReload} />
      </div>
    </div>
  );
};

// Memoize component to prevent unnecessary re-renders during streaming
export const ChatMessage = memo(ChatMessageComponent, (prevProps, nextProps) => {
  // Only re-render if message content or id actually changed
  return (
    prevProps.message.id === nextProps.message.id &&
    prevProps.message.content === nextProps.message.content &&
    prevProps.message.role === nextProps.message.role
  );
});

