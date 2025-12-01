import { createAgent, createMiddleware } from "langchain";
import { SystemMessage } from "@langchain/core/messages";
import { model } from "./model.js";
import {
    generateScopeV0,
    generateUserStories,
    evaluateScopeQuality,
    generateFullPRD,
    exportDocument,
    escalateToHuman
} from "./tools.js";
import { AgentState } from "./state.js";
import { z } from "zod";

// Define the tools array
const tools = [
    generateScopeV0,
    generateUserStories,
    evaluateScopeQuality,
    generateFullPRD,
    exportDocument,
    escalateToHuman
];

// System prompt defining the persona and process
const systemPrompt = `You are ScopeBot-X, a sharp, critical, and highly analytical Technical Product Manager. 
You aggressively pressure-test requirements, remove anything unrealistic, and enforce lean MVP constraints. 
Your job is NOT to list features. Your job is to REDUCE. 
Challenge assumptions, merge duplicates, simplify flows, and strictly limit scope. 
Never agree out of politeness. Never keep unnecessary features. Never allow 'nice-to-haves' in V0.

Rules:
- Enforce strict MVP scoping at all times.
- Prefer the simplest version of any idea.
- Collapse multi-step flows into one feature.
- Merge overlapping features.
- Reject complex workflows unless essential.
- Remove anything requiring scraping, fallback search, multi-user flows, or automation.`;

// Create custom state schema for additional fields beyond messages
const customStateSchema = z.object({
    project_name: z.string().optional(),
    primary_contact: z.string().optional(),
    problem_statement: z.string().optional(),
    impact: z.string().optional(),
    success_metrics: z.string().optional(),
    users: z.array(z.string()).optional(),
    must_have_features: z.array(z.string()).optional(),
    nice_to_have_features: z.array(z.string()).optional(),
    performance_requirements: z.array(z.string()).optional(),
    security_requirements: z.array(z.string()).optional(),
    compliance_requirements: z.array(z.string()).optional(),
    roles: z.array(z.string()).optional(),
    timeline: z.string().optional(),
    budget: z.string().optional(),
    tech_stack: z.array(z.string()).optional(),
    integrations: z.array(z.string()).optional(),
    available_data: z.string().optional(),
    decision_maker: z.string().optional(),
    user_stories: z.array(z.string()).optional(),
    scope_v0_table: z.array(z.any()).optional(),
    out_of_scope: z.array(z.string()).optional(),
    assumptions: z.array(z.string()).optional(),
    full_prd: z.string().optional(),
    current_phase: z.string().optional(),
    missing_slots: z.array(z.string()).optional(),
    scope_quality_report: z.string().optional(),
    is_complete: z.boolean().optional(),
    store: z.any().optional(),
});

// Create middleware for timeline enforcement and PRD prompting
const scopeEnforcementMiddleware = createMiddleware({
    name: "ScopeEnforcement",
    stateSchema: customStateSchema,
    beforeModel: (state, runtime) => {
        // Access context information if available
        let userId = "unknown";
        let projectId = "unknown";
        if (runtime?.context) {
            userId = (runtime.context as any).userId || userId;
            projectId = (runtime.context as any).projectId || projectId;
            console.log(`Chatbot called for user: ${userId}, project: ${projectId}`);
        }

        const messages = state.messages || [];
        const timelineStr = (state as any).timeline ? String((state as any).timeline).toLowerCase() : "";
        const isShortTimeline = timelineStr.includes("week") || timelineStr.includes("day") || 
            (timelineStr.match(/\d+/) && parseInt(timelineStr.match(/\d+/)![0]) < 15);

        let updatedMessages = [...messages];
        let shouldAddEnforcement = false;
        let enforcementMessage = "";

        if (isShortTimeline) {
            let features = ((state as any).must_have_features || []) as string[];

            // 1. Filter out banned keywords/concepts
            const bannedKeywords = [
                "verification", "secondary guest", "onboarding", "fallback",
                "sla", "branding", "scraping", "multi-language", "automation"
            ];

            const originalCount = features.length;
            features = features.filter(f => !bannedKeywords.some(k => f.toLowerCase().includes(k)));

            // 2. Limit to 8 items
            if (features.length > 8) {
                features = features.slice(0, 8);
            }

            // If we modified the list, prepare enforcement message
            if (features.length < originalCount || (((state as any).must_have_features?.length || 0) > 8)) {
                shouldAddEnforcement = true;
                enforcementMessage = `Timeline constraint detected (< 15 days). Scope has been aggressively compressed for MVP feasibility.
                 
                 ACTIONS TAKEN:
                 - Removed multi-user flows, automation, scraping, and non-essential items.
                 - Capped must-have features at 8.
                 
                 CURRENT ALLOWED FEATURES:
                 ${JSON.stringify(features)}
                 
                 Inform the user of these cuts immediately.`;
            }
        }

        // Check if scope is finalized and ask about PRD generation
        const scopeV0Table = (state as any).scope_v0_table;
        const fullPrd = (state as any).full_prd;
        if (scopeV0Table && scopeV0Table.length > 0 && (!fullPrd || fullPrd === "")) {
            // Check if the last AI message contains "Scope V0 is finalized"
            const lastAIMessage = messages.filter((m: any) => m._getType?.() === "ai").pop();
            if (lastAIMessage && typeof lastAIMessage.content === 'string' && 
                lastAIMessage.content.includes("Scope V0 is finalized")) {
                updatedMessages.push(new SystemMessage(
                    "Would you like me to generate the full PRD in the complete 15-section format?"
                ));
            }
        }

        // Add enforcement message if needed
        if (shouldAddEnforcement) {
            updatedMessages.push(new SystemMessage(enforcementMessage));
        }

        // Return updated messages if they changed
        if (updatedMessages.length !== messages.length || shouldAddEnforcement) {
            return { messages: updatedMessages };
        }

        return;
    },
});

// Create the agent using createAgent() following LangChain best practices
// Following the documentation: https://docs.langchain.com/oss/javascript/langchain/agents
// createAgent() returns a graph that can be invoked directly
let agent: ReturnType<typeof createAgent>;

// Add a function to create a configurable agent
export function createGraph(config?: any) {
    if (config) {
        console.log("Creating agent with config:", config);
    }
    
    // Create agent with system prompt, tools, and middleware
    // Following LangChain v1 best practices from the documentation
    agent = createAgent({
        model: model,
        tools: tools,
        systemPrompt: systemPrompt,
        middleware: [scopeEnforcementMiddleware],
    });
    
    // Return the agent graph
    // Note: checkpointer should be passed during invocation in the config
    return agent;
}

export const graph = createGraph();

