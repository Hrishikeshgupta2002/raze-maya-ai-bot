import { graph } from "./graph.js";
import { HumanMessage } from "@langchain/core/messages";
import * as readline from "readline";
const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});
async function main() {
    console.log("Initializing Agentic Scoping Chatbot...");
    console.log("Type 'exit' to quit.\n");
    const config = { configurable: { thread_id: "1" } };
    const askQuestion = () => {
        rl.question("User: ", async (input) => {
            if (input.toLowerCase() === "exit") {
                rl.close();
                return;
            }
            const userMessage = new HumanMessage(input);
            // Stream the events to handle tool calls and updates
            const stream = await graph.stream({ messages: [userMessage] }, config);
            let lastMessage = null;
            for await (const event of stream) {
                // In 'values' mode (default), event is the state
                // We want to find the last message from the AI
                const messages = event.messages;
                if (messages && messages.length > 0) {
                    // We don't print every update, just wait for the final response or tool outputs if needed
                    // For a clean CLI, we can just print the final response after the stream ends
                    // But to show "thinking", we could print tool calls.
                    // Let's just capture the last message for now.
                    lastMessage = messages[messages.length - 1];
                }
            }
            if (lastMessage && lastMessage._getType() === "ai") {
                console.log(`\nBot: ${lastMessage.content}\n`);
            }
            askQuestion();
        });
    };
    askQuestion();
}
main().catch(console.error);
//# sourceMappingURL=index.js.map