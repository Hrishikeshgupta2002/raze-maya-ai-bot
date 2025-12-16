/**
 * LangChain Agent Server for Agent Chat UI
 * Exposes the agent graph via HTTP endpoints compatible with Agent Chat UI
 * Based on: https://docs.langchain.com/oss/python/langchain/ui
 */

/**
 * LangChain Agent Server for Agent Chat UI
 * Exposes the agent graph via HTTP endpoints compatible with Agent Chat UI
 * Based on: https://docs.langchain.com/oss/python/langchain/ui
 */

import express, { Request, Response } from "express";
import cors from "cors";
import { graph } from "./graph.js";
import { HumanMessage } from "@langchain/core/messages";
import { SERVER_CONFIG, ENV_VARS } from "./constants.js";

/**
 * Response Sanitizer - Removes raw JSON from agent responses
 * Ensures only formatted markdown reaches the UI
 * This acts as a safety net to prevent raw JSON from appearing in the chat
 * IMPROVED: Much more conservative - only removes clearly problematic standalone JSON
 */
function sanitizeResponse(content: string): string {
    if (!content || typeof content !== 'string') {
        return content;
    }

    let sanitized = content;

    // Remove JSON wrapped in tags like <scope_json>...</scope_json>
    // Be very careful - only remove if followed by a separator
    sanitized = sanitized.replace(/<scope_json>[\s\S]*?<\/scope_json>\s*/gi, '');
    sanitized = sanitized.replace(/<evaluation_json>[\s\S]*?<\/evaluation_json>\s*/gi, '');
    sanitized = sanitized.replace(/<.*_json>[\s\S]*?<\/.*_json>\s*/gi, '');

    // MUCH MORE CONSERVATIVE: Only remove JSON that is clearly standalone and problematic
    // Split content into lines and only remove lines that are pure problematic JSON
    const lines = sanitized.split('\n');
    const filteredLines = lines.filter(line => {
        const trimmed = line.trim();

        // Only process lines that look like standalone JSON objects
        if (trimmed.startsWith('{') && trimmed.endsWith('}') && trimmed.length > 50) {
            try {
                const parsed = JSON.parse(trimmed);
                if (typeof parsed === 'object' && parsed !== null) {
                    // Only remove if it contains the specific problematic keys AND is clearly raw data
                    const hasProblematicKeys = 'scope_v0_table' in parsed || 'out_of_scope' in parsed ||
                        'assumptions' in parsed || 'dependencies' in parsed ||
                        'status' in parsed || 'problems' in parsed || 'questions' in parsed;

                    // Additional check: only remove if it looks like raw agent output data
                    // (not legitimate JSON that might be part of code examples)
                    const looksLikeRawData = hasProblematicKeys && (
                        parsed.scope_v0_table || parsed.problems || parsed.questions ||
                        (parsed.status && typeof parsed.status === 'string')
                    );

                    return !looksLikeRawData; // Keep the line if it's NOT problematic raw data
                }
            } catch (e) {
                // Not valid JSON, keep the line
                return true;
            }
        }

        // Keep all other lines (including any JSON that doesn't match our criteria)
        return true;
    });

    sanitized = filteredLines.join('\n');

    // Minimal whitespace cleanup - only collapse truly excessive newlines
    sanitized = sanitized.replace(/\n{8,}/g, '\n\n\n\n\n\n\n'); // Only collapse 8+ newlines to 7

    return sanitized;
}

const app = express();
const PORT = Number(process.env[ENV_VARS.AGENT_PORT]) || SERVER_CONFIG.DEFAULT_PORT;

// Middleware
app.use(cors());
app.use(express.json());

// Health check endpoint
app.get("/health", (req: Request, res: Response) => {
    res.json({ status: "ok", service: "langchain-agent-server" });
});

// Get graph info endpoint (for Agent Chat UI discovery)
app.get("/info", (req: Request, res: Response) => {
    res.json({
        graph_id: "gift-box-curator",
        name: "Maya - Gift Box Curator",
        description: "Expert-level gift box curation system with 9-step workflow - Maya helps you create perfect personalized gift boxes",
        version: "1.0.0"
    });
});

