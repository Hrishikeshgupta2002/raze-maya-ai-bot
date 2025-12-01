import { graph } from "./graph.js";
import { HumanMessage } from "@langchain/core/messages";
import * as readline from "readline";
import chalk from "chalk";
import { MemorySaver } from "@langchain/langgraph";

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

// Create checkpointer for state persistence
const checkpointer = new MemorySaver();

async function main() {
    console.log(chalk.bold.blue("\n🤖 Welcome to the Agentic Scoping Chatbot!"));
    console.log(chalk.gray("I'm here to help you define your project scope. Type 'exit' to quit.\n"));

    // Config following LangChain best practices
    // The checkpointer is used by the graph for state persistence
    const config = { 
        configurable: { 
            thread_id: "1"
        },
        // Pass checkpointer for state persistence
        // Note: This may need adjustment based on createAgent's actual API
    };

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
                // Invoke the graph to get the final state
                const result = await graph.invoke(
                    { messages: [userMessage] },
                    config
                );

                const messages = result.messages;
                let lastMessage = null;
                if (messages && messages.length > 0) {
                    lastMessage = messages[messages.length - 1];
                }

                if (lastMessage && lastMessage._getType() === "ai") {
                    console.log(chalk.bold.cyan("\nScopeBot: ") + lastMessage.content + "\n");
                }
            } catch (error) {
                console.error(chalk.red("An error occurred:"), error);
            }

            askQuestion();
        });
    };

    askQuestion();
}

main().catch(console.error);
