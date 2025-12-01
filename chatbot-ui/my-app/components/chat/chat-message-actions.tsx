"use client";

import type { ChatMessage as ChatMessageType } from "@/hooks/use-chat";
import { CopyIcon, CheckIcon, RefreshCwIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface ChatMessageActionsProps {
  message: ChatMessageType;
  onReload?: () => void;
}

export const ChatMessageActions = ({
  message,
  onReload,
}: ChatMessageActionsProps) => {
  const [isCopied, setIsCopied] = useState(false);

  const copyToClipboard = async () => {
    await navigator.clipboard.writeText(message.content);
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 3000);
  };

  return (
    <div className="flex gap-1 text-muted-foreground">
      <Button
        variant="ghost"
        size="icon"
        onClick={copyToClipboard}
        className="h-8 w-8"
        aria-label="Copy message"
      >
        {isCopied ? (
          <CheckIcon className="h-4 w-4" />
        ) : (
          <CopyIcon className="h-4 w-4" />
        )}
      </Button>
      {onReload && message.role === "assistant" && (
        <Button
          variant="ghost"
          size="icon"
          onClick={onReload}
          className="h-8 w-8"
          aria-label="Regenerate response"
        >
          <RefreshCwIcon className="h-4 w-4" />
        </Button>
      )}
    </div>
  );
};

