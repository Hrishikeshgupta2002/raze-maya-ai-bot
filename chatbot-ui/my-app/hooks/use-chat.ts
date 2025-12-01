"use client";

import { useState, useCallback, useRef, useEffect, useMemo } from "react";

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
}

interface UseChatOptions {
  api?: string;
  onError?: (error: Error) => void;
}

interface UseChatReturn {
  messages: ChatMessage[];
  isLoading: boolean;
  error: Error | null;
  sendMessage: (content: string) => Promise<void>;
  stop: () => void;
  regenerate: () => Promise<void>;
  clearMessages: () => void;
}

const THREAD_ID_STORAGE_KEY = "chatbot_thread_id";

/**
 * Generates a unique thread ID for LangChain memory persistence
 */
function generateThreadId(): string {
  return `thread-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
}

/**
 * Gets or creates a thread ID from localStorage
 */
function getOrCreateThreadId(): string {
  if (typeof window === "undefined") {
    return generateThreadId();
  }

  try {
    const stored = localStorage.getItem(THREAD_ID_STORAGE_KEY);
    if (stored) {
      return stored;
    }

    const newThreadId = generateThreadId();
    localStorage.setItem(THREAD_ID_STORAGE_KEY, newThreadId);
    return newThreadId;
  } catch (error) {
    // Fallback if localStorage is unavailable
    console.warn("Failed to access localStorage, using in-memory thread ID:", error);
    return generateThreadId();
  }
}

export function useChat(options: UseChatOptions = {}): UseChatReturn {
  const { api = "/api/chat", onError } = options;
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const threadIdRef = useRef<string | null>(null);

  // Initialize thread_id from localStorage or generate a new one
  useEffect(() => {
    if (!threadIdRef.current) {
      threadIdRef.current = getOrCreateThreadId();
    }
  }, []);

  const sendMessage = useCallback(
    async (content: string) => {
      if (!content.trim() || isLoading) return;

      const userMessage: ChatMessage = {
        id: `user-${Date.now()}`,
        role: "user",
        content: content.trim(),
      };

      setMessages((prev) => [...prev, userMessage]);
      setIsLoading(true);
      setError(null);

      // Create assistant message placeholder
      const assistantMessageId = `assistant-${Date.now()}`;
      const assistantMessage: ChatMessage = {
        id: assistantMessageId,
        role: "assistant",
        content: "",
      };
      setMessages((prev) => [...prev, assistantMessage]);

      // Create abort controller for cancellation
      const abortController = new AbortController();
      abortControllerRef.current = abortController;

      try {
        // Ensure thread_id is initialized
        if (!threadIdRef.current) {
          threadIdRef.current = getOrCreateThreadId();
        }

        const response = await fetch(api, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-thread-id": threadIdRef.current, // Send thread_id for LangChain memory
          },
          body: JSON.stringify({
            messages: [
              ...messages.map((msg) => ({
                role: msg.role,
                content: msg.content,
              })),
              { role: "user", content: content.trim() },
            ],
          }),
          signal: abortController.signal,
        });

        if (!response.ok) {
          throw new Error(`HTTP error! status: ${response.status}`);
        }

        if (!response.body) {
          throw new Error("Response body is null");
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let accumulatedText = "";
        let pendingUpdate: string | null = null;
        let updateTimeout: NodeJS.Timeout | null = null;
        let lastUpdateTime = 0;
        const UPDATE_THROTTLE_MS = 50; // Update UI at most every 50ms
        const MIN_CHUNK_SIZE = 5; // Batch small chunks together

        // Function to flush pending updates using requestAnimationFrame for smooth rendering
        const flushUpdate = () => {
          if (pendingUpdate !== null) {
            const textToUpdate = pendingUpdate;
            // Use requestAnimationFrame to sync with browser rendering
            requestAnimationFrame(() => {
              accumulatedText = textToUpdate;
              setMessages((prev) =>
                prev.map((msg) =>
                  msg.id === assistantMessageId
                    ? { ...msg, content: textToUpdate }
                    : msg
                )
              );
            });
            pendingUpdate = null;
            lastUpdateTime = Date.now();
          }
          if (updateTimeout) {
            clearTimeout(updateTimeout);
            updateTimeout = null;
          }
        };

        while (true) {
          const { done, value } = await reader.read();

          if (done) {
            // Flush any pending updates before finishing
            flushUpdate();
            break;
          }

          buffer += decoder.decode(value, { stream: true });

          // Process AI SDK format: "0:JSON\n"
          const lines = buffer.split("\n");
          buffer = lines.pop() || "";

          for (const line of lines) {
            if (!line.trim()) continue;

            const colonIndex = line.indexOf(":");
            if (colonIndex === -1) continue;

            const messageIndex = line.substring(0, colonIndex);
            const jsonStr = line.substring(colonIndex + 1);

            try {
              const data = JSON.parse(jsonStr);

              if (data.type === "text-delta" && data.textDelta) {
                accumulatedText += data.textDelta;
                pendingUpdate = accumulatedText;

                // Throttle updates: only update if enough time has passed or chunk is large enough
                const timeSinceLastUpdate = Date.now() - lastUpdateTime;
                const shouldUpdateImmediately = 
                  accumulatedText.length - (pendingUpdate?.length || 0) >= MIN_CHUNK_SIZE ||
                  timeSinceLastUpdate >= UPDATE_THROTTLE_MS;

                if (shouldUpdateImmediately) {
                  // Clear any pending timeout and update immediately
                  if (updateTimeout) {
                    clearTimeout(updateTimeout);
                    updateTimeout = null;
                  }
                  flushUpdate();
                } else {
                  // Schedule a debounced update
                  if (!updateTimeout) {
                    updateTimeout = setTimeout(() => {
                      flushUpdate();
                    }, UPDATE_THROTTLE_MS);
                  }
                }
              } else if (data.type === "finish") {
                // Flush any pending updates before finishing
                flushUpdate();
                setIsLoading(false);
                break;
              }
            } catch (e) {
              // Skip invalid JSON
              console.error("Error parsing stream data:", e, jsonStr);
            }
          }
        }

        setIsLoading(false);
        abortControllerRef.current = null;
      } catch (err: any) {
        if (err.name === "AbortError") {
          // User cancelled, keep the partial message
          setIsLoading(false);
          return;
        }

        setIsLoading(false);
        const error = err instanceof Error ? err : new Error(String(err));
        setError(error);
        onError?.(error);

        // Remove the assistant message on error
        setMessages((prev) => prev.filter((msg) => msg.id !== assistantMessageId));
      }
    },
    [api, messages, isLoading, onError]
  );

  const stop = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
      setIsLoading(false);
    }
  }, []);

  const regenerate = useCallback(async () => {
    if (messages.length === 0) return;

    // Remove the last assistant message and resend the last user message
    const lastUserMessage = [...messages]
      .reverse()
      .find((msg) => msg.role === "user");

    if (lastUserMessage) {
      setMessages((prev) =>
        prev.filter((msg) => msg.id !== lastUserMessage.id || msg.role !== "assistant")
      );
      await sendMessage(lastUserMessage.content);
    }
  }, [messages, sendMessage]);

  const clearMessages = useCallback(() => {
    setMessages([]);
    setError(null);
    stop();
    
    // Generate a new thread_id for a fresh conversation
    // This allows starting a new conversation while keeping the old one in memory
    const newThreadId = generateThreadId();
    threadIdRef.current = newThreadId;
    
    // Update localStorage with new thread_id
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(THREAD_ID_STORAGE_KEY, newThreadId);
      } catch (error) {
        console.warn("Failed to update thread_id in localStorage:", error);
      }
    }
  }, [stop]);

  return {
    messages,
    isLoading,
    error,
    sendMessage,
    stop,
    regenerate,
    clearMessages,
  };
}