// Chat endpoint - handles agent interactions
app.post("/chat", async (req: Request, res: Response) => {
    try {
        const { message, thread_id, config } = req.body;

        if (!message || typeof message !== 'string') {
            return res.status(400).json({
                error: "Message is required and must be a string"
            });
        }

        // Use provided thread_id or generate a new one
        const threadId = thread_id || `thread-${Date.now()}`;

        // Merge provided config with thread_id
        const agentConfig = {
            configurable: {
                thread_id: threadId,
                ...(config?.configurable || {})
            }
        };

        // Create user message
        const userMessage = new HumanMessage(message);

        // Invoke the agent graph with retry logic for empty responses
        let result;
        let retryCount = 0;
        const maxRetries = 2;

        while (retryCount <= maxRetries) {
            try {
                result = await graph.invoke(
                    { messages: [userMessage] },
                    agentConfig
                );
                break; // Success, exit retry loop
            } catch (error) {
                const errorMessage = error instanceof Error ? error.message : String(error);

                // Check if this is an empty response error
                if (errorMessage.includes("must contain either output text or tool calls") ||
                    errorMessage.includes("empty")) {
                    retryCount++;
                    console.warn(`⚠️ Empty model response (attempt ${retryCount}/${maxRetries + 1}). Retrying...`);

                    if (retryCount > maxRetries) {
                        console.error("❌ Model returned empty response after all retries");
                        // Return a fallback response instead of crashing
                        return res.json({
                            messages: [
                                {
                                    role: "assistant",
                                    content: "I apologize, but I'm having trouble processing your request right now. The model seems to be temporarily unavailable. Please try again in a moment.",
                                }
                            ],
                            thread_id: threadId,
                            config: agentConfig,
                            error: "Model returned empty response"
                        });
                    }

                    // Wait a bit before retrying
                    await new Promise(resolve => setTimeout(resolve, 1000 * retryCount));
                } else {
                    // For other errors, throw immediately
                    throw error;
                }
            }
        }

        // Extract messages from result (with fallback for undefined)
        const messages = result?.messages || [];

        // Find the last AI message
        let lastAIMessage = null;
        for (let i = messages.length - 1; i >= 0; i--) {
            const msg = messages[i];
            if (!msg) continue;

            // Check message type
            let msgType: string | undefined;
            try {
                if (typeof msg._getType === 'function') {
                    msgType = msg._getType();
                } else if (typeof (msg as any).getType === 'function') {
                    msgType = (msg as any).getType();
                } else {
                    msgType = (msg as any).__type || (msg as any).type;
                }
            } catch (e) {
                // Continue if type check fails
            }

            if (msgType === "ai" || msgType === "AIMessage" || msgType === "assistant") {
                lastAIMessage = msg;
                break;
            }
        }

        // Extract content from AI message
        let content = "";
        if (lastAIMessage) {
            if (typeof lastAIMessage.content === 'string') {
                content = lastAIMessage.content;
            } else if (typeof lastAIMessage.content === 'object' && lastAIMessage.content !== null) {
                if (Array.isArray(lastAIMessage.content)) {
                    content = lastAIMessage.content
                        .map((item: any) => {
                            if (typeof item === 'string') return item;
                            if (item?.type === 'text') return item.text;
                            return JSON.stringify(item);
                        })
                        .filter((s: string) => s && s.trim().length > 0)
                        .join('\n\n');
                } else {
                    content = JSON.stringify(lastAIMessage.content);
                }
            } else if ((lastAIMessage as any).text) {
                content = (lastAIMessage as any).text;
            }
        }

        // Sanitize content to remove raw JSON before sending to client
        content = sanitizeResponse(content);

        // Return response in Agent Chat UI format
        res.json({
            messages: [
                {
                    role: "assistant",
                    content: content || "I'm processing your request. Please try again if you don't see a response.",
                }
            ],
            thread_id: threadId,
            config: agentConfig
        });

    } catch (error) {
        console.error("Error in chat endpoint:", error);
        res.status(500).json({
            error: "Failed to process message",
            details: error instanceof Error ? error.message : String(error)
        });
    }
});

