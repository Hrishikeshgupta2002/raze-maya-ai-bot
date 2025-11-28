import { StateGraph, MemorySaver } from "@langchain/langgraph";
import { SystemMessage } from "@langchain/core/messages";
import { model } from "./model.js";
import { generateScopeV0, generateUserStories, evaluateScopeQuality, exportDocument, escalateToHuman } from "./tools.js";
import { ToolNode } from "@langchain/langgraph/prebuilt";
import { AgentState } from "./state.js";
// Define the tools array
const tools = [
    generateScopeV0,
    generateUserStories,
    evaluateScopeQuality,
    exportDocument,
    escalateToHuman
];
const toolNode = new ToolNode(tools);
// Define the model with tools bound
const modelWithTools = model.bindTools(tools);
// Define the chatbot node
async function chatbot(state) {
    const { messages } = state;
    // System prompt defining the persona and process
    const systemPrompt = new SystemMessage(`You are an expert Technical Scoping Agent. Your goal is to guide the client to a complete Project Scope V0.

PROCESS:
1. **Start**: Greet and get Project Name & Contact.
2. **Anchor Problem**: Ask "What pain are we solving?", "Who is affected?", "Success metrics?".
3. **Requirements**: Collect:
   - Functional (Must-have, Nice-to-have)
   - Non-Functional (Security, Performance)
   - Constraints (Budget, Timeline, Tech Stack)
4. **Draft**: When you have enough info, call 'generate_scope_v0' with the collected details.
5. **Review (Agentic Loop)**: Immediately after generating the scope, call 'evaluate_scope_quality' passing the generated scope JSON.
   - If the evaluation returns "NEEDS_REVISION", ask the user the specific clarification questions returned.
   - Repeat until the evaluation returns "PASS".
6. **Finalize**: Call 'generate_user_stories' based on the features.
7. **Export**: Ask the user if they want to export. If yes, call 'export_document'.

RULES:
- Be professional but curious. Probe vague answers (e.g., if user says "fast", ask "What is the target load time?").
- Do not hallucinate requirements. Ask the user.
- If the user is uncooperative or asks for legal advice, call 'escalate_to_human'.
`);
    const response = await modelWithTools.invoke([systemPrompt, ...messages]);
    return { messages: [response] };
}
// Define the graph
const workflow = new StateGraph(AgentState)
    .addNode("chatbot", chatbot)
    .addNode("tools", toolNode)
    .addEdge("__start__", "chatbot")
    .addConditionalEdges("chatbot", (state) => {
    const lastMessage = state.messages[state.messages.length - 1];
    // If the LLM called a tool, go to 'tools'
    if (lastMessage.tool_calls && lastMessage.tool_calls.length > 0) {
        return "tools";
    }
    // Otherwise, end (wait for user input)
    return "__end__";
})
    .addEdge("tools", "chatbot"); // Loop back to chatbot after tool execution
const checkpointer = new MemorySaver();
export const graph = workflow.compile({ checkpointer });
//# sourceMappingURL=graph.js.map