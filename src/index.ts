import { graph } from "./graph.js";
import { HumanMessage } from "@langchain/core/messages";
import * as readline from "readline";
import chalk from "chalk";

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

async function main() {
    console.log(chalk.bold.blue("\n🤖 Welcome to the Agentic Scoping Chatbot!"));
    console.log(chalk.gray("I'm here to help you define your project scope. Type 'exit' to quit.\n"));

    // Config following LangChain best practices
    // The checkpointer is configured in graph.ts and enables conversation memory
    // Using the same thread_id maintains conversation history across invocations
    const config = { 
        configurable: { 
            thread_id: "1" // Same thread_id = same conversation memory
        }
    };

    // Show initial greeting
    console.log(chalk.bold.cyan("ScopeBot: ") + "Hello! I'm here to help you scope your project efficiently. I'll ask strategic, compound questions to gather all the information we need.\n");

    const askQuestion = () => {
        rl.question(chalk.bold.green("You: "), async (input) => {
            if (input.toLowerCase() === "exit") {
                console.log(chalk.blue("\nGoodbye! 👋\n"));
                rl.close();
                return;
            }

            const userMessage = new HumanMessage(input);
            console.log(chalk.yellow("Thinking..."));

            try {
                // Invoke the graph - createAgent handles message accumulation automatically
                // With LangChain memory enabled via checkpointer in graph.ts:
                // - Short-term memory is maintained via thread-scoped checkpoints
                // - The graph automatically accumulates messages in state when using the same thread_id
                // - Previous messages are retrieved from the checkpoint automatically
                // - Pass only the new user message - conversation history is maintained by the checkpointer
                const result = await graph.invoke(
                    { messages: [userMessage] },
                    config
                );

                // Debug: Log the result structure (remove in production)
                if (process.env.DEBUG) {
                    console.log(chalk.gray("\n[DEBUG] Result keys:", Object.keys(result || {})));
                    console.log(chalk.gray("[DEBUG] Result.messages length:", result?.messages?.length || 0));
                }

                // Extract messages from result
                // createAgent returns a graph that may have messages in different structures
                const messages = result.messages || [];
                
                // Find the last AI message (skip tool calls and tool results)
                let lastAIMessage = null;
                for (let i = messages.length - 1; i >= 0; i--) {
                    const msg = messages[i];
                    if (!msg) continue;
                    
                    // Check message type - try multiple methods
                    let msgType: string | undefined;
                    try {
                        if (typeof msg._getType === 'function') {
                            msgType = msg._getType();
                        } else if (typeof (msg as any).getType === 'function') {
                            msgType = (msg as any).getType();
                        } else {
                            msgType = (msg as any).__type || (msg as any).type || (msg as any).name;
                        }
                    } catch (e) {
                        // If type checking fails, continue
                    }
                    
                    // Look for AI messages (not tool calls or tool results)
                    // Also check for messages with content that aren't human messages
                    if (msgType === "ai" || msgType === "AIMessage" || msgType === "assistant") {
                        lastAIMessage = msg;
                        break;
                    }
                    
                    // Fallback: if message has content and isn't a human message, it might be AI
                    if (!msgType || (msgType !== "human" && msgType !== "HumanMessage" && msgType !== "tool")) {
                        if (msg && typeof msg === 'object' && 'content' in msg) {
                            const content = (msg as any).content;
                            if (typeof content === 'string' && content.trim().length > 0) {
                                // This might be an AI message
                                lastAIMessage = msg;
                                break;
                            }
                        }
                    }
                }
                
                // If still no AI message found, try taking the last non-human message
                if (!lastAIMessage && messages.length > 0) {
                    for (let i = messages.length - 1; i >= 0; i--) {
                        const msg = messages[i];
                        if (!msg) continue;
                        
                        const msgType = typeof msg._getType === 'function' 
                            ? msg._getType() 
                            : (msg as any).getType?.() 
                            || (msg as any).__type 
                            || (msg as any).type;
                        
                        // Skip human messages and tool messages
                        if (msgType !== "human" && msgType !== "HumanMessage" && msgType !== "tool" && msgType !== "ToolMessage") {
                            if (msg && typeof msg === 'object' && 'content' in msg) {
                                const content = (msg as any).content;
                                if (typeof content === 'string' && content.trim().length > 0) {
                                    lastAIMessage = msg;
                                    break;
                                }
                            }
                        }
                    }
                }
                
                // Display the response
                if (lastAIMessage) {
                    let content = "";
                    
                    // Extract content from message
                    if (typeof lastAIMessage.content === 'string') {
                        content = lastAIMessage.content;
                    } else if (typeof lastAIMessage.content === 'object' && lastAIMessage.content !== null) {
                        // Handle structured content
                        if (Array.isArray(lastAIMessage.content)) {
                            // Content might be an array of text blocks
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
                    } else {
                        content = JSON.stringify(lastAIMessage);
                    }
                    
                    if (content && content.trim().length > 0) {
                        console.log(chalk.bold.cyan("\nScopeBot: ") + content + "\n");
                    } else {
                        console.log(chalk.yellow("\n⚠️  Received empty response. The bot might be processing...\n"));
                    }
                } else {
                    // No AI message found - show what we got for debugging
                    console.log(chalk.yellow("\n⚠️  Could not extract AI response. Messages received: " + messages.length));
                    
                    // Enhanced debugging
                    if (messages.length > 0) {
                        console.log(chalk.gray("\n[DEBUG] All message types:"));
                        messages.forEach((msg: any, idx: number) => {
                            const msgType = typeof msg._getType === 'function' 
                                ? msg._getType() 
                                : (msg as any).getType?.() 
                                || (msg as any).__type 
                                || (msg as any).type
                                || 'unknown';
                            console.log(chalk.gray(`  ${idx + 1}. Type: ${msgType}, Has content: ${!!msg.content}`));
                            if (msg.content && typeof msg.content === 'string' && msg.content.length > 0) {
                                console.log(chalk.gray(`     Preview: ${msg.content.substring(0, 100)}...`));
                            }
                        });
                    } else {
                        console.log(chalk.gray("Result structure: " + JSON.stringify(Object.keys(result || {}))));
                        // Try to find any content in the result
                        if (result && typeof result === 'object') {
                            for (const [key, value] of Object.entries(result)) {
                                if (key !== 'messages' && typeof value === 'string' && value.length > 0) {
                                    console.log(chalk.gray(`Found content in ${key}: ${value.substring(0, 100)}...`));
                                }
                            }
                        }
                    }
                    console.log(chalk.gray("\nPlease try rephrasing your question.\n"));
                }
            } catch (error) {
                console.error(chalk.red("\n❌ An error occurred:"), error);
                if (error instanceof Error && error.stack) {
                    console.error(chalk.gray(error.stack));
                }
                console.log(chalk.yellow("\nPlease try again or type 'exit' to quit.\n"));
            }

            askQuestion();
        });
    };

    askQuestion();
}

main().catch(console.error);
