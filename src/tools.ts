/**
 * Tools for Multi-Agent Architecture
 * Following LangChain multi-agent patterns: https://docs.langchain.com/oss/javascript/langchain/multi-agent
 * 
 * These tools wrap specialized sub-agents that the supervisor can call.
 * The sub-agents perform focused tasks and return results to the supervisor.
 */

import { tool } from "langchain";
import { z } from "zod";
import * as fs from "fs";
import * as path from "path";
import { scopingEngineAgent, userStoryAgent, prdWriterAgent, qualityEvaluatorAgent } from "./subagents.js";
import { HumanMessage } from "@langchain/core/messages";

/**
 * Helper function to parse JSON from agent response
 */
function parseJsonResponse(content: unknown): any {
    let jsonStr: string;
    
    if (typeof content === 'string') {
        // Remove markdown code blocks
        jsonStr = content
            .replace(/```json\n?/g, "")
            .replace(/```\n?/g, "")
            .trim();
    } else {
        jsonStr = JSON.stringify(content);
    }

    // Try to extract JSON if it's embedded in text
    const jsonMatch = jsonStr.match(/\{[\s\S]*\}|\[[\s\S]*\]/);
    if (jsonMatch) {
        jsonStr = jsonMatch[0];
    }

    try {
        return JSON.parse(jsonStr);
    } catch (error) {
        throw new Error(`Failed to parse JSON response: ${error instanceof Error ? error.message : String(error)}`);
    }
}

// Tool 1: Generate Scope V0 (wraps ScopingEngineAgent)
// Following multi-agent pattern: supervisor calls specialized sub-agent as a tool
export const generateScopeV0 = tool(
    async (input, config) => {
        console.log("--- Generating Scope V0 via ScopingEngineAgent ---");
        
        // Access context information if available
        if (config && config.configurable && config.configurable.userId) {
            console.log(`Generating scope for user: ${config.configurable.userId}`);
        }
        
        // Pre-processing: Aggressive Pruning
        let features = input.must_have_features || [];
        const bannedKeywords = ["verification", "fallback", "automation", "schedule", "branding", "authorization", "multi-language"];

        // Filter banned
        features = features.filter(f => !bannedKeywords.some(b => f.toLowerCase().includes(b)));

        // Deduplicate (simple string match)
        features = [...new Set(features)];

        // Hard Limit to 10
        if (features.length > 10) {
            features = features.slice(0, 10);
        }

        // Update input for the sub-agent
        const sanitizedInput = { ...input, must_have_features: features };

        try {
            // Provide real-time feedback if streamWriter is available
            if (config && config.configurable && config.configurable.streamWriter) {
                await config.configurable.streamWriter.write("Generating scope v0...");
            }
            
            // Call the specialized scoping engine sub-agent
            // Following multi-agent pattern: pass focused context to sub-agent
            const prompt = `Based on these extracted details, generate a structured Scope V0 table.

EXTRACTED DETAILS:
${JSON.stringify(sanitizedInput, null, 2)}

RULES:
- Filter out any features that are not strictly necessary for the problem statement.
- Ensure the scope is feasible within the constraints (if any).
- Mark high-risk or high-complexity items clearly.
- Be ruthless—if it's not essential, it goes to "out_of_scope".

Return a JSON object with:
{
  "scope_v0_table": [{"module": "string", "feature": "string", "priority": "Must/Nice", "complexity": "High/Med/Low"}],
  "out_of_scope": ["string"],
  "assumptions": ["string"],
  "dependencies": ["string"]
}`;

            const result = await scopingEngineAgent.invoke({
                messages: [new HumanMessage(prompt)]
            });

            // Extract the response from the sub-agent
            const lastMessage = result.messages[result.messages.length - 1];
            const content = typeof lastMessage.content === 'string' 
                ? lastMessage.content 
                : JSON.stringify(lastMessage.content);

            // Parse and return the JSON response
            const parsed = parseJsonResponse(content);
            console.log("--- Scope V0 Generated Successfully ---");
            return JSON.stringify(parsed, null, 2);
        } catch (error) {
            console.error("Error generating scope:", error);
            return JSON.stringify({
                scope_v0_table: [{ module: "Error", feature: "Failed to generate scope due to model error", priority: "High", complexity: "High" }],
                out_of_scope: [],
                assumptions: ["Model failed to generate content"],
                dependencies: []
            });
        }
    },
    {
        name: "generate_scope_v0",
        description: "Generates the initial Scope V0 table, out-of-scope list, and assumptions using a specialized scoping engine agent. Call this when you have collected sufficient requirements.",
        schema: z.object({
            project_name: z.string(),
            problem_statement: z.string(),
            must_have_features: z.array(z.string()),
            nice_to_have_features: z.array(z.string()).optional(),
            constraints: z.any().describe("Key-value pairs of constraints (e.g., { 'budget': '$50k' })"),
            non_functional: z.any().describe("Key-value pairs of non-functional requirements"),
        }),
    }
);

