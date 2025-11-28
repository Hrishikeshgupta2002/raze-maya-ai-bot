import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { model } from "./model.js";
import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import * as fs from "fs";
import * as path from "path";

// Tool 1: Generate Scope V0
export const generateScopeV0 = tool(
    async (input) => {
        console.log("--- Generating Scope V0 ---");
        const prompt = `You are a ruthless MVP scoping engine. 
    Your job is NOT to list everything the user said. 
    Your job is to compress the feature list to the smallest viable set.

    Project Details:
    ${JSON.stringify(input, null, 2)}

    Rules:
    - Prioritize features that enable the core user journey.
    - Move any non-essential, complex, or multi-system features to "out_of_scope".
    - Merge duplicate or overlapping features.
    - Limit must-have features to 8–10 when timeline < 15 days.
    - Remove anything requiring external APIs beyond WhatsApp/SMS.
    - Remove multichannel, multi-language, scraping, automation, or PMS features unless explicitly approved.
    - Remove all “nice to have” from V0.

    Your output MUST be realistic to deliver in the given timeline.
    
    Return a JSON object (and ONLY JSON) with the following structure:
    {
      "scope_v0_table": [{"module": "string", "feature": "string", "priority": "Must/Nice", "complexity": "High/Med/Low"}],
      "out_of_scope": ["string"],
      "assumptions": ["string"],
      "dependencies": ["string"]
    }
    `;

        try {
            const response = await model.invoke([new SystemMessage("You are a JSON generator."), new HumanMessage(prompt)]);
            // Clean up markdown code blocks if present
            const content = typeof response.content === 'string' ? response.content.replace(/```json/g, "").replace(/```/g, "").trim() : JSON.stringify(response.content);
            console.log("--- Scope V0 Generated Successfully ---");
            return content;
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
        description: "Generates the initial Scope V0 table, out-of-scope list, and assumptions. Call this when you have collected sufficient requirements.",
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

// Tool 2: Generate User Stories
export const generateUserStories = tool(
    async (input) => {
        console.log("--- Generating User Stories ---");
        const prompt = `Generate a list of user stories based on these features:
    ${JSON.stringify(input.features)}
    
    Format: "As a [user], I want [action], so that [benefit]."
    Return a JSON array of strings.
    `;

        const response = await model.invoke([new HumanMessage(prompt)]);
        const content = typeof response.content === 'string' ? response.content.replace(/```json/g, "").replace(/```/g, "").trim() : JSON.stringify(response.content);
        return content;
    },
    {
        name: "generate_user_stories",
        description: "Generates user stories from a list of features.",
        schema: z.object({
            features: z.array(z.string()),
        }),
    }
);

// Tool 3: Evaluate Scope Quality (Agentic Loop)
export const evaluateScopeQuality = tool(
    async (input) => {
        console.log("--- Evaluating Scope Quality ---");
        const prompt = `Check if this scope is feasible for the given timeline.
    
    Scope:
    ${input.scope_data}

    Validation Rules:
    1. Check if the number of must-have features exceeds MVP constraints (max 8-10 for short timelines).
    2. Check if any feature contradicts others.
    3. Check if any feature requires external systems not in scope.
    4. Check for over-engineering or "bloat".
    5. Check if the timeline (if mentioned) supports the scope.
    
    Return a JSON object:
    {
      "status": "PASS" or "NEEDS_REVISION",
      "gaps": ["list of missing details"],
      "clarifications_needed": ["specific questions to ask the user"],
      "feasibility_issues": ["list of reasons why this is not feasible"]
    }
    `;

        const response = await model.invoke([new HumanMessage(prompt)]);
        const content = typeof response.content === 'string' ? response.content.replace(/```json/g, "").replace(/```/g, "").trim() : JSON.stringify(response.content);
        return content;
    },
    {
        name: "evaluate_scope_quality",
        description: "Evaluates the generated scope for quality, gaps, and contradictions. Returns a report.",
        schema: z.object({
            scope_data: z.string().describe("The JSON string of the generated scope"),
        }),
    }
);

// Tool 4: Export Document
export const exportDocument = tool(
    async (input) => {
        console.log("--- Exporting Document ---");
        const fileName = `scope_${Date.now()}.json`;
        const filePath = path.join(process.cwd(), fileName);

        fs.writeFileSync(filePath, JSON.stringify(input, null, 2));
        return `Document exported successfully to ${filePath}`;
    },
    {
        name: "export_document",
        description: "Exports the final scope document to a file.",
        schema: z.object({
            project_name: z.string(),
            scope_content: z.any(),
        }),
    }
);

// Tool 5: Escalate to Human
export const escalateToHuman = tool(
    async (input) => {
        const ticketId = `TICKET-${Date.now()}`;
        const ticketContent = `TICKET ID: ${ticketId}\nREASON: ${input.reason}\nTIMESTAMP: ${new Date().toISOString()}\n-----------------------------------\n`;

        fs.appendFileSync(path.join(process.cwd(), "escalations.log"), ticketContent);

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
