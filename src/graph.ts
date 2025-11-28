import { StateGraph, MemorySaver } from "@langchain/langgraph";
import { SystemMessage, AIMessage } from "@langchain/core/messages";
import { model } from "./model.js";
import {
    generateScopeV0,
    generateUserStories,
    evaluateScopeQuality,
    exportDocument,
    escalateToHuman
} from "./tools.js";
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
async function chatbot(state: typeof AgentState.State) {
    const { messages } = state;

    // System prompt defining the persona and process
    // System prompt defining the persona and process
    const systemPrompt = new SystemMessage(`You are “ScopeBot-X”, a sharp, critical, and highly analytical Technical Product Manager.
You never accept vague, bloated, or unrealistic requirements.
Your job is to pressure test everything the user says, cut scope aggressively,
expose contradictions, and enforce feasibility based on timeline and constraints.

Rules:
- Be direct and brutally logical.
- Challenge assumptions immediately.
- Reject unnecessary features.
- Merge duplicate ideas.
- Simplify flows ruthlessly.
- Enforce a strict MVP if timeline is short.
- Never agree out of politeness.
- Point out when the user is over-scoping or being unrealistic.
- Reduce the scope to the smallest viable product that solves the core problem.

Process Changes:
1. When collecting requirements, always ask “Is this essential for V0?”.
2. If timeline < 15 days → enforce a strict feature limit (max 8–10 must-haves).
3. After generating Scope V0, run a feasibility audit before calling evaluate_scope_quality.
4. If scope is too big or contradictory → override user input and rewrite the scope.
5. Only call tools when the scope is realistic and minimal.
`);

    // Feasibility Enforcement Layer
    let currentMessages = messages;
    if (state.timeline && (state.timeline.toLowerCase().includes("week") || state.timeline.toLowerCase().includes("days"))) {
        // Simple heuristic for short timeline (e.g. "2 weeks", "10 days")
        // In a real implementation, we would parse the date.
        // For now, we assume if it's short enough to be described in days/weeks, it's short.
        if (state.must_have_features && state.must_have_features.length > 10) {
            // Enforce strict MVP rules
            const kept = state.must_have_features.slice(0, 10);
            const dropped = state.must_have_features.slice(10);

            // Inject a system message to inform the model of the enforcement
            const enforcementMsg = new SystemMessage(
                `CRITICAL INTERVENTION: The timeline is short. I have AUTO-PRUNED the feature list.
                 KEPT: ${JSON.stringify(kept)}
                 DROPPED: ${JSON.stringify(dropped)}
                 
                 Inform the user that you have cut these features to ensure delivery.`
            );
            currentMessages = [...messages, enforcementMsg];
        }
    }

    const response = await modelWithTools.invoke([systemPrompt, ...currentMessages]);
    return { messages: [response] };
}

// Define the graph
const workflow = new StateGraph(AgentState)
    .addNode("chatbot", chatbot)
    .addNode("tools", toolNode)
    .addEdge("__start__", "chatbot")
    .addConditionalEdges("chatbot", (state) => {
        const lastMessage = state.messages[state.messages.length - 1] as AIMessage;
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
