"use client";

import { Button } from "@/components/ui/button";
import { ArrowDownIcon } from "lucide-react";
import { useState } from "react";

interface ChatWelcomeProps {
  onSendMessage: (content: string) => void;
}

const suggestions = [
  {
    title: "What's the weather",
    label: "in San Francisco?",
    action: "What's the weather in San Francisco?",
  },
  {
    title: "Explain React hooks",
    label: "like useState and useEffect",
    action: "Explain React hooks like useState and useEffect",
  },
  {
    title: "Write a SQL query",
    label: "to find top customers",
    action: "Write a SQL query to find top customers",
  },
  {
    title: "Create a meal plan",
    label: "for healthy weight loss",
    action: "Create a meal plan for healthy weight loss",
  },
];

export const ChatWelcome = ({ onSendMessage }: ChatWelcomeProps) => {
  return (
    <div className="mx-auto my-auto flex w-full max-w-[var(--thread-max-width)] flex-grow flex-col">
      <div className="flex w-full flex-grow flex-col items-center justify-center">
        <div className="flex size-full flex-col justify-center px-8">
          <div className="text-2xl font-semibold animate-in fade-in slide-in-from-bottom-1 duration-300">
            Hello there!
          </div>
          <div className="text-2xl text-muted-foreground/65 animate-in fade-in slide-in-from-bottom-1 duration-300 delay-100">
            How can I help you today?
          </div>
        </div>
      </div>
      <div className="grid w-full gap-2 pb-4 md:grid-cols-2">
        {suggestions.map((suggestion, index) => (
          <Button
            key={`suggestion-${index}`}
            variant="ghost"
            onClick={() => onSendMessage(suggestion.action)}
            className="h-auto w-full flex-1 flex-wrap items-start justify-start gap-1 rounded-3xl border px-5 py-4 text-left text-sm md:flex-col dark:hover:bg-accent/60 animate-in fade-in slide-in-from-bottom-2 duration-300"
            style={{ animationDelay: `${index * 50}ms` }}
            aria-label={suggestion.action}
          >
            <span className="font-medium">{suggestion.title}</span>
            <span className="text-muted-foreground">{suggestion.label}</span>
          </Button>
        ))}
      </div>
    </div>
  );
};

