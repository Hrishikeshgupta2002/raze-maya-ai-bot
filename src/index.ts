/**
 * CLI Entry Point
 * Interactive command-line interface for the gift box curation system
 */

import { graph } from "./graph.js";
import { HumanMessage } from "@langchain/core/messages";
import * as readline from "readline";
import chalk from "chalk";
import { showWelcome, formatAIResponse, showThinkingAnimation } from "./cli/utils.js";

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

// Main CLI Functions
async function startInteractiveChat() {
    console.log(chalk.bold.cyan("\n🎁 Starting Gift Box Curation Session"));
    console.log(chalk.gray("I'll help you create the perfect gift box with personalized recommendations.\n"));

    const config = {
        configurable: {
            thread_id: `cli-${Date.now()}`
        }
    };

    const askQuestion = () => {
        rl.question(chalk.bold.green("You: "), async (input) => {
            if (input.toLowerCase() === "exit" || input.toLowerCase() === "quit") {
                console.log(chalk.blue("\n👋 Thanks for using Maya!"));
                rl.close();
                return;
            }

            const thinking = showThinkingAnimation();

            try {
                const userMessage = new HumanMessage(input);
                const result = await graph.invoke({ messages: [userMessage] }, config);
                thinking.stop();

                const messages = result.messages || [];
                let lastAIMessage = null;

                // Find the last AI message
                for (let i = messages.length - 1; i >= 0; i--) {
                    const msg = messages[i];
                    if (!msg) continue;

                    let msgType: string | undefined;
                    try {
                        if (typeof msg._getType === 'function') {
                            msgType = msg._getType();
                        } else if (typeof (msg as any).getType === 'function') {
                            msgType = (msg as any).getType();
                        } else {
                            msgType = (msg as any).__type || (msg as any).type;
                        }
                    } catch (e) { }

                    if (msgType === "ai" || msgType === "AIMessage" || msgType === "assistant") {
                        lastAIMessage = msg;
                        break;
                    }
                }

                if (lastAIMessage) {
                    let content = "";

                    if (typeof lastAIMessage.content === 'string') {
                        content = lastAIMessage.content;
                    } else if (Array.isArray(lastAIMessage.content)) {
                        content = lastAIMessage.content
                            .map((item: any) => typeof item === 'string' ? item : item?.text || '')
                            .filter((s: string) => s && s.trim().length > 0)
                            .join('\n\n');
                    }

                    if (content && content.trim().length > 0) {
                        console.log(chalk.bold.magenta("\n🎁 Maya: "));
                        console.log(formatAIResponse(content));
                        console.log(); // Empty line for spacing
                    } else {
                        console.log(chalk.yellow("\n⚠️  Received empty response. The AI might be processing...\n"));
                    }
                } else {
                    console.log(chalk.yellow("\n⚠️  Could not extract AI response. Please try rephrasing your question.\n"));
                }

            } catch (error) {
                thinking.stop();
                console.error(chalk.red("\n❌ An error occurred:"), error instanceof Error ? error.message : String(error));
                console.log(chalk.yellow("\nPlease try again or type 'exit' to quit.\n"));
            }

            askQuestion();
        });
    };

    console.log(chalk.bold.magenta("🎁 Maya: ") + "Hello! I'm Maya, your expert Gift Box Curator. I'll help you create the perfect gift box! What occasion are you shopping for?\n");
    askQuestion();
}

/**
 * Main CLI Function
 */
async function main() {
    await showWelcome();
    await startInteractiveChat();
}

main().catch(console.error);
