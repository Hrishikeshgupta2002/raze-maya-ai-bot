const AGENT_SERVER_URL = process.env.AGENT_SERVER_URL || "http://localhost:2024";

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export async function POST(req: Request) {
  try {
    const { messages }: { messages: ChatMessage[] } = await req.json();

    if (!messages || messages.length === 0) {
      return new Response("No messages found", { status: 400 });
    }

    // Get the last user message
    const lastUserMessage = messages
      .filter((msg) => msg.role === "user")
      .pop();

    if (!lastUserMessage) {
      return new Response("No user message found", { status: 400 });
    }

    // Extract content from message
    const messageContent = lastUserMessage.content;

    if (!messageContent || messageContent.trim().length === 0) {
      return new Response("No message content found", { status: 400 });
    }

    // Get thread ID from request headers or generate one
    const threadId = req.headers.get("x-thread-id") || `thread-${Date.now()}`;

    // Call agent server streaming endpoint
    const agentResponse = await fetch(`${AGENT_SERVER_URL}/chat/stream`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        message: messageContent,
        thread_id: threadId,
      }),
    });

    if (!agentResponse.ok) {
      // Fallback to non-streaming endpoint
      const fallbackResponse = await fetch(`${AGENT_SERVER_URL}/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          message: messageContent,
          thread_id: threadId,
        }),
      });

      if (!fallbackResponse.ok) {
        throw new Error(`Agent server error: ${fallbackResponse.status}`);
      }

      const agentData = await fallbackResponse.json();
      let content = "";
      if (agentData.messages && agentData.messages.length > 0) {
        content = agentData.messages[0].content || agentData.messages[0].message || "";
      } else if (agentData.content) {
        content = agentData.content;
      } else if (typeof agentData === "string") {
        content = agentData;
      }

      // Stream the content word by word as fallback
      const encoder = new TextEncoder();
      const stream = new ReadableStream({
        async start(controller) {
          try {
            const words = content.split(" ");
            for (let i = 0; i < words.length; i++) {
              const word = words[i] + (i < words.length - 1 ? " " : "");
              // AI SDK format: "0:JSON\n"
              controller.enqueue(
                encoder.encode(`0:${JSON.stringify({ type: "text-delta", textDelta: word })}\n`)
              );
              await new Promise((resolve) => setTimeout(resolve, 15));
            }
            controller.enqueue(
              encoder.encode(`0:${JSON.stringify({ type: "finish", finishReason: "stop" })}\n`)
            );
            controller.close();
          } catch (error) {
            console.error("Streaming error:", error);
            try {
              controller.close();
            } catch (e) {
              // Already closed
            }
          }
        },
      });

      return new Response(stream, {
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Cache-Control": "no-cache",
          Connection: "keep-alive",
          "X-Accel-Buffering": "no",
        },
      });
    }

    // Stream from agent server SSE to AI SDK format
    // This format matches what toUIMessageStreamResponse() produces
    const reader = agentResponse.body?.getReader();
    const decoder = new TextDecoder();
    const encoder = new TextEncoder();

    if (!reader) {
      throw new Error("Response body is not readable");
    }

    const stream = new ReadableStream({
      async start(controller) {
        try {
          let buffer = "";
          let hasReceivedTokens = false;
          
          while (true) {
            const { done, value } = await reader.read();
            
            if (done) {
              // Process any remaining buffer content before closing
              if (buffer.trim()) {
                const lines = buffer.split(/\n\n|\n/);
                for (const line of lines) {
                  const trimmed = line.trim();
                  if (trimmed.startsWith("data: ")) {
                    try {
                      const data = JSON.parse(trimmed.slice(6));
                      if (data.type === "token" && data.content) {
                        hasReceivedTokens = true;
                        const chunk = `0:${JSON.stringify({ type: "text-delta", textDelta: data.content })}\n`;
                        controller.enqueue(encoder.encode(chunk));
                      } else if (data.type === "tool-call") {
                        const toolName = data.tool_name || "unknown";
                        const friendlyNames: Record<string, string> = {
                          "generate_scope_v0": "Generating Scope V0",
                          "evaluate_scope_quality": "Evaluating Scope Quality",
                          "generate_full_prd": "Generating Full PRD",
                          "generate_user_stories": "Generating User Stories",
                          "save_transcript": "Saving Transcript",
                          "run_transcript_scoper": "Running Transcript Scoper",
                          "run_prd_generator": "Generating PRD Document",
                          "export_document": "Exporting Document",
                          "escalate_to_human": "Escalating to Human"
                        };
                        const displayName = friendlyNames[toolName] || toolName.replace(/_/g, " ").replace(/\b\w/g, (l: string) => l.toUpperCase());
                        const toolDisplay = `\n\n🔧 **${displayName}...**\n\n`;
                        const chunk = `0:${JSON.stringify({ type: "text-delta", textDelta: toolDisplay })}\n`;
                        controller.enqueue(encoder.encode(chunk));
                      } else if (data.type === "tool-result") {
                        const toolName = data.tool_name || "unknown";
                        const friendlyNames: Record<string, string> = {
                          "generate_scope_v0": "",
                          "evaluate_scope_quality": "",
                          "generate_full_prd": "",
                          "generate_user_stories": "",
                          "save_transcript": "",
                          "run_transcript_scoper": "",
                          "run_prd_generator": "PRD Document Generated",
                          "export_document": "Document Exported",
                          "escalate_to_human": "Escalated to Human"
                        };
                        const displayName = friendlyNames[toolName] || toolName.replace(/_/g, " ").replace(/\b\w/g, (l: string) => l.toUpperCase());
                        const toolDisplay = `✅ **${displayName}**\n\n`;
                        const chunk = `0:${JSON.stringify({ type: "text-delta", textDelta: toolDisplay })}\n`;
                        controller.enqueue(encoder.encode(chunk));
                      }
                    } catch (e) {
                      // Skip invalid JSON
                    }
                  }
                }
              }
              
              // Send finish message
              controller.enqueue(
                encoder.encode(`0:${JSON.stringify({ type: "finish", finishReason: "stop" })}\n`)
              );
              controller.close();
              break;
            }

            // Decode chunk and add to buffer
            buffer += decoder.decode(value, { stream: true });
            
            // Process complete SSE messages (ending with \n\n)
            while (true) {
              const doubleNewlineIndex = buffer.indexOf("\n\n");
              if (doubleNewlineIndex === -1) break; // No complete message yet
              
              const message = buffer.substring(0, doubleNewlineIndex).trim();
              buffer = buffer.substring(doubleNewlineIndex + 2); // Remove processed message
              
              if (message.startsWith("data: ")) {
                try {
                  const data = JSON.parse(message.slice(6)); // Remove "data: " prefix
                  
                  if (data.type === "token" && data.content) {
                    // Stream token as text-delta
                    // Format: "0:JSON\n" where 0 is the message index
                    hasReceivedTokens = true;
                    const chunk = `0:${JSON.stringify({ type: "text-delta", textDelta: data.content })}\n`;
                    controller.enqueue(encoder.encode(chunk));
                  } else if (data.type === "tool-call") {
                    // Stream tool call information with user-friendly names
                    const toolName = data.tool_name || "unknown";
                    const friendlyNames: Record<string, string> = {
                      "generate_scope_v0": "Generating Scope V0",
                      "evaluate_scope_quality": "Evaluating Scope Quality",
                      "generate_full_prd": "Generating Full PRD",
                      "generate_user_stories": "Generating User Stories",
                      "save_transcript": "Saving Transcript",
                      "run_transcript_scoper": "Running Transcript Scoper",
                      "run_prd_generator": "Generating PRD Document",
                      "export_document": "Exporting Document",
                      "escalate_to_human": "Escalating to Human"
                    };
                    const displayName = friendlyNames[toolName] || toolName.replace(/_/g, " ").replace(/\b\w/g, (l: string) => l.toUpperCase());
                    const toolDisplay = `\n\n🔧 **${displayName}...**\n\n`;
                    const chunk = `0:${JSON.stringify({ type: "text-delta", textDelta: toolDisplay })}\n`;
                    controller.enqueue(encoder.encode(chunk));
                  } else if (data.type === "tool-result") {
                    // Stream tool result information
                    const toolName = data.tool_name || "unknown";
                    const friendlyNames: Record<string, string> = {
                      "generate_scope_v0": "",
                      "evaluate_scope_quality": "",
                      "generate_full_prd": "",
                      "generate_user_stories": "",
                      "save_transcript": "",
                      "run_transcript_scoper": "",
                      "run_prd_generator": "",
                      "export_document": "",
                      "escalate_to_human": "Escalated to Human"
                    };
                    const displayName = friendlyNames[toolName] || toolName.replace(/_/g, " ").replace(/\b\w/g, (l: string) => l.toUpperCase());
                    const toolDisplay = `✅ **${displayName}**\n\n`;
                    const chunk = `0:${JSON.stringify({ type: "text-delta", textDelta: toolDisplay })}\n`;
                    controller.enqueue(encoder.encode(chunk));
                  } else if (data.type === "message" && data.content && !hasReceivedTokens) {
                    // Final message - only stream if no tokens were received
                    const words = data.content.split(" ");
                    for (const word of words) {
                      controller.enqueue(
                        encoder.encode(`0:${JSON.stringify({ type: "text-delta", textDelta: word + " " })}\n`)
                      );
                    }
                  } else if (data.type === "done") {
                    // Send finish message
                    controller.enqueue(
                      encoder.encode(`0:${JSON.stringify({ type: "finish", finishReason: "stop" })}\n`)
                    );
                    controller.close();
                    return;
                  } else if (data.type === "error") {
                    // Send error as text
                    controller.enqueue(
                      encoder.encode(`0:${JSON.stringify({ type: "text-delta", textDelta: `\n\nError: ${data.error || "Unknown error"}` })}\n`)
                    );
                    controller.enqueue(
                      encoder.encode(`0:${JSON.stringify({ type: "finish", finishReason: "stop" })}\n`)
                    );
                    controller.close();
                    return;
                  }
                } catch (e) {
                  // Skip invalid JSON
                  console.error("Error parsing SSE data:", e, "Message:", message);
                }
              }
            }
          }
        } catch (error) {
          console.error("Streaming error:", error);
          try {
            controller.enqueue(
              encoder.encode(`0:${JSON.stringify({ type: "text-delta", textDelta: `\n\nError: ${error instanceof Error ? error.message : "Unknown error"}` })}\n`)
            );
            controller.enqueue(
              encoder.encode(`0:${JSON.stringify({ type: "finish", finishReason: "stop" })}\n`)
            );
          } catch (e) {
            // Ignore errors when closing
          }
          try {
            controller.close();
          } catch (e) {
            // Already closed
          }
        }
      },
    });

    // Return response in the format that AssistantChatTransport expects
    // This matches the format from toUIMessageStreamResponse()
    return new Response(stream, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
      },
    });
  } catch (error) {
    console.error("Error in chat route:", error);
    
    // Return error as a stream
    const encoder = new TextEncoder();
    const errorStream = new ReadableStream({
      async start(controller) {
        try {
          const errorMsg = `Error: ${error instanceof Error ? error.message : "Unknown error"}. Please make sure the agent server is running at ${AGENT_SERVER_URL}`;
          const words = errorMsg.split(" ");
          
          for (let i = 0; i < words.length; i++) {
            const word = words[i] + (i < words.length - 1 ? " " : "");
            controller.enqueue(
              encoder.encode(`0:${JSON.stringify({ type: "text-delta", textDelta: word })}\n`)
            );
            await new Promise((resolve) => setTimeout(resolve, 20));
          }
          
          controller.enqueue(
            encoder.encode(`0:${JSON.stringify({ type: "finish", finishReason: "stop" })}\n`)
          );
          controller.close();
        } catch (e) {
          try {
            controller.close();
          } catch {
            // Already closed
          }
        }
      },
    });

    return new Response(errorStream, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
      },
    });
  }
}
