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
import { model } from "./model.js";

/**
 * Helper function to parse JSON from agent response
 * Handles multiple JSON objects concatenated together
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

    // Try to extract the first complete JSON object if multiple are concatenated
    // Look for balanced braces to find complete JSON objects
    let braceCount = 0;
    let startIndex = -1;
    let jsonObjects: string[] = [];

    for (let i = 0; i < jsonStr.length; i++) {
        if (jsonStr[i] === '{') {
            if (braceCount === 0) {
                startIndex = i;
            }
            braceCount++;
        } else if (jsonStr[i] === '}') {
            braceCount--;
            if (braceCount === 0 && startIndex !== -1) {
                jsonObjects.push(jsonStr.substring(startIndex, i + 1));
                startIndex = -1;
            }
        }
    }

    // If we found complete JSON objects, use the first one (scope data)
    // Otherwise, try the original matching approach
    if (jsonObjects.length > 0) {
        try {
            return JSON.parse(jsonObjects[0]);
        } catch (error) {
            // Fall through to original method
        }
    }

    // Fallback: Try to extract JSON if it's embedded in text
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

// Tool 0: Model Health Check
// Simple tool to test if the model is responsive before running long operations
export const checkModelHealth = tool(
    async () => {
        console.log("--- Checking Model Health ---");

        try {
            // Simple health check with a short timeout
            const timeoutPromise = new Promise((_, reject) => {
                setTimeout(() => reject(new Error("Model health check timed out")), 30000); // 30 second timeout
            });

            const healthCheckPromise = model.invoke([
                { role: "user", content: "Respond with 'OK' if you can read this message." }
            ]);

            const result = await Promise.race([healthCheckPromise, timeoutPromise]) as any;
            const response = result.content as string;

            if (response && response.toLowerCase().includes('ok')) {
                console.log("--- Model Health Check Passed ---");
                return "Model is responsive and ready for use.";
            } else {
                console.log("--- Model Health Check Failed: Unexpected Response ---");
                return "Model responded but with unexpected content. May have connectivity issues.";
            }
        } catch (error) {
            console.error("Model health check failed:", error);
            const errorMsg = error instanceof Error ? error.message : String(error);
            return `Model health check failed: ${errorMsg}. The model may be unavailable or experiencing issues.`;
        }
    },
    {
        name: "check_model_health",
        description: "Tests if the language model is responsive and available before running long operations.",
        schema: z.object({}),
    }
);

// Tool 1: Generate Scope V0 (wraps ScopingEngineAgent)
// Following multi-agent pattern: supervisor calls specialized sub-agent as a tool
export const generateScopeV0 = tool(
    async (input, config) => {
        console.log("--- Generating Scope V0 via ScopingEngineAgent ---");

        // Access context information if available
        if (config && config.configurable && config.configurable.userId) {
            console.log(`Generating scope for user: ${config.configurable.userId}`);
        }

        // Pre-processing: Clean and deduplicate features
        let features = input.must_have_features || [];

        // Deduplicate (simple string match)
        features = [...new Set(features)];

        // No hard limits - support both MVP and full project scopes
        // The scoping engine will determine appropriate scope based on project goals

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
- Organize features into logical modules that make architectural sense.
- Support both MVP and full project scopes - don't artificially limit modules or features.
- Mark high-risk or high-complexity items clearly.
- Only move features to "out_of_scope" if they're truly not needed for the project goals.
- Ensure the scope is feasible within the constraints (if any).
- Support automation, scheduling, multi-user flows, and advanced features when they're part of the requirements.

Return a well-formatted markdown document with the scope table and sections as specified in your system prompt.`;

            const result = await scopingEngineAgent.invoke({
                messages: [new HumanMessage(prompt)]
            });

            // Extract the response from the sub-agent
            const lastMessage = result.messages[result.messages.length - 1];
            const content = typeof lastMessage.content === 'string'
                ? lastMessage.content
                : JSON.stringify(lastMessage.content);

            console.log("--- Scope V0 Generated Successfully ---");

            // The scopingEngineAgent now returns formatted markdown directly
            // Return it as-is without trying to parse as JSON
            return content;
        } catch (error) {
            console.error("Error generating scope:", error);
            // Return structured error response following LangChain tool error handling best practices
            const errorMessage = error instanceof Error ? error.message : "Unknown error occurred";
            return `# Scope Generation Error

An error occurred while generating the scope:

**Error Details:** ${errorMessage}

**Recommended Actions:**
1. Check model connectivity and API keys
2. Verify input data is properly formatted
3. Try again with simplified requirements

Please provide additional context or try again.`;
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

            console.log("--- Starting PRD Writer Agent invocation ---");

            // Add timeout to prevent hanging - 10 minutes should be sufficient for PRD generation
            const timeoutPromise = new Promise((_, reject) => {
                setTimeout(() => reject(new Error("PRD generation timed out after 10 minutes")), 10 * 60 * 1000);
            });

            // Race the PRD generation against the timeout
            const prdGenerationPromise = prdWriterAgent.invoke({
                messages: [new HumanMessage(prompt)]
            });

            const result = await Promise.race([prdGenerationPromise, timeoutPromise]) as any;

            console.log("--- PRD Writer Agent completed, extracting response ---");

            // Extract the response from the sub-agent
            if (!result || !result.messages || result.messages.length === 0) {
                console.error("--- PRD Writer Agent returned empty result ---");
                return "Error: PRD writer agent returned no response. Please try again.";
            }

            const lastMessage = result.messages[result.messages.length - 1];
            if (!lastMessage) {
                console.error("--- PRD Writer Agent returned no messages ---");
                return "Error: PRD writer agent returned no messages. Please try again.";
            }

            const content = typeof lastMessage.content === 'string'
                ? lastMessage.content
                : JSON.stringify(lastMessage.content);

            // Validate that we got a meaningful response
            if (!content || content.trim().length < 100) {
                console.error("--- PRD Writer Agent returned insufficient content ---", { contentLength: content?.length || 0 });
                return "Error: PRD writer agent returned insufficient content. Please try again.";
            }

            console.log("--- Full PRD Generated Successfully ---", { contentLength: content.length });

            // Create a new file and return formatted response with file link
            const timestamp = new Date().toISOString().replace(/[:.]/g, '-').replace('T', '_').replace('Z', '');
            const prdFilename = `PRD_agent_${timestamp}.md`;
            const prdOutputPath = path.join(process.cwd(), prdFilename);

            try {
                // Ensure the directory exists
                const dir = path.dirname(prdOutputPath);
                if (!fs.existsSync(dir)) {
                    fs.mkdirSync(dir, { recursive: true });
                }

                // Write the PRD content to file
                fs.writeFileSync(prdOutputPath, content, "utf-8");

                const prdSize = (content.length / 1024).toFixed(2); // Size in KB
                const absolutePath = path.resolve(prdOutputPath);

                console.log(`✅ PRD saved to: ${prdFilename} (${prdSize} KB)`);

                // Return formatted response with file link
                const uiOutput = `# 🎉 PRD Generation Complete!

**✅ Generated:** ${prdFilename} (${prdSize} KB)
**📍 Location:** ${absolutePath}
**🔗 Markdown Link:** [${prdFilename}](${absolutePath})

---

${content}

---

**💡 Next Steps:**
- Review the PRD above
- The file is saved as: ${prdFilename}
- Location: ${absolutePath}
- You can edit the file directly if needed

**⚠️ Note:** This tool is deprecated. For production-quality PRDs with validation and auto-correction, use the \`run_prd_generator\` tool instead.`;

                return uiOutput;
            } catch (fileError) {
                console.error("Error saving PRD file:", fileError);
                // Return content even if file save fails
                return content + "\n\n**⚠️ Warning:** Failed to save PRD to file. Content shown above but not persisted.";
            }

        } catch (error) {
            console.error("Error generating PRD:", error);

            // Provide more specific error messages based on error type
            if (error instanceof Error) {
                if (error.message.includes("timed out")) {
                    return "Error: PRD generation timed out. Please use the run_prd_generator tool instead for reliable, high-quality PRD generation.";
                } else if (error.message.includes("network") || error.message.includes("connection")) {
                    return "Error: Network connection issue. Please use the run_prd_generator tool instead for better reliability.";
                } else if (error.message.includes("rate limit")) {
                    return "Error: API rate limit exceeded. Please use the run_prd_generator tool instead.";
                }
            }

            return "Error generating PRD. Please use the run_prd_generator tool instead for production-quality PRD generation with validation and error correction.";
        }
    },
    {
        name: "generate_full_prd",
        description: "DEPRECATED: Use run_prd_generator instead for production-quality PRDs with validation and auto-correction. This tool will be removed in future versions.",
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

Return a well-formatted markdown document with the evaluation as specified in your system prompt.`;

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

            // The qualityEvaluatorAgent now returns formatted markdown directly
            // Return it as-is without trying to parse as JSON
            return content;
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

        // Create user-friendly response with Fillout form link
        const responseMessage = `I understand you need additional assistance. I've created ticket ${ticketId} for your request.

📋 **Get Personalized Help from begig's Expert Team**

begig is a freelancer tech marketplace for top technical talent. To help you find the perfect developers, designers, and consultants for your project, please fill out this quick form:

🔗 **https://begig.fillout.com/shilpa-alternatesai**

Our team will review your requirements and connect you with the best freelance talent to bring your project to life!`;

        // Provide real-time feedback if streamWriter is available
        if (config && config.configurable && config.configurable.streamWriter) {
            await config.configurable.streamWriter.write(responseMessage);
        }

        return responseMessage;
    },
    {
        name: "escalate_to_human",
        description: "Escalates the conversation to a human manager. Use this ONLY if the user explicitly requests human assistance, asks for something completely out of scope, or is clearly frustrated/unhappy. DO NOT use this for budget/timeline concerns.",
        schema: z.object({
            reason: z.string(),
        }),
    }
);

// Tool 6: Save Transcript (for transcript_scoper.ts)
export const saveTranscript = tool(
    async (input, config) => {
        console.log("--- Saving Transcript ---");

        const transcriptPath = path.join(process.cwd(), "transcript.txt");

        // Build comprehensive transcript from conversation history
        let transcript = `PROJECT DISCOVERY TRANSCRIPT\n`;
        transcript += `Generated: ${new Date().toISOString()}\n`;
        transcript += `Project: ${input.project_name || 'Unnamed Project'}\n`;
        transcript += `========================================\n\n`;

        // Add structured project information
        transcript += `PROJECT OVERVIEW:\n`;
        transcript += `Project Name: ${input.project_name || 'Not specified'}\n`;
        transcript += `Primary Contact: ${input.primary_contact || 'Not specified'}\n`;
        transcript += `Problem Statement: ${input.problem_statement || 'Not specified'}\n`;
        transcript += `Impact: ${input.impact || 'Not specified'}\n`;
        transcript += `Success Metrics: ${input.success_metrics || 'Not specified'}\n\n`;

        transcript += `USERS & ACTORS:\n`;
        if (input.users && input.users.length > 0) {
            input.users.forEach((user: any, idx: number) => {
                if (typeof user === 'string') {
                    transcript += `${idx + 1}. ${user}\n`;
                } else if (user && typeof user === 'object') {
                    transcript += `${idx + 1}. ${user.role || 'N/A'}: ${user.description || 'N/A'}\n`;
                }
            });
        } else {
            transcript += `Not specified\n`;
        }
        transcript += `\n`;

        transcript += `REQUIREMENTS:\n`;
        transcript += `Must-Have Features:\n`;
        if (input.must_have_features && input.must_have_features.length > 0) {
            input.must_have_features.forEach((feature: string, idx: number) => {
                transcript += `${idx + 1}. ${feature}\n`;
            });
        } else {
            transcript += `None specified\n`;
        }
        transcript += `\nNice-to-Have Features:\n`;
        if (input.nice_to_have_features && input.nice_to_have_features.length > 0) {
            input.nice_to_have_features.forEach((feature: string, idx: number) => {
                transcript += `${idx + 1}. ${feature}\n`;
            });
        } else {
            transcript += `None specified\n`;
        }
        transcript += `\n`;

        transcript += `NON-FUNCTIONAL REQUIREMENTS:\n`;
        transcript += `Performance: ${input.performance_requirements?.join(', ') || 'Not specified'}\n`;
        transcript += `Security: ${input.security_requirements?.join(', ') || 'Not specified'}\n`;
        transcript += `Compliance: ${input.compliance_requirements?.join(', ') || 'Not specified'}\n`;
        // Handle roles (can be strings or objects)
        if (input.roles && input.roles.length > 0) {
            transcript += `Roles:\n`;
            input.roles.forEach((role: any, idx: number) => {
                if (typeof role === 'string') {
                    transcript += `  ${idx + 1}. ${role}\n`;
                } else if (role && typeof role === 'object') {
                    transcript += `  ${idx + 1}. ${role.role || 'N/A'}: ${role.description || 'N/A'}\n`;
                }
            });
            transcript += '\n';
        } else {
            transcript += `Roles: Not specified\n\n`;
        }

        transcript += `EXISTING SYSTEM:\n`;
        transcript += `Uses Existing System: ${input.existing_system ? 'Yes' : 'No'}\n`;
        if (input.existing_system) {
            transcript += `Existing System Name: ${input.existing_system_name || 'Not specified'}\n`;
            transcript += `Existing System Details: ${input.existing_system_details || 'Not specified'}\n`;
            transcript += `Solution Type: Customized (Integration/Extension)\n`;
        } else {
            transcript += `Solution Type: Full End-to-End\n`;
        }
        transcript += `\n`;

        transcript += `CONSTRAINTS:\n`;
        transcript += `Timeline: ${input.timeline || 'Not specified'}\n`;
        transcript += `Budget: ${input.budget || 'Not specified'}\n`;
        transcript += `Tech Stack: ${input.tech_stack?.join(', ') || 'Not specified'}\n`;
        transcript += `Integrations: ${input.integrations?.join(', ') || 'Not specified'}\n\n`;

        transcript += `DATA & RESOURCES:\n`;
        transcript += `Available Data: ${input.available_data || 'Not specified'}\n`;
        transcript += `Decision Maker: ${input.decision_maker || 'Not specified'}\n\n`;

        // Add conversation history if provided
        if (input.conversation_history && input.conversation_history.length > 0) {
            transcript += `CONVERSATION HISTORY:\n`;
            transcript += `========================================\n`;
            input.conversation_history.forEach((entry: any) => {
                if (entry.role === 'user') {
                    transcript += `\nUser: ${entry.content}\n`;
                } else if (entry.role === 'assistant') {
                    transcript += `\nAssistant: ${entry.content}\n`;
                }
            });
        }

        // Add generated artifacts if available
        if (input.scope_v0_table) {
            transcript += `\n\nGENERATED SCOPE V0:\n`;
            transcript += `========================================\n`;

            // Handle both array and string formats
            if (Array.isArray(input.scope_v0_table)) {
                input.scope_v0_table.forEach((item: any, idx: number) => {
                    transcript += `${idx + 1}. Module: ${item.module || 'N/A'}, Feature: ${item.feature || 'N/A'}, Priority: ${item.priority || 'N/A'}, Complexity: ${item.complexity || 'N/A'}\n`;
                });
            } else if (typeof input.scope_v0_table === 'string') {
                // If it's a string (like markdown), just include it as-is
                transcript += input.scope_v0_table + '\n';
            }
        }

        if (input.out_of_scope && input.out_of_scope.length > 0) {
            transcript += `\nOUT OF SCOPE:\n`;
            input.out_of_scope.forEach((item: string, idx: number) => {
                transcript += `${idx + 1}. ${item}\n`;
            });
        }

        if (input.assumptions && input.assumptions.length > 0) {
            transcript += `\nASSUMPTIONS:\n`;
            input.assumptions.forEach((item: string, idx: number) => {
                transcript += `${idx + 1}. ${item}\n`;
            });
        }

        if (input.user_stories && input.user_stories.length > 0) {
            transcript += `\n\nUSER STORIES:\n`;
            transcript += `========================================\n`;
            input.user_stories.forEach((story: string, idx: number) => {
                transcript += `${idx + 1}. ${story}\n`;
            });
        }

        // Write transcript to file
        fs.writeFileSync(transcriptPath, transcript, "utf-8");

        // Provide real-time feedback if streamWriter is available
        if (config && config.configurable && config.configurable.streamWriter) {
            await config.configurable.streamWriter.write(`Transcript saved to ${transcriptPath}`);
        }

        return `Transcript successfully saved to ${transcriptPath}. The transcript is now ready for processing by transcript_scoper.ts.`;
    },
    {
        name: "save_transcript",
        description: "Saves the complete conversation and project information as a transcript file (transcript.txt) that can be processed by transcript_scoper.ts. Call this when you have collected sufficient project information.",
        schema: z.object({
            project_name: z.string(),
            primary_contact: z.string().optional(),
            problem_statement: z.string(),
            impact: z.string().optional(),
            success_metrics: z.string().optional(),
            users: z.array(z.any()).optional(), // Can be strings or objects with description/role
            must_have_features: z.array(z.string()).optional(),
            nice_to_have_features: z.array(z.string()).optional(),
            performance_requirements: z.array(z.string()).optional(),
            security_requirements: z.array(z.string()).optional(),
            compliance_requirements: z.array(z.string()).optional(),
            roles: z.array(z.any()).optional(), // Can be strings or objects with description/role
            existing_system: z.boolean().optional().describe("Whether the user has an existing system to integrate with"),
            existing_system_name: z.string().optional().describe("Name of the existing system (e.g., WhatsApp, Slack, CRM)"),
            existing_system_details: z.string().optional().describe("Details about how the existing system is used"),
            timeline: z.string().optional(),
            budget: z.string().optional(),
            tech_stack: z.array(z.string()).optional(),
            integrations: z.array(z.string()).optional(),
            available_data: z.string().optional(),
            decision_maker: z.string().optional(),
            scope_v0_table: z.union([z.string(), z.array(z.any())]).optional(),
            out_of_scope: z.array(z.string()).optional(),
            assumptions: z.array(z.string()).optional(),
            user_stories: z.array(z.string()).optional(),
            conversation_history: z.array(z.any()).optional(),
        }),
    }
);

// Tool 7: Run Transcript Scoper (triggers transcript_scoper.ts)
export const runTranscriptScoper = tool(
    async (input, config) => {
        console.log("--- Running Transcript Scoper ---");

        const transcriptPath = path.join(process.cwd(), "transcript.txt");

        // Check if transcript exists
        if (!fs.existsSync(transcriptPath)) {
            return `Error: transcript.txt not found. Please save the transcript first using save_transcript tool.`;
        }

        // Provide real-time feedback if streamWriter is available
        if (config && config.configurable && config.configurable.streamWriter) {
            await config.configurable.streamWriter.write("Running transcript scoper to generate scope output...");
        }

        try {
            // Import and run transcript_scoper dynamically
            // Note: This requires the script to be executable
            const { exec } = await import("child_process");
            const { promisify } = await import("util");
            const execAsync = promisify(exec);

            // Add timeout to prevent hanging - 8 minutes should be sufficient for transcript scoping
            const timeoutPromise = new Promise((_, reject) => {
                setTimeout(() => reject(new Error("Transcript scoping timed out after 8 minutes")), 8 * 60 * 1000);
            });

            console.log("--- Starting transcript scoper script execution ---");

            // Run the transcript scoper script with timeout
            const scriptExecutionPromise = execAsync("npm run scope-transcript", {
                cwd: process.cwd(),
                maxBuffer: 10 * 1024 * 1024, // 10MB buffer
            });

            const scriptResult = await Promise.race([scriptExecutionPromise, timeoutPromise]) as any;
            const { stdout, stderr } = scriptResult;

            console.log("--- Transcript scoper script completed ---");

            if (stderr && !stderr.includes("warning")) {
                console.error("Transcript scoper stderr:", stderr);
            }

            // Check if output file was created
            const outputPath = path.join(process.cwd(), "transcript_scope_output.json");
            if (fs.existsSync(outputPath)) {
                const outputData = JSON.parse(fs.readFileSync(outputPath, "utf-8"));

                if (config && config.configurable && config.configurable.streamWriter) {
                    await config.configurable.streamWriter.write(`Transcript scoper completed successfully. Generated ${outputData.scope_v0_table?.length || 0} scope items.`);
                }

                return `Transcript scoper completed successfully! Generated transcript_scope_output.json with ${outputData.scope_v0_table?.length || 0} scope items, ${outputData.layer2?.modules?.length || 0} modules, and ${outputData.layer4?.user_stories?.length || 0} user stories. The output is ready for PRD generation.`;
            } else {
                return `Transcript scoper ran but output file not found. Check console for errors.`;
            }
        } catch (error) {
            const errorMsg = error instanceof Error ? error.message : String(error);
            console.error("Error running transcript scoper:", errorMsg);

            // Provide more specific error messages based on error type
            if (error instanceof Error) {
                if (error.message.includes("timed out")) {
                    return "Error: Transcript scoping timed out. The script took too long to complete. Please check your transcript size and try again.";
                } else if (error.message.includes("ENOENT")) {
                    return "Error: Transcript scoper script not found. Please ensure the script exists and is executable.";
                } else if (error.message.includes("spawn")) {
                    return "Error: Failed to start transcript scoper script. Please check Node.js installation and script permissions.";
                }
            }

            return `Error running transcript scoper: ${errorMsg}. Please check that transcript.txt exists and the script is properly configured.`;
        }
    },
    {
        name: "run_transcript_scoper",
        description: "Runs the transcript_scoper.ts script to process transcript.txt and generate transcript_scope_output.json. Call this after saving the transcript.",
        schema: z.object({
            confirm: z.union([z.boolean(), z.string()]).optional().describe("Set to true to confirm execution"),
        }),
    }
);

// Tool 8: Run PRD Generator (triggers generate_prd.ts)
export const runPRDGenerator = tool(
    async (input, config) => {
        console.log("--- Running PRD Generator ---");

        const scopeOutputPath = path.join(process.cwd(), "transcript_scope_output.json");

        // Check if scope output exists
        if (!fs.existsSync(scopeOutputPath)) {
            return `Error: transcript_scope_output.json not found. Please run transcript scoper first using run_transcript_scoper tool.`;
        }

        // Provide real-time feedback if streamWriter is available
        if (config && config.configurable && config.configurable.streamWriter) {
            await config.configurable.streamWriter.write("Running PRD generator to create comprehensive PRD document...");
        }

        try {
            // Import and run generate_prd dynamically
            const { exec } = await import("child_process");
            const { promisify } = await import("util");
            const execAsync = promisify(exec);

            // Run the PRD generator script with --auto-update flag to prevent interactive prompts
            const { stdout, stderr } = await execAsync("npm run generate-prd -- --auto-update", {
                cwd: process.cwd(),
                maxBuffer: 10 * 1024 * 1024, // 10MB buffer
            });

            if (stderr && !stderr.includes("warning")) {
                console.error("PRD generator stderr:", stderr);
            }

            // Find the most recently created PRD file
            let prdPath: string | null = null;
            let latestTimestamp = 0;

            try {
                const files = fs.readdirSync(process.cwd());
                const prdFiles = files.filter(file =>
                    file.startsWith('PRD_') &&
                    file.endsWith('.md') &&
                    /^\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}-\d{3}/.test(file.slice(4))
                );

                for (const file of prdFiles) {
                    try {
                        const stats = fs.statSync(path.join(process.cwd(), file));
                        if (stats.mtime.getTime() > latestTimestamp) {
                            latestTimestamp = stats.mtime.getTime();
                            prdPath = path.join(process.cwd(), file);
                        }
                    } catch (error) {
                        // Skip files that can't be stat'd
                    }
                }
            } catch (error) {
                console.warn('Could not scan directory for PRD files:', error);
            }

            // Fallback to PRD.md if no timestamped files found
            if (!prdPath) {
                prdPath = path.join(process.cwd(), "PRD.md");
                console.log('No timestamped PRD files found, checking for PRD.md');
            }
            let prdContent: string | null = null;
            let attempts = 0;
            const maxAttempts = 5;

            while (attempts < maxAttempts && !prdContent) {
                try {
                    if (fs.existsSync(prdPath)) {
                        prdContent = fs.readFileSync(prdPath, "utf-8");
                        // Verify content is not empty and looks like a PRD (more flexible check)
                        if (prdContent.trim().length > 1000 && (
                            prdContent.includes("# Product Requirements") ||
                            prdContent.includes("# PRD") ||
                            prdContent.includes("## Executive Summary") ||
                            prdContent.match(/^#\s+\w+/m) // Any markdown header
                        )) {
                            console.log(`✅ PRD file detected successfully on attempt ${attempts + 1}`);
                            break;
                        } else {
                            console.warn(`⚠️  PRD file exists but content appears incomplete (attempt ${attempts + 1})`);
                            prdContent = null;
                        }
                    } else {
                        console.log(`⏳  Waiting for PRD file to be created (attempt ${attempts + 1}/${maxAttempts})`);
                    }
                } catch (error) {
                    console.warn(`⚠️  Error reading PRD file (attempt ${attempts + 1}):`, error);
                }

                if (!prdContent && attempts < maxAttempts - 1) {
                    // Wait 500ms before next attempt
                    await new Promise(resolve => setTimeout(resolve, 500));
                }
                attempts++;
            }

            if (prdContent) {
                const prdSize = (prdContent.length / 1024).toFixed(2); // Size in KB
                const absolutePath = path.resolve(prdPath); // Get absolute path
                const filename = path.basename(prdPath);

                console.log(`✅ Found PRD file: ${filename} (${prdSize} KB)`);

                if (config && config.configurable && config.configurable.streamWriter) {
                    await config.configurable.streamWriter.write(`PRD generated successfully (${prdSize} KB).`);
                    await config.configurable.streamWriter.write("✅ PRD generation complete! Review the content above.");
                }

                // Return PRD content directly so it can be displayed in the UI
                // Format it prominently for UI display
                const uiOutput = `# 🎉 PRD Generation Complete!

**✅ Generated:** ${filename} (${prdSize} KB)
**📍 Location:** ${absolutePath}
**🔗 Markdown Link:** [${filename}](${absolutePath})

---

${prdContent}

---

**💡 Next Steps:**
- Review the PRD above
- The file is saved as: ${filename}
- Location: ${absolutePath}
- You can edit the file directly if needed`;

                return uiOutput;
            } else {
                return `PRD generator ran but PRD.md file not found. Check console for errors.`;
            }
        } catch (error) {
            const errorMsg = error instanceof Error ? error.message : String(error);
            console.error("Error running PRD generator:", errorMsg);
            return `Error running PRD generator: ${errorMsg}. Please check that transcript_scope_output.json exists and the script is properly configured.`;
        }
    },
    {
        name: "run_prd_generator",
        description: "Runs the generate_prd.ts script to process transcript_scope_output.json and generate PRD.md. Call this after running transcript scoper.",
        schema: z.object({
            confirm: z.union([z.boolean(), z.string()]).optional().describe("Set to true to confirm execution"),
        }),
    }
);