// Stream endpoint for streaming responses using LangGraph streaming
// Based on: https://docs.langchain.com/oss/javascript/langgraph/streaming
app.post("/chat/stream", async (req: Request, res: Response) => {
    try {
        const { message, thread_id, config } = req.body;

        if (!message || typeof message !== 'string') {
            return res.status(400).json({
                error: "Message is required and must be a string"
            });
        }

        // Set up Server-Sent Events with better connection handling
        res.setHeader('Content-Type', 'text/event-stream');
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('Connection', 'keep-alive');
        res.setHeader('X-Accel-Buffering', 'no'); // Disable nginx buffering
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Access-Control-Allow-Headers', 'Cache-Control');

        // Handle client disconnect
        req.on('close', () => {
            console.log(`Client disconnected for thread: ${threadId}`);
        });

        req.on('error', (err) => {
            console.error(`Request error for thread ${threadId}:`, err);
        });

        const threadId = thread_id || `thread-${Date.now()}`;
        const agentConfig = {
            configurable: {
                thread_id: threadId,
                ...(config?.configurable || {})
            }
        };

        const userMessage = new HumanMessage(message);

        // Use graph.stream() with stream_mode: "messages" to stream LLM tokens
        // This streams tokens as they are generated, providing real-time feedback
        // Reference: https://docs.langchain.com/oss/javascript/langgraph/streaming
        const stream = await graph.stream(
            { messages: [userMessage] },
            {
                ...agentConfig,
                streamMode: "messages", // Stream LLM tokens in real-time
            }
        );

        // Stream messages as they arrive
        let accumulatedContent = "";
        let lastAIMessage = null;
        let chunkBuffer = ""; // Buffer to batch small chunks
        let lastFlushTime = Date.now();
        const CHUNK_BUFFER_SIZE = 100; // Characters to buffer before sending (increased from 20)
        const FLUSH_INTERVAL_MS = 300; // Maximum time between flushes (increased from 100)

        for await (const event of stream) {
            // In "messages" mode, event is a tuple [message_chunk, metadata]
            // But in JavaScript, it might be just the message_chunk
            let messageChunk: any;
            let metadata: any;

            if (Array.isArray(event)) {
                [messageChunk, metadata] = event;
            } else {
                messageChunk = event;
            }

            // Check if this is an AI message chunk
            if (messageChunk) {
                let msgType: string | undefined;
                try {
                    if (typeof messageChunk._getType === 'function') {
                        msgType = messageChunk._getType();
                    } else if (typeof (messageChunk as any).getType === 'function') {
                        msgType = (messageChunk as any).getType();
                    } else {
                        msgType = (messageChunk as any).__type || (messageChunk as any).type;
                    }
                } catch (e) {
                    // Continue
                }

                // Detect tool calls in AI messages
                if (msgType === "ai" || msgType === "AIMessage" || msgType === "AIMessageChunk") {
                    // Check for tool calls
                    const toolCalls = (messageChunk as any).tool_calls || (messageChunk as any).toolCalls;
                    if (toolCalls && Array.isArray(toolCalls) && toolCalls.length > 0) {
                        // Stream tool call information
                        toolCalls.forEach((toolCall: any) => {
                            const toolName = toolCall.function?.name || toolCall.name || "unknown_tool";
                            const toolArgs = toolCall.function?.arguments || toolCall.arguments || "{}";

                            res.write(`data: ${JSON.stringify({
                                type: "tool-call",
                                tool_name: toolName,
                                tool_args: typeof toolArgs === 'string' ? toolArgs : JSON.stringify(toolArgs),
                                thread_id: threadId
                            })}\n\n`);
                        });
                    }

                    // Stream AI message tokens
                    let chunkContent = "";

                    if (typeof messageChunk.content === 'string') {
                        chunkContent = messageChunk.content;
                    } else if (messageChunk.content && typeof messageChunk.content === 'object') {
                        if (Array.isArray(messageChunk.content)) {
                            chunkContent = messageChunk.content
                                .map((item: any) => {
                                    if (typeof item === 'string') return item;
                                    if (item?.type === 'text') return item.text;
                                    return "";
                                })
                                .filter((s: string) => s && s.trim().length > 0)
                                .join("");
                        } else if (messageChunk.content.text) {
                            chunkContent = messageChunk.content.text;
                        }
                    }

                    if (chunkContent) {
                        // Sanitize content to remove raw JSON before streaming
                        const sanitizedChunk = sanitizeResponse(chunkContent);

                        if (sanitizedChunk) {
                            accumulatedContent += sanitizedChunk;
                            lastAIMessage = messageChunk;

                            // Buffer chunks to reduce UI stuttering
                            chunkBuffer += sanitizedChunk;
                            const timeSinceLastFlush = Date.now() - lastFlushTime;
                            const shouldFlush = chunkBuffer.length >= CHUNK_BUFFER_SIZE ||
                                timeSinceLastFlush >= FLUSH_INTERVAL_MS;

                            if (shouldFlush) {
                                // Send buffered chunk to client
                                res.write(`data: ${JSON.stringify({
                                    type: "token",
                                    content: chunkBuffer,
                                    thread_id: threadId
                                })}\n\n`);
                                chunkBuffer = "";
                                lastFlushTime = Date.now();
                            }
                        }
                    } else {
                        // Handle empty chunks by ensuring timely flushing of buffer
                        const timeSinceLastFlush = Date.now() - lastFlushTime;
                        if (chunkBuffer && timeSinceLastFlush >= FLUSH_INTERVAL_MS) {
                            res.write(`data: ${JSON.stringify({
                                type: "token",
                                content: chunkBuffer,
                                thread_id: threadId
                            })}\n\n`);
                            chunkBuffer = "";
                            lastFlushTime = Date.now();
                        }
                    }
                }

                // Detect tool results (ToolMessage)
                if (msgType === "tool" || msgType === "ToolMessage") {
                    const toolName = (messageChunk as any).name || "unknown_tool";
                    const toolContent = typeof (messageChunk as any).content === 'string'
                        ? (messageChunk as any).content
                        : JSON.stringify((messageChunk as any).content);

                    // Stream tool result information
                    res.write(`data: ${JSON.stringify({
                        type: "tool-result",
                        tool_name: toolName,
                        tool_content: toolContent.substring(0, 500), // Limit preview length
                        thread_id: threadId
                    })}\n\n`);

                }
            }
        }

        // Flush any remaining buffered chunks
        if (chunkBuffer) {
            try {
                res.write(`data: ${JSON.stringify({
                    type: "token",
                    content: chunkBuffer,
                    thread_id: threadId
                })}\n\n`);
                chunkBuffer = "";
            } catch (err) {
                console.error(`Failed to flush final buffer for thread ${threadId}:`, err);
            }
        }

        // Sanitize final accumulated content to remove any raw JSON
        const sanitizedFinalContent = sanitizeResponse(accumulatedContent || "Processing complete.");

        // Send final message with sanitized content
        try {
            res.write(`data: ${JSON.stringify({
                type: "message",
                content: sanitizedFinalContent,
                thread_id: threadId
            })}\n\n`);

            // Send completion status
            res.write(`data: ${JSON.stringify({
                type: "complete",
                message: "All processing completed successfully",
                thread_id: threadId
            })}\n\n`);

            // Send done signal
            res.write(`data: ${JSON.stringify({ type: "done" })}\n\n`);
            res.end();
        } catch (err) {
            console.error(`Failed to send final message for thread ${threadId}:`, err);
            try {
                res.end();
            } catch (e) {
                // Connection already closed
            }
        }

    } catch (error) {
        console.error("Error in stream endpoint:", error);
        try {
            res.write(`data: ${JSON.stringify({
                type: "error",
                error: error instanceof Error ? error.message : String(error)
            })}\n\n`);
            res.end();
        } catch (e) {
            // Connection might be closed
        }
    }
});

// Get threads endpoint (for Agent Chat UI to list conversations)
app.get("/threads", (req: Request, res: Response) => {
    // For now, return empty array (can be enhanced to list actual threads)
    res.json({ threads: [] });
});

// Start server
app.listen(PORT, () => {
    console.log(`\n🚀 LangChain Agent Server running at http://localhost:${PORT}\n`);
    console.log(`📡 Endpoints:`);
    console.log(`   - Health: http://localhost:${PORT}/health`);
    console.log(`   - Info: http://localhost:${PORT}/info`);
    console.log(`   - Chat: http://localhost:${PORT}/chat`);
    console.log(`   - Stream: http://localhost:${PORT}/chat/stream`);
    console.log(`\n💡 To use with Agent Chat UI:`);
    console.log(`   1. Visit https://agentchat.vercel.app`);
    console.log(`   2. Graph ID: scope-review-agent`);
    console.log(`   3. Deployment URL: http://localhost:${PORT}\n`);
});

