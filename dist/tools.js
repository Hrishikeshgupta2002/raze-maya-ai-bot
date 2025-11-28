import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { model } from "./model";
import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import * as fs from "fs";
import * as path from "path";
// Tool 1: Generate Scope V0
export const generateScopeV0 = tool(async (input) => {
    console.log("--- Generating Scope V0 ---");
    const prompt = `You are a technical scoping expert. Generate a structured Scope V0 based on the provided details.
    
    Project Details:
    ${JSON.stringify(input, null, 2)}
    
    Return a JSON object (and ONLY JSON) with the following structure:
    {
      "scope_v0_table": [{"module": "string", "feature": "string", "priority": "Must/Nice", "complexity": "High/Med/Low"}],
      "out_of_scope": ["string"],
      "assumptions": ["string"],
      "dependencies": ["string"]
    }
    `;
    const response = await model.invoke([new SystemMessage("You are a JSON generator."), new HumanMessage(prompt)]);
    // Clean up markdown code blocks if present
    const content = typeof response.content === 'string' ? response.content.replace(/```json/g, "").replace(/```/g, "").trim() : JSON.stringify(response.content);
    return content;
}, {
    name: "generate_scope_v0",
    description: "Generates the initial Scope V0 table, out-of-scope list, and assumptions. Call this when you have collected sufficient requirements.",
    schema: z.object({
        project_name: z.string(),
        problem_statement: z.string(),
        must_have_features: z.array(z.string()),
        nice_to_have_features: z.array(z.string()).optional(),
        constraints: z.record(z.string()).optional(),
        non_functional: z.record(z.any()).optional(),
    }),
});
// Tool 2: Generate User Stories
export const generateUserStories = tool(async (input) => {
    console.log("--- Generating User Stories ---");
    const prompt = `Generate a list of user stories based on these features:
    ${JSON.stringify(input.features)}
    
    Format: "As a [user], I want [action], so that [benefit]."
    Return a JSON array of strings.
    `;
    const response = await model.invoke([new HumanMessage(prompt)]);
    const content = typeof response.content === 'string' ? response.content.replace(/```json/g, "").replace(/```/g, "").trim() : JSON.stringify(response.content);
    return content;
}, {
    name: "generate_user_stories",
    description: "Generates user stories from a list of features.",
    schema: z.object({
        features: z.array(z.string()),
    }),
});
// Tool 3: Evaluate Scope Quality (Agentic Loop)
export const evaluateScopeQuality = tool(async (input) => {
    console.log("--- Evaluating Scope Quality ---");
    const prompt = `Analyze the following Scope V0 for gaps, ambiguities, contradictions, and risks.
    
    Scope:
    ${input.scope_data}
    
    Return a JSON object:
    {
      "status": "PASS" or "NEEDS_REVISION",
      "gaps": ["list of missing details"],
      "clarifications_needed": ["specific questions to ask the user"]
    }
    `;
    const response = await model.invoke([new HumanMessage(prompt)]);
    const content = typeof response.content === 'string' ? response.content.replace(/```json/g, "").replace(/```/g, "").trim() : JSON.stringify(response.content);
    return content;
}, {
    name: "evaluate_scope_quality",
    description: "Evaluates the generated scope for quality, gaps, and contradictions. Returns a report.",
    schema: z.object({
        scope_data: z.string().describe("The JSON string of the generated scope"),
    }),
});
// Tool 4: Export Document
export const exportDocument = tool(async (input) => {
    console.log("--- Exporting Document ---");
    const fileName = `scope_${Date.now()}.json`;
    const filePath = path.join(process.cwd(), fileName);
    fs.writeFileSync(filePath, JSON.stringify(input, null, 2));
    return `Document exported successfully to ${filePath}`;
}, {
    name: "export_document",
    description: "Exports the final scope document to a file.",
    schema: z.object({
        project_name: z.string(),
        scope_content: z.any(),
    }),
});
// Tool 5: Escalate to Human
export const escalateToHuman = tool(async (input) => {
    return "ESCALATED: A human project manager has been notified. (Mock)";
}, {
    name: "escalate_to_human",
    description: "Escalates the conversation to a human if the user is uncooperative or asks for legal/compliance advice.",
    schema: z.object({
        reason: z.string(),
    }),
});
//# sourceMappingURL=tools.js.map