// Tool 2: Generate Full PRD (wraps PRDWriterAgent)
// Following multi-agent pattern: supervisor calls specialized PRD writer sub-agent
export const generateFullPRD = tool(
    async (input, config) => {
        console.log("--- Generating Full PRD via PRDWriterAgent ---");
        
        // Access context information if available
        if (config && config.configurable && config.configurable.projectId) {
            console.log(`Generating PRD for project: ${config.configurable.projectId}`);
        }
        
        const prompt = `Generate a complete PRD based on the finalized scope and project inputs.

Project Details:
${JSON.stringify(input, null, 2)}

Follow EXACTLY the 15-section structure as defined in your system prompt.`;

        try {
            // Provide real-time feedback if streamWriter is available
            if (config && config.configurable && config.configurable.streamWriter) {
                await config.configurable.streamWriter.write("Generating full PRD...");
            }
            
            // Call the specialized PRD writer sub-agent
            const result = await prdWriterAgent.invoke({
                messages: [new HumanMessage(prompt)]
            });

            // Extract the response from the sub-agent
            const lastMessage = result.messages[result.messages.length - 1];
            const content = typeof lastMessage.content === 'string' 
                ? lastMessage.content 
                : JSON.stringify(lastMessage.content);
            
            console.log("--- Full PRD Generated Successfully ---");
            return content;
        } catch (error) {
            console.error("Error generating PRD:", error);
            return "Error generating PRD due to model error.";
        }
    },
    {
        name: "generate_full_prd",
        description: "Generates a full 15-section PRD based on the finalized scope using a specialized PRD writer agent. Call this after scope has been validated.",
        schema: z.object({
            project_name: z.string(),
            problem_statement: z.string(),
            scope_v0_table: z.any(),
            assumptions: z.any(),
            dependencies: z.any(),
            constraints: z.any(),
            users: z.any()
        }),
    }
);

// Tool 3: Generate User Stories (wraps UserStoryAgent)
// Following multi-agent pattern: supervisor calls specialized user story generator sub-agent
export const generateUserStories = tool(
    async (input, config) => {
        console.log("--- Generating User Stories via UserStoryAgent ---");
        
        // Access context information if available
        if (config && config.configurable && config.configurable.userId) {
            console.log(`Generating user stories for user: ${config.configurable.userId}`);
        }
        
        const prompt = `Generate user stories for these features:
${JSON.stringify(input.features, null, 2)}

FORMAT: "As a [user], I want [action], so that [benefit]."

GUIDELINES:
- Use specific user types (e.g., "As a project manager", not "As a user")
- Make actions concrete and testable
- Ensure the benefit is clear and valuable
- Create one story per feature, or multiple if a feature serves different user types

Return a JSON array of strings.`;
        
        try {
            // Provide real-time feedback if streamWriter is available
            if (config && config.configurable && config.configurable.streamWriter) {
                await config.configurable.streamWriter.write("Generating user stories...");
            }
            
            // Call the specialized user story generator sub-agent
            const result = await userStoryAgent.invoke({
                messages: [new HumanMessage(prompt)]
            });

            // Extract the response from the sub-agent
            const lastMessage = result.messages[result.messages.length - 1];
            const content = typeof lastMessage.content === 'string' 
                ? lastMessage.content 
                : JSON.stringify(lastMessage.content);

            // Parse and return the JSON response
            const parsed = parseJsonResponse(content);
            return JSON.stringify(parsed);
        } catch (error) {
            console.error("Error generating user stories:", error);
            return JSON.stringify(["Error generating user stories due to model error."]);
        }
    },
    {
        name: "generate_user_stories",
        description: "Generates user stories from a list of features using a specialized user story generator agent.",
        schema: z.object({
            features: z.array(z.string()),
        }),
    }
);

