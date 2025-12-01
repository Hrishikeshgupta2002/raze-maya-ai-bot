"use client";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { CheckIcon, CopyIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface ChatMarkdownProps {
  content: string;
}

export const ChatMarkdown = ({ content }: ChatMarkdownProps) => {
  return (
    <div className="prose prose-sm dark:prose-invert max-w-none">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
      components={{
        h1: ({ className, ...props }) => (
          <h1
            className={cn(
              "mb-8 scroll-m-20 text-4xl font-extrabold tracking-tight last:mb-0",
              className
            )}
            {...props}
          />
        ),
        h2: ({ className, ...props }) => (
          <h2
            className={cn(
              "mt-8 mb-4 scroll-m-20 text-3xl font-semibold tracking-tight first:mt-0 last:mb-0",
              className
            )}
            {...props}
          />
        ),
        h3: ({ className, ...props }) => (
          <h3
            className={cn(
              "mt-6 mb-4 scroll-m-20 text-2xl font-semibold tracking-tight first:mt-0 last:mb-0",
              className
            )}
            {...props}
          />
        ),
        h4: ({ className, ...props }) => (
          <h4
            className={cn(
              "mt-6 mb-4 scroll-m-20 text-xl font-semibold tracking-tight first:mt-0 last:mb-0",
              className
            )}
            {...props}
          />
        ),
        p: ({ className, ...props }) => (
          <p
            className={cn(
              "mt-5 mb-5 leading-7 first:mt-0 last:mb-0",
              className
            )}
            {...props}
          />
        ),
        a: ({ className, ...props }) => (
          <a
            className={cn(
              "font-medium text-primary underline underline-offset-4",
              className
            )}
            {...props}
          />
        ),
        blockquote: ({ className, ...props }) => (
          <blockquote
            className={cn("border-l-2 pl-6 italic", className)}
            {...props}
          />
        ),
        ul: ({ className, ...props }) => (
          <ul
            className={cn("my-5 ml-6 list-disc [&>li]:mt-2", className)}
            {...props}
          />
        ),
        ol: ({ className, ...props }) => (
          <ol
            className={cn("my-5 ml-6 list-decimal [&>li]:mt-2", className)}
            {...props}
          />
        ),
        table: ({ className, ...props }) => (
          <div className="my-6 w-full overflow-auto">
            <table
              className={cn("w-full border-collapse border border-border", className)}
              {...props}
            />
          </div>
        ),
        thead: ({ className, ...props }) => (
          <thead
            className={cn("bg-muted [&>tr]:border-b", className)}
            {...props}
          />
        ),
        tbody: ({ className, ...props }) => (
          <tbody
            className={cn("[&>tr]:border-b", className)}
            {...props}
          />
        ),
        tr: ({ className, ...props }) => (
          <tr
            className={cn("border-b transition-colors hover:bg-muted/50 data-[state=selected]:bg-muted", className)}
            {...props}
          />
        ),
        th: ({ className, ...props }) => (
          <th
            className={cn("h-12 px-4 text-left align-middle font-medium text-muted-foreground [&:has([role=checkbox])]:pr-0", className)}
            {...props}
          />
        ),
        td: ({ className, ...props }) => (
          <td
            className={cn("p-4 align-middle [&:has([role=checkbox])]:pr-0", className)}
            {...props}
          />
        ),
        code: ({ className, children, ...props }: any) => {
          const isInline = !className?.includes("language-");
          return isInline ? (
            <code
              className={cn(
                "rounded border bg-muted font-semibold px-1 py-0.5",
                className
              )}
              {...props}
            >
              {children}
            </code>
          ) : (
            <CodeBlock code={String(children)} language={className?.replace("language-", "") || ""} />
          );
        },
        pre: ({ className, ...props }) => (
          <pre
            className={cn(
              "overflow-x-auto rounded-lg bg-black p-4 text-white",
              className
            )}
            {...props}
          />
        ),
      }}
    >
      {content}
    </ReactMarkdown>
    </div>
  );
};

const CodeBlock = ({ code, language }: { code: string; language: string }) => {
  const [isCopied, setIsCopied] = useState(false);

  const copyToClipboard = async () => {
    await navigator.clipboard.writeText(code);
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 3000);
  };

  return (
    <div className="mt-4">
      <div className="flex items-center justify-between gap-4 rounded-t-lg bg-muted-foreground/15 px-4 py-2 text-sm font-semibold text-foreground dark:bg-muted-foreground/20">
        <span className="lowercase text-xs">{language || "code"}</span>
        <Button
          variant="ghost"
          size="sm"
          onClick={copyToClipboard}
          className="h-6 w-6 p-0"
          aria-label="Copy code"
        >
          {isCopied ? (
            <CheckIcon className="h-4 w-4" />
          ) : (
            <CopyIcon className="h-4 w-4" />
          )}
        </Button>
      </div>
      <pre className="overflow-x-auto rounded-b-lg bg-black p-4 text-white">
        <code>{code}</code>
      </pre>
    </div>
  );
};