// Tool 4: Evaluate Scope Quality (wraps QualityEvaluatorAgent)
// Following multi-agent pattern: supervisor calls specialized quality evaluator sub-agent
export const evaluateScopeQuality = tool(
    async (input, config) => {
        console.log("--- Evaluating Scope Quality via QualityEvaluatorAgent ---");
        
        // Access context information if available
        if (config && config.configurable && config.configurable.projectId) {
            console.log(`Evaluating scope quality for project: ${config.configurable.projectId}`);
        }
        
        const prompt = `Evaluate scope for feasibility, complexity, over-engineering, and contradictions.

Scope:
${input.scope_data}

Return a JSON object:
{
  "status": "PASS" or "NEEDS_REVISION",
  "problems": ["list of specific feasibility violations"],
  "questions": ["specific questions to ask the user"]
}`;
        
        try {
            // Provide real-time feedback if streamWriter is available
            if (config && config.configurable && config.configurable.streamWriter) {
                await config.configurable.streamWriter.write("Evaluating scope quality...");
            }
            
            // Call the specialized quality evaluator sub-agent
            const result = await qualityEvaluatorAgent.invoke({
                messages: [new HumanMessage(prompt)]
            });

            // Extract the response from the sub-agent
            const lastMessage = result.messages[result.messages.length - 1];
            const content = typeof lastMessage.content === 'string' 
                ? lastMessage.content 
                : JSON.stringify(lastMessage.content);

            // Parse and return the JSON response
            const parsed = parseJsonResponse(content);
            return JSON.stringify(parsed);
        } catch (error) {
            console.error("Error evaluating scope quality:", error);
            return JSON.stringify({
                status: "NEEDS_REVISION",
                problems: ["Error evaluating scope due to model error"],
                questions: []
            });
        }
    },
    {
        name: "evaluate_scope_quality",
        description: "Evaluates the generated scope for quality, gaps, and contradictions using a specialized quality evaluator agent. Returns a report.",
        schema: z.object({
            scope_data: z.string().describe("The JSON string of the generated scope"),
        }),
    }
);

// Tool 5: Export Document
export const exportDocument = tool(
    async (input, config) => {
        console.log("--- Exporting Document ---");
        
        // Access context information if available
        if (config && config.configurable && config.configurable.userId) {
            console.log(`Exporting document for user: ${config.configurable.userId}`);
        }
        
        let fileName, filePath, content;

        // Check if we're exporting PRD content (markdown string) or scope content (JSON)
        if (input.prd_content && typeof input.prd_content === 'string') {
            // Export PRD as markdown
            fileName = `prd_${Date.now()}.md`;
            filePath = path.join(process.cwd(), fileName);
            content = input.prd_content;
            fs.writeFileSync(filePath, content);
        } else {
            // Export scope as JSON (original behavior)
            fileName = `scope_${Date.now()}.json`;
            filePath = path.join(process.cwd(), fileName);
            content = JSON.stringify(input, null, 2);
            fs.writeFileSync(filePath, content);
        }
        
        // Provide real-time feedback if streamWriter is available
        if (config && config.configurable && config.configurable.streamWriter) {
            await config.configurable.streamWriter.write(`Document exported successfully to ${filePath}`);
        }

        return `Document exported successfully to ${filePath}`;
    },
    {
        name: "export_document",
        description: "Exports the final scope document or PRD to a file.",
        schema: z.object({
            project_name: z.string(),
            scope_content: z.any().optional(),
            prd_content: z.string().optional(),
        }),
    }
);

// Tool 5: Escalate to Human
export const escalateToHuman = tool(
    async (input, config) => {
        // Access context information if available
        let userId = "unknown";
        if (config && config.configurable && config.configurable.userId) {
            userId = config.configurable.userId;
            console.log(`Escalating to human for user: ${userId}`);
        }
        
        const ticketId = `TICKET-${Date.now()}`;
        const ticketContent = `TICKET ID: ${ticketId}\nUSER ID: ${userId}\nREASON: ${input.reason}\nTIMESTAMP: ${new Date().toISOString()}\n-----------------------------------\n`;

        fs.appendFileSync(path.join(process.cwd(), "escalations.log"), ticketContent);
        
        // Provide real-time feedback if streamWriter is available
        if (config && config.configurable && config.configurable.streamWriter) {
            await config.configurable.streamWriter.write(`Escalation ticket ${ticketId} has been created and logged for review.`);
        }

        return `Escalation ticket ${ticketId} has been created and logged for review.`;
    },
    {
        name: "escalate_to_human",
        description: "Escalates the conversation to a human manager. Use this if the user is unhappy, asks for something out of scope, or requests a human.",
        schema: z.object({
            reason: z.string(),
        }),
    }
);
