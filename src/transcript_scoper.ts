/**
 * Universal Transcript Scoper - 4-Layer Architecture
 * Following LangChain multi-agent patterns: https://docs.langchain.com/oss/javascript/langchain/multi-agent
 * 
 * LAYER 0: Transcript Understanding Agent (Universal)
 * LAYER 1: Universal PRD Core Agent (Domain-Agnostic)
 * LAYER 2: Domain Module Generator Agent (Dynamic Per Domain)
 * LAYER 3: Raw Feature Extraction Agent (Domain-Independent)
 * LAYER 4: User Story Generator Agent (Universal)
 */

import * as fs from "fs";
import * as path from "path";
import chalk from "chalk";
import ora from "ora";
import { createAgent } from "langchain";
import { HumanMessage } from "@langchain/core/messages";
import { z } from "zod";
import {
    domainDetectionAgent,
    transcriptUnderstandingAgent,
    universalPRDCoreAgent,
    domainModuleGeneratorAgent,
    rawFeatureExtractionAgent,
    enhancedUserStoryAgent,
    domainNounValidatorAgent,
    selfValidationAgent,
    scopingEngineAgent,
    businessAnalystAgent,
    aiSystemDetectionAgent,
    userFlowGeneratorAgent
} from "./subagents.js";

// ============================================================================
// Schema Definitions
// ============================================================================

// Layer 0 Schema
const Layer0Schema = z.object({
    domain: z.string(),
    subdomain: z.string().optional(),
    product_type: z.string().optional(),
    key_actors: z.array(z.string()),
    key_problems: z.array(z.string()),
    key_goals: z.array(z.string()),
    constraints: z.array(z.string()).optional(),
    hidden_motivations: z.array(z.string()).optional(),
    conflicts: z.array(z.string()).optional(),
    timeline_mentions: z.array(z.string()).optional(),
    risks: z.array(z.string()).optional(),
    chronological_summary: z.string(),
});

// Layer 1 Schema (Universal PRD Core - Domain-Agnostic)
const Layer1Schema = z.object({
    project_name: z.string(),
    problem_statement: z.string(),
    goals: z.array(z.string()),
    system_overview: z.string(),
    actors: z.array(z.string()),
    constraints: z.array(z.string()).optional(),
    risks: z.array(z.string()).optional(),
    assumptions: z.array(z.string()).optional(),
    non_functional: z.array(z.string()).optional(),
    out_of_scope: z.array(z.string()).optional(),
});

// Layer 2 Schema (Domain Modules)
const Layer2Schema = z.object({
    modules: z.array(z.string().regex(/^[a-z]+(_[a-z]+)+_module$/)),
    module_descriptions: z.record(z.string(), z.string()),
});

// Layer 3 Schema (Raw Features)
const Layer3Schema = z.object({
    features: z.array(z.object({
        sentence_number: z.number(),
        sentence_text: z.string(),
        feature: z.string(),
        module: z.string(),
    })),
});

// Layer 4 Schema (User Stories)
const Layer4Schema = z.object({
    user_stories: z.array(z.object({
        story: z.string(),
        actor: z.string(),
        module: z.string(),
        feature_reference: z.string(),
    })),
});

// Validation Schema
const ValidationSchema = z.object({
    layer: z.string(),
    is_valid: z.boolean(),
    schema_errors: z.array(z.string()).optional(),
    naming_errors: z.array(z.string()).optional(),
    missing_fields: z.array(z.string()).optional(),
    contradictions: z.array(z.string()).optional(),
    hallucination_risks: z.array(z.string()).optional(),
    recommendations: z.array(z.string()).optional(),
});

// Domain Noun Validation Schema
const DomainNounValidationSchema = z.object({
    is_valid: z.boolean(),
    domain_nouns_found: z.array(z.string()),
    suggested_replacements: z.record(z.string(), z.string()).optional(),
    validation_message: z.string(),
});

// User Flow Schema (High-Level Overview)
const UserFlowSchema = z.object({
    overview: z.string().describe("High-level description of how the system works end-to-end"),
    primary_flows: z.array(z.object({
        flow_name: z.string().describe("Name of the user flow"),
        actor: z.string().describe("Who performs this flow"),
        steps: z.array(z.string()).describe("Sequential steps in the flow"),
        goal: z.string().describe("What the user achieves with this flow"),
    })).describe("Main user flows through the system"),
    entry_points: z.array(z.string()).describe("How users enter/access the system"),
    key_interactions: z.array(z.string()).describe("Critical user-system interactions"),
});

// Business Rules Schema
const BusinessRulesSchema = z.object({
    rules: z.array(z.string()).describe("List of business rules extracted from transcript"),
    notes: z.string().optional().describe("Additional notes about business rules"),
});

// Data Model Schema
const DataModelSchema = z.object({
    entities: z.array(z.object({
        name: z.string(),
        description: z.string().optional(),
        fields: z.array(z.object({
            name: z.string(),
            type: z.string().optional(),
            description: z.string().optional(),
        })).optional(),
    })).describe("Data entities in the system"),
    relationships: z.array(z.object({
        from_entity: z.string(),
        to_entity: z.string(),
        relationship_type: z.string().optional(),
        description: z.string().optional(),
    })).optional().describe("Relationships between entities"),
});

// System Architecture Schema
const SystemArchitectureSchema = z.object({
    components: z.array(z.object({
        name: z.string(),
        type: z.string().optional(),
        description: z.string().optional(),
    })).describe("System components"),
    data_flow: z.string().optional().describe("Description of data flow through the system"),
    messaging: z.array(z.string()).optional().describe("Messaging patterns or protocols used"),
    integrations: z.array(z.object({
        name: z.string(),
        type: z.string().optional(),
        description: z.string().optional(),
    })).optional().describe("External integrations"),
});

// Notifications Schema
const NotificationsSchema = z.object({
    notification_rules: z.array(z.object({
        when: z.string().describe("When the notification is triggered"),
        who: z.string().describe("Who receives the notification"),
        channel: z.string().optional().describe("Notification channel (email, SMS, push, etc.)"),
        description: z.string().optional(),
    })).describe("Notification rules"),
});

// Roles & Permissions Schema
const RolesPermissionsSchema = z.object({
    roles: z.array(z.object({
        role_name: z.string(),
        permissions: z.array(z.string()).optional(),
        description: z.string().optional(),
    })).describe("Roles and their permissions"),
});

// Risks & Mitigations Schema
const RisksMitigationsSchema = z.object({
    risks: z.array(z.object({
        risk: z.string().describe("Identified risk"),
        mitigation: z.string().optional().describe("Mitigation strategy"),
        severity: z.string().optional().describe("Risk severity (High, Medium, Low)"),
    })).describe("Risks and their mitigations"),
});

// Analytics & Metrics Schema
const AnalyticsMetricsSchema = z.object({
    metrics: z.array(z.object({
        metric_name: z.string(),
        description: z.string().optional(),
        measurement: z.string().optional().describe("How it's measured"),
    })).describe("Analytics and metrics to track"),
});

// Final Output Schema
interface FinalOutput {
    // Layer 0
    layer0: z.infer<typeof Layer0Schema>;
    // Layer 1
    layer1: z.infer<typeof Layer1Schema>;
    // Layer 2
    layer2: z.infer<typeof Layer2Schema>;
    // Layer 3
    layer3: z.infer<typeof Layer3Schema>;
    // Layer 4
    layer4: z.infer<typeof Layer4Schema>;
    // Scope V0 (using scoping engine)
    scope_v0_table: Array<{
        module: string;
        feature: string;
        priority: "Must" | "Nice";
        complexity: "High" | "Med" | "Low";
    }>;
    out_of_scope: string[];
    assumptions: string[];
    dependencies: string[];
    // User Flow (High-Level Overview)
    user_flow: z.infer<typeof UserFlowSchema>;
    // Business Rules
    business_rules: z.infer<typeof BusinessRulesSchema>;
    // Data Model
    data_model: z.infer<typeof DataModelSchema>;
    // System Architecture
    system_architecture: z.infer<typeof SystemArchitectureSchema>;
    // Notifications
    notifications: z.infer<typeof NotificationsSchema>;
    // Roles & Permissions
    roles_permissions: z.infer<typeof RolesPermissionsSchema>;
    // Risks & Mitigations
    risks_mitigations: z.infer<typeof RisksMitigationsSchema>;
    // Analytics & Metrics
    analytics_metrics: z.infer<typeof AnalyticsMetricsSchema>;
    // Metadata
    generated_at: string;
    validation_results: Array<z.infer<typeof ValidationSchema>>;
}

// ============================================================================
// Helper Functions
// ============================================================================

const PLACEHOLDER_TEXT = "[PASTE YOUR TRANSCRIPT HERE]";
const MAX_RETRIES = 3;
const RETRY_DELAY_MS = 1000;

/**
 * Parses JSON from agent response, handling markdown code blocks and errors
 */
function parseJsonResponse(content: unknown, context: string): any {
    try {
        let jsonStr: string;
        
        if (typeof content === 'string') {
            jsonStr = content
                .replace(/```json\n?/g, "")
                .replace(/```\n?/g, "")
                .trim();
        } else {
            jsonStr = JSON.stringify(content);
        }

        // Find the start of JSON (first { or [)
        const jsonStart = jsonStr.search(/[\{\[]/);
        if (jsonStart === -1) {
            throw new Error("No JSON object or array found in response");
        }

        jsonStr = jsonStr.substring(jsonStart);

        // Find matching closing brace/bracket by tracking depth
        let depth = 0;
        let inString = false;
        let escapeNext = false;
        let jsonEnd = -1;

        for (let i = 0; i < jsonStr.length; i++) {
            const char = jsonStr[i];
            
            if (escapeNext) {
                escapeNext = false;
                continue;
            }
            
            if (char === '\\') {
                escapeNext = true;
                continue;
            }
            
            if (char === '"') {
                inString = !inString;
                continue;
            }
            
            if (!inString) {
                if (char === '{' || char === '[') {
                    depth++;
                } else if (char === '}' || char === ']') {
                    depth--;
                    if (depth === 0) {
                        jsonEnd = i + 1;
                        break;
                    }
                }
            }
        }

        if (jsonEnd > 0) {
            jsonStr = jsonStr.substring(0, jsonEnd);
        }

        // Fix unescaped newlines in string values
        // This regex finds string values that contain unescaped newlines
        // Pattern: "text\nmore text" -> "text\\nmore text"
        jsonStr = jsonStr.replace(/(:\s*")([^"]*?)(\n)([^"]*?)(")/g, '$1$2\\n$4$5');
        
        // Also handle newlines at the start or end of string values
        jsonStr = jsonStr.replace(/(:\s*")(\n)([^"]*?)(")/g, '$1\\n$3$4');
        jsonStr = jsonStr.replace(/(:\s*")([^"]*?)(\n)(")/g, '$1$2\\n$4');

        // Remove trailing commas before closing braces/brackets
        jsonStr = jsonStr.replace(/,(\s*[}\]])/g, '$1');

        // Try parsing
        try {
            return JSON.parse(jsonStr);
        } catch (parseError) {
            // If parsing fails, try to fix common issues more aggressively
            // Replace unescaped newlines that aren't in strings (outside quotes)
            let fixedJson = jsonStr;
            let inString2 = false;
            let escapeNext2 = false;
            let result = '';
            
            for (let i = 0; i < fixedJson.length; i++) {
                const char = fixedJson[i];
                
                if (escapeNext2) {
                    result += char;
                    escapeNext2 = false;
                    continue;
                }
                
                if (char === '\\') {
                    result += char;
                    escapeNext2 = true;
                    continue;
                }
                
                if (char === '"') {
                    inString2 = !inString2;
                    result += char;
                    continue;
                }
                
                // If we're not in a string and find a newline, replace with space
                if (!inString2 && char === '\n') {
                    result += ' ';
                } else {
                    result += char;
                }
            }
            
            try {
                return JSON.parse(result);
            } catch (secondError) {
                // Last resort: show more context in error
                const preview = typeof content === 'string' 
                    ? content.substring(Math.max(0, content.indexOf('{')), Math.min(content.length, content.indexOf('{') + 1000))
                    : JSON.stringify(content).substring(0, 1000);
                
                throw new Error(
                    `Failed to parse JSON response for ${context}: ${parseError instanceof Error ? parseError.message : String(parseError)}\n` +
                    `Attempted fixes also failed: ${secondError instanceof Error ? secondError.message : String(secondError)}\n` +
                    `JSON preview: ${preview}`
                );
            }
        }
    } catch (error) {
        const preview = typeof content === 'string' 
            ? content.substring(0, 1000)
            : JSON.stringify(content).substring(0, 1000);
        
        throw new Error(
            `Failed to parse JSON response for ${context}: ${error instanceof Error ? error.message : String(error)}\n` +
            `Content preview: ${preview}`
        );
    }
}

/**
 * Smart prompt truncation - preserves important context while reducing length
 */
function truncatePromptSmart(prompt: string, maxLength: number = 15000): string {
    if (prompt.length <= maxLength) {
        return prompt;
    }
    
    // Try to preserve structure by finding key sections
    const sections = prompt.split(/\n\n+/);
    const truncated: string[] = [];
    let currentLength = 0;
    
    // Priority order: keep instructions, then context summaries, then data
    const priorityKeywords = [
        'EXTRACT', 'ANALYZE', 'GENERATE', 'REMEMBER', 'IMPORTANT', 'CRITICAL',
        'TRANSCRIPT:', 'MODULES:', 'CONTEXT:', 'LAYER', 'AVAILABLE'
    ];
    
    // First pass: add high-priority sections
    for (const section of sections) {
        const hasPriority = priorityKeywords.some(keyword => 
            section.toUpperCase().includes(keyword)
        );
        
        if (hasPriority && currentLength + section.length <= maxLength * 0.7) {
            truncated.push(section);
            currentLength += section.length;
        }
    }
    
    // Second pass: add remaining sections up to limit
    for (const section of sections) {
        if (truncated.includes(section)) continue;
        
        if (currentLength + section.length <= maxLength) {
            truncated.push(section);
            currentLength += section.length;
        } else {
            // Add partial section if there's room
            const remaining = maxLength - currentLength - 100; // 100 chars for truncation notice
            if (remaining > 500) {
                truncated.push(section.substring(0, remaining) + '\n\n[... truncated ...]');
            }
            break;
        }
    }
    
    return truncated.join('\n\n') + '\n\n[Note: Content truncated to prevent adapter errors]';
}

/**
 * Extracts content from agent result
 */
function extractContentFromResult(result: any): string {
    // Handle response format per LangChain agent response structure
    // Agents return state with messages array
    let content: string;
    
    if (result.messages && Array.isArray(result.messages) && result.messages.length > 0) {
        const lastMessage = result.messages[result.messages.length - 1];
        // Handle different message types
        if (lastMessage && typeof lastMessage === 'object' && 'content' in lastMessage) {
            const msgContent = (lastMessage as any).content;
            content = typeof msgContent === 'string' ? msgContent : JSON.stringify(msgContent);
        } else {
            // Try to get content from message directly
            content = typeof lastMessage === 'string' ? lastMessage : JSON.stringify(lastMessage);
        }
    } else if ((result as any).content) {
        // Fallback: check if result has content property
        const resultContent = (result as any).content;
        content = typeof resultContent === 'string' ? resultContent : JSON.stringify(resultContent);
    } else {
        // Last resort: stringify the entire result
        content = JSON.stringify(result);
    }

    if (!content || content.trim().length === 0) {
        throw new Error("Empty response from agent");
    }

    return content;
}

/**
 * Invokes a sub-agent with retry logic and error escalation
 * Following LangChain best practices: https://docs.langchain.com/oss/javascript/langchain/agents
 */
async function invokeAgentWithRetry(
    agent: ReturnType<typeof createAgent>,
    prompt: string,
    context: string,
    maxRetries: number = MAX_RETRIES
): Promise<string> {
    let lastError: Error | null = null;
    let currentPrompt = prompt;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        let messages: any[] = [];
        try {
            // Ensure prompt is valid
            if (!currentPrompt || currentPrompt.trim().length === 0) {
                throw new Error("Prompt cannot be empty");
            }
            
            // Use HumanMessage instances (same as tools.ts which works)
            // The error might be due to state initialization, not message format
            messages = [new HumanMessage(currentPrompt)];
            
            // Ensure messages array is valid
            if (!Array.isArray(messages) || messages.length === 0) {
                throw new Error("Messages array is invalid");
            }
            
            // Invoke agent with properly formatted state
            // The error "Cannot read properties of undefined (reading 'reduce')" 
            // can occur in the Ollama adapter when the model response is malformed
            // Add retry logic with exponential backoff for this specific error
            let result;
            let retryCount = 0;
            const maxAdapterRetries = 2;
            
            while (retryCount <= maxAdapterRetries) {
                try {
                    result = await agent.invoke({
                        messages: messages
                    });
                    break; // Success, exit retry loop
                } catch (invokeError) {
                    // Check if it's the reduce error from the Ollama adapter
                    if (invokeError instanceof Error && 
                        (invokeError.message.includes('reduce') || 
                         invokeError.stack?.includes('mapGenerateContentResultToChatResult'))) {
                        
                        if (retryCount < maxAdapterRetries) {
                            retryCount++;
                            // Wait before retrying (exponential backoff)
                            const delay = Math.min(1000 * Math.pow(2, retryCount - 1), 5000);
                            await new Promise(resolve => setTimeout(resolve, delay));
                            continue; // Retry
                        } else {
                            // Last attempt failed, try with a smarter truncated prompt
                            if (currentPrompt.length > 15000) {
                                console.warn(chalk.yellow(`⚠️  Reducing prompt length intelligently and retrying...`));
                                currentPrompt = truncatePromptSmart(currentPrompt, 15000);
                                retryCount = 0; // Reset and try again with shorter prompt
                                continue;
                            } else if (currentPrompt.length > 8000) {
                                // Try even more aggressive truncation
                                console.warn(chalk.yellow(`⚠️  Further reducing prompt length...`));
                                currentPrompt = truncatePromptSmart(currentPrompt, 8000);
                                retryCount = 0;
                                continue;
                            }
                            throw new Error(
                                `Ollama adapter error after ${maxAdapterRetries} retries. ` +
                                `This may be due to model response format issues. ` +
                                `Original error: ${invokeError.message}`
                            );
                        }
                    } else {
                        // Different error, re-throw immediately
                        throw invokeError;
                    }
                }
            }
            
            // If we get here, the invocation succeeded
            return extractContentFromResult(result!);
        } catch (error) {
            const errorDetails = error instanceof Error 
                ? `${error.message}${error.stack ? `\nStack: ${error.stack.substring(0, 1000)}` : ''}`
                : String(error);
            lastError = error instanceof Error ? error : new Error(String(error));
            
            // Log detailed error for debugging
            if (attempt === 1) {
                console.error(chalk.red(`\n❌ Attempt ${attempt} failed for ${context}`));
                console.error(chalk.gray(`Error: ${errorDetails}`));
                // Log the agent type and message format for debugging
                console.error(chalk.gray(`Agent type: ${typeof agent}`));
                console.error(chalk.gray(`Messages type: ${Array.isArray(messages) ? 'array' : typeof messages}`));
                console.error(chalk.gray(`Message count: ${messages.length}`));
            }
            
            // Error escalation: narrow prompt on retry
            if (attempt < maxRetries) {
                if (attempt === 2) {
                    // Second attempt: add more specific instructions
                    currentPrompt = `${currentPrompt}\n\nIMPORTANT: Ensure your response is valid JSON only. Double-check all field names and types match the schema exactly.`;
                }
                await new Promise(resolve => setTimeout(resolve, RETRY_DELAY_MS * attempt));
                continue;
            }
        }
    }

    // Final fallback: return safe mode response
    throw new Error(
        `Failed to invoke agent for ${context} after ${maxRetries} attempts: ${lastError?.message || 'Unknown error'}\n` +
        `This is a critical error. Please check the transcript and try again.`
    );
}

/**
 * Validates transcript content
 */
function validateTranscript(transcript: string): void {
    if (!transcript || transcript.trim().length === 0) {
        throw new Error("Transcript file is empty. Please add content to 'transcript.txt'.");
    }

    if (transcript.trim().length < 50) {
        console.warn(chalk.yellow("Warning: Transcript seems very short. Results may be incomplete."));
    }

    if (transcript.includes(PLACEHOLDER_TEXT)) {
        throw new Error(
            "Transcript file contains placeholder text. Please replace '[PASTE YOUR TRANSCRIPT HERE]' with your actual transcript."
        );
    }
}

/**
 * Deterministic Order Enforcer
 * Sorts modules alphabetically, features by sentence number, stories by feature order
 */
function enforceDeterministicOrder(data: any): any {
    // Sort modules alphabetically
    if (data.layer2?.modules) {
        data.layer2.modules = [...data.layer2.modules].sort();
    }

    // Sort features by sentence number
    if (data.layer3?.features) {
        data.layer3.features = [...data.layer3.features].sort((a: any, b: any) => 
            a.sentence_number - b.sentence_number
        );
    }

    // Sort user stories by feature reference (maintains feature order)
    if (data.layer4?.user_stories) {
        data.layer4.user_stories = [...data.layer4.user_stories].sort((a: any, b: any) => {
            const aNum = parseInt(a.feature_reference.match(/\d+/)?.[0] || "0");
            const bNum = parseInt(b.feature_reference.match(/\d+/)?.[0] || "0");
            return aNum - bNum;
        });
    }

    // Sort scope table by module, then feature
    if (data.scope_v0_table) {
        data.scope_v0_table = [...data.scope_v0_table].sort((a: any, b: any) => {
            const aModule = a?.module || '';
            const bModule = b?.module || '';
            const aFeature = a?.feature || '';
            const bFeature = b?.feature || '';
            
            if (aModule !== bModule) {
                return aModule.localeCompare(bModule);
            }
            return aFeature.localeCompare(bFeature);
        });
    }

    return data;
}

/**
 * Normalizes complexity and priority values
 */
function normalizeComplexity(value: string): "High" | "Med" | "Low" {
    const normalized = value.toLowerCase().trim();
    if (normalized === "high" || normalized === "h") return "High";
    if (normalized === "medium" || normalized === "med" || normalized === "m") return "Med";
    if (normalized === "low" || normalized === "l") return "Low";
    return "Med";
}

function normalizePriority(value: string): "Must" | "Nice" {
    const normalized = value.toLowerCase().trim();
    if (normalized === "must" || normalized === "must-have" || normalized === "required" || normalized === "essential") {
        return "Must";
    }
    if (normalized === "nice" || normalized === "nice-to-have" || normalized === "optional") {
        return "Nice";
    }
    return "Must";
}

function normalizeScopeData(data: any): any {
    if (data && Array.isArray(data.scope_v0_table)) {
        data.scope_v0_table = data.scope_v0_table.map((item: any) => {
            if (item.complexity) item.complexity = normalizeComplexity(item.complexity);
            if (item.priority) item.priority = normalizePriority(item.priority);
            return item;
        });
    }
    return data;
}

// ============================================================================
// Main Execution Function
// ============================================================================

async function main() {
    console.log(chalk.bold.blue("\n📄 Universal Transcript Scoper - 4-Layer Architecture"));
    console.log(chalk.gray("Processing transcript through specialized agent layers...\n"));

    const transcriptPath = path.join(process.cwd(), "transcript.txt");

    if (!fs.existsSync(transcriptPath)) {
        console.error(chalk.red(`Error: Could not find 'transcript.txt'. Please create it and paste your transcript there.`));
        process.exit(1);
    }

    let transcript: string;
    try {
        transcript = fs.readFileSync(transcriptPath, "utf-8");
    } catch (error) {
        console.error(chalk.red(`Error reading transcript file: ${error instanceof Error ? error.message : String(error)}`));
        process.exit(1);
    }

    try {
        validateTranscript(transcript);
    } catch (error) {
        console.error(chalk.red(error instanceof Error ? error.message : String(error)));
        process.exit(1);
    }

    const spinner = ora('Initializing 4-layer architecture...').start();
    const validationResults: Array<z.infer<typeof ValidationSchema>> = [];

    // ====================================================================
    // AI System Detection (Chain of Thought - Pre-processing)
    // ====================================================================
    spinner.text = "Detecting AI system characteristics using chain-of-thought reasoning...";
    
    let aiSystemAnalysis: any = null;
    let aiSystemNotes = "";
    let hasAIIndicators = false;
    
    try {
        // Use chain-of-thought agent to analyze AI system
        const aiDetectionPrompt = `Analyze this transcript using chain-of-thought reasoning to detect AI-based systems.

TRANSCRIPT:
${transcript.substring(0, 8000)}${transcript.length > 8000 ? '\n\n[... transcript continues ...]' : ''}

CRITICAL: Distinguish between TRUE AI/LLM systems and rule-based systems.

Follow the chain-of-thought process:
1. Detect AI-related keywords (AI, LLM, GPT, Claude, language model, conversational AI, etc.)
2. Analyze context - Does it mention using LLMs, language models, or just keyword matching?
3. Reason about system type:
   - If mentions "AI", "LLM", "GPT", "Claude", "language model", "conversational AI" → TRUE AI SYSTEM
   - If only mentions "keyword matching", "rules", "patterns" without AI context → RULE-BASED SYSTEM
   - If mentions "AI" but describes keyword matching, determine if it's hybrid or mislabeled
4. Infer characteristics based on TRUE system type
5. Document reasoning chain with specific markers

IMPORTANT: 
- If transcript explicitly mentions "AI", "LLM", "GPT", "Claude", "language model" → It's an AI system, NOT rule-based
- Don't default to "rule-based" just because it mentions keywords - check if AI/LLM is mentioned
- If both AI and keyword matching are mentioned, it's likely an AI system that uses keywords as triggers, not a pure rule-based system

Return JSON with complete analysis.`;

        const aiDetectionResponse = await invokeAgentWithRetry(
            aiSystemDetectionAgent,
            aiDetectionPrompt,
            "AI System Detection"
        );

        try {
            aiSystemAnalysis = parseJsonResponse(aiDetectionResponse, "AI System Detection");
            
            // Check for strong AI indicators - be aggressive in detection
            const chain = aiSystemAnalysis.reasoning_chain;
            const detectedKeywords = aiSystemAnalysis.detected_keywords || [];
            const systemType = chain?.step3_system_type?.toLowerCase() || '';
            
            // Strong AI keywords that definitely indicate AI systems
            const strongAIKeywords = ['ai', 'llm', 'gpt', 'claude', 'openai', 'anthropic', 'language model', 'conversational ai', 'machine learning', 'neural network'];
            const hasStrongAIKeywords = detectedKeywords.some((kw: string) => 
                strongAIKeywords.some(aiKw => kw.toLowerCase().includes(aiKw.toLowerCase()))
            );
            
            // Determine if it's an AI system - prioritize keyword detection over agent classification
            const isAISystemByKeywords = hasStrongAIKeywords;
            const isAISystemByAgent = chain?.step4_characteristics?.is_ai_system === true ||
                                     systemType.includes('ai') || 
                                     systemType.includes('llm') ||
                                     chain?.step4_characteristics?.llm_powered === true;
            
            // If we have strong AI keywords, it's definitely an AI system (override agent if needed)
            hasAIIndicators = isAISystemByKeywords || isAISystemByAgent || aiSystemAnalysis.has_ai_system;
            
            // Override agent classification if keywords suggest AI but agent said rule-based
            if (hasStrongAIKeywords && chain && chain.step4_characteristics?.is_ai_system === false) {
                console.warn(chalk.yellow("⚠️  Overriding rule-based classification - strong AI keywords detected, forcing AI system classification"));
                if (!chain.step4_characteristics) chain.step4_characteristics = {};
                chain.step4_characteristics.is_ai_system = true;
                chain.step4_characteristics.llm_powered = true;
                chain.step3_system_type = 'AI/LLM-powered system';
                chain.step3_ai_confidence = 'High';
            }
            
            if (hasAIIndicators && chain) {
                    aiSystemNotes = "\n\nCRITICAL AI SYSTEM DETECTION (Chain-of-Thought Analysis):\n\n" +
                        "STEP 1 - KEYWORD DETECTION:\n" +
                        `${chain.step1_keyword_detection || 'AI keywords detected'}\n\n` +
                        "STEP 2 - CONTEXT ANALYSIS:\n" +
                        `${chain.step2_context_analysis || 'Context indicates AI/LLM system'}\n\n` +
                        "STEP 3 - SYSTEM TYPE:\n" +
                        `${chain.step3_system_type || 'AI/LLM-powered system'}\n` +
                        `AI Confidence: ${chain.step3_ai_confidence || 'High'}\n\n` +
                        "STEP 4 - INFERRED CHARACTERISTICS:\n" +
                        `- Is AI System: ${chain.step4_characteristics?.is_ai_system !== false ? 'YES' : 'NO'}\n` +
                        (chain.step4_characteristics ? 
                            `- Conversational Interface: ${chain.step4_characteristics.conversational_interface || 'Unknown'}\n` +
                            `- LLM-Powered: ${chain.step4_characteristics.llm_powered || 'Unknown'}\n` +
                            `- Natural Language Processing: ${chain.step4_characteristics.natural_language_processing || 'Unknown'}\n` +
                            `- User-AI Interaction: ${chain.step4_characteristics.user_ai_interaction || 'Unknown'}\n` +
                            (chain.step4_characteristics.other_characteristics ? 
                                `- Other: ${chain.step4_characteristics.other_characteristics.join(', ')}\n` : '')
                            : 'Characteristics inferred\n') +
                        "\nSTEP 5 - INFERENCE MARKERS:\n" +
                        (chain.step5_inference_markers?.inferences ? 
                            chain.step5_inference_markers.inferences.map((inf: any, idx: number) => 
                                `${idx + 1}. ${inf.inference} - ${inf.marker}\n   Reasoning: ${inf.reasoning} (Confidence: ${inf.confidence || 'Medium'})`
                            ).join('\n') : 
                            'Use markers: "(inferred from AI keywords: [specific context])"') +
                        "\n\nCRITICAL: This is an AI/LLM-powered system, NOT a rule-based system. Mark all AI-related inferences with the specific markers provided above.";
            } else if (hasStrongAIKeywords) {
                // Even if agent didn't classify as AI, strong keywords mean it's AI
                hasAIIndicators = true;
                aiSystemNotes = "\n\nCRITICAL AI SYSTEM DETECTION:\n" +
                    "Strong AI keywords detected: " + detectedKeywords.filter((kw: string) => 
                        strongAIKeywords.some(aiKw => kw.toLowerCase().includes(aiKw.toLowerCase()))
                    ).join(', ') + "\n" +
                    "This is an AI/LLM-powered system, NOT rule-based.\n" +
                    "Infer: LLM-powered interactions, natural language processing, conversational AI capabilities.\n" +
                    "Mark with: '(inferred from AI keywords: [specific keyword])'";
                console.warn(chalk.yellow("⚠️  Strong AI keywords detected - classifying as AI system despite agent classification."));
            }
        } catch (error) {
            console.warn(chalk.yellow("⚠️  AI detection analysis failed, using fallback keyword detection"));
            // Fallback to simple keyword detection
            const aiKeywords = [
                'agent', 'agents', 'ai conversational', 'conversational ai', 'chatbot', 'chat bot',
                'llm', 'language model', 'natural language', 'nlp', 'gpt', 'claude', 'openai',
                'conversational interface', 'conversational flow', 'conversational system',
                'ai assistant', 'virtual assistant', 'intelligent agent', 'ai-powered',
                'machine learning', 'ml model', 'neural network', 'deep learning'
            ];
            const transcriptLower = transcript.toLowerCase();
            hasAIIndicators = aiKeywords.some(keyword => transcriptLower.includes(keyword.toLowerCase()));
            if (hasAIIndicators) {
                aiSystemNotes = "\n\nCRITICAL AI SYSTEM DETECTION:\n" +
                    "The transcript contains AI-related keywords. " +
                    "Infer this as an AI-based system and mark inferences with '(inferred from AI keywords)'. ";
            }
        }
    } catch (error) {
        console.warn(chalk.yellow("⚠️  AI system detection failed, continuing without AI analysis"));
        hasAIIndicators = false;
    }

    try {
        // Verify agents are properly initialized
        if (!transcriptUnderstandingAgent) {
            throw new Error("transcriptUnderstandingAgent is not initialized");
        }

        // ====================================================================
        // LAYER 0: Transcript Understanding Agent
        // ====================================================================
        spinner.text = "LAYER 0: Understanding transcript and detecting domain...";
        
        const layer0Prompt = `Analyze this transcript and extract domain understanding:

TRANSCRIPT:
${transcript.substring(0, 5000)}${transcript.length > 5000 ? '\n\n[... transcript truncated for processing ...]' : ''}
${aiSystemNotes}

Extract domain recognition, key actors, problems, goals, constraints, hidden motivations, conflicts, timeline mentions, and risks.

${hasAIIndicators ? 'IMPORTANT: If you detect AI/agent/conversational keywords, infer AI-based system characteristics and mark them as "(inferred from AI keywords)".' : ''}`;
        
        const layer0Response = await invokeAgentWithRetry(
            transcriptUnderstandingAgent,
            layer0Prompt,
            "Layer 0 - Transcript Understanding"
        );

        let layer0Data: z.infer<typeof Layer0Schema>;
        try {
            const parsed = parseJsonResponse(layer0Response, "Layer 0");
            layer0Data = Layer0Schema.parse(parsed);
        } catch (error) {
            if (error instanceof z.ZodError) {
                throw new Error(
                    `Layer 0 validation failed:\n${error.issues.map((e: z.ZodIssue) => `- ${e.path.join('.')}: ${e.message}`).join('\n')}`
                );
            }
            throw error;
        }

        // Validate Layer 0
        const layer0Validation = await invokeAgentWithRetry(
            selfValidationAgent,
            `Validate Layer 0 output:\n${JSON.stringify(layer0Data, null, 2)}`,
            "Layer 0 Validation"
        );
        const layer0ValidationResult = parseJsonResponse(layer0Validation, "Layer 0 Validation");
        validationResults.push(ValidationSchema.parse(layer0ValidationResult));

        // ====================================================================
        // Domain Detection (Pre-processing for Layer 2)
        // ====================================================================
        spinner.text = "Detecting domain and business model...";
        
        // Optimize domain detection prompt for long transcripts
        const domainTranscript = transcript.length > 3000 
            ? transcript.substring(0, 3000) + "\n\n[... transcript continues ...]"
            : transcript;
        
        const domainDetectionPrompt = `Classify this transcript:

TRANSCRIPT:
${domainTranscript}`;
        
        const domainResponse = await invokeAgentWithRetry(
            domainDetectionAgent,
            domainDetectionPrompt,
            "Domain Detection"
        );
        const domainInfo = parseJsonResponse(domainResponse, "Domain Detection");

        // ====================================================================
        // LAYER 1: Universal PRD Core Agent (Domain-Agnostic)
        // ====================================================================
        spinner.text = "LAYER 1: Extracting universal PRD core (domain-agnostic)...";
        
        // Optimize Layer 1 prompt - use summary for long transcripts
        const layer1Transcript = transcript.length > 4000 
            ? transcript.substring(0, 4000) + "\n\n[... transcript continues ...]"
            : transcript;
        
        const layer1Prompt = `Extract universal PRD core from this transcript. Use ONLY generic terms - NO domain-specific nouns.
    
    TRANSCRIPT:
${layer1Transcript}

LAYER 0 SUMMARY:
- Domain: ${layer0Data.domain}
- Key Actors: ${layer0Data.key_actors.slice(0, 5).join(', ')}
- Key Problems: ${layer0Data.key_problems.slice(0, 3).join('; ')}
- Key Goals: ${layer0Data.key_goals.slice(0, 3).join('; ')}

${hasAIIndicators && aiSystemAnalysis && aiSystemAnalysis.reasoning_chain?.step4_characteristics?.is_ai_system !== false ? 
  `CRITICAL: AI/LLM SYSTEM DETECTED (Chain-of-Thought Analysis):\n` +
  `System Type: ${aiSystemAnalysis.reasoning_chain?.step3_system_type || 'AI/LLM-powered system'}\n` +
  `AI Confidence: ${aiSystemAnalysis.reasoning_chain?.step3_ai_confidence || 'High'}\n` +
  `Detected Keywords: ${aiSystemAnalysis.detected_keywords?.join(', ') || 'AI-related keywords'}\n` +
  `\nThis is a TRUE AI/LLM system, NOT a rule-based system.\n` +
  `\nInferred Characteristics:\n` +
  (aiSystemAnalysis.reasoning_chain?.step4_characteristics ? 
    `- Is AI System: YES\n` +
    `- LLM-Powered: ${aiSystemAnalysis.reasoning_chain.step4_characteristics.llm_powered !== false ? 'YES' : 'Yes (inferred from AI keywords)'}\n` +
    `- Conversational Interface: ${aiSystemAnalysis.reasoning_chain.step4_characteristics.conversational_interface || 'Yes (inferred from AI keywords)'}\n` +
    `- Natural Language Processing: ${aiSystemAnalysis.reasoning_chain.step4_characteristics.natural_language_processing !== false ? 'YES' : 'Yes (inferred from AI keywords)'}\n` +
    `- User-AI Interaction: ${aiSystemAnalysis.reasoning_chain.step4_characteristics.user_ai_interaction || 'Users interact with AI/LLM (inferred from AI keywords)'}\n` : '') +
  `\nIMPORTANT: This system uses AI/LLM capabilities. Do NOT classify as rule-based.\n` +
  `Use these specific inference markers:\n` +
  (aiSystemAnalysis.recommended_markers?.map((m: string) => `- ${m}`).join('\n') || 
   aiSystemAnalysis.reasoning_chain?.step5_inference_markers?.inferences?.map((inf: any) => `- ${inf.marker}`).join('\n') || 
   '- (inferred from AI keywords: [specific context])') +
  `\n` : 
  hasAIIndicators ? 
  'CRITICAL: AI SYSTEM DETECTED - The transcript contains AI-related keywords (AI, LLM, GPT, Claude, etc.). This is an AI/LLM-powered system, NOT rule-based. Infer AI-based system characteristics and mark with "(inferred from AI keywords)".\n' : ''}

CRITICAL FOR ACTORS:
- ONLY include people who will actually USE the system (end users)
- EXCLUDE: project managers, organizational sponsors, service provider representatives, implementation team members
- ONLY include: actual end users who interact with the product (e.g., Media Buyers, Campaign Managers, Analysts)

CRITICAL FOR MARKING INFERENCES:
- If you infer information from context, mark it clearly
- Use "(inferred)" for derived information
- Use "(assumed)" for assumed information
- Use "(inferred from [source])" when source is identifiable
- Use "(inferred from AI keywords)" when inferring AI system characteristics from keywords like "agent", "conversational AI", etc.

Remember: Use generic terms like "user", "actor", "system", "workflow" - NEVER domain nouns like "hotel", "guest", "seller", etc.`;
        
        const layer1Response = await invokeAgentWithRetry(
            universalPRDCoreAgent,
            layer1Prompt,
            "Layer 1 - Universal PRD Core"
        );

        let layer1Data: z.infer<typeof Layer1Schema>;
        try {
            const parsed = parseJsonResponse(layer1Response, "Layer 1");
            layer1Data = Layer1Schema.parse(parsed);
        } catch (error) {
            if (error instanceof z.ZodError) {
                throw new Error(
                    `Layer 1 validation failed:\n${error.issues.map((e: z.ZodIssue) => `- ${e.path.join('.')}: ${e.message}`).join('\n')}`
                );
            }
            throw error;
        }

        // Domain Noun Validation for Layer 1
        spinner.text = "Validating Layer 1 for domain nouns...";
        const domainNounValidationPrompt = `Check if this Universal PRD Core contains domain-specific nouns:

${JSON.stringify(layer1Data, null, 2)}`;
        
        const domainNounResponse = await invokeAgentWithRetry(
            domainNounValidatorAgent,
            domainNounValidationPrompt,
            "Domain Noun Validation"
        );
        const domainNounValidation = DomainNounValidationSchema.parse(
            parseJsonResponse(domainNounResponse, "Domain Noun Validation")
        );

        if (!domainNounValidation.is_valid) {
            console.warn(chalk.yellow(`\n⚠️  Domain nouns found in Layer 1: ${domainNounValidation.domain_nouns_found.join(', ')}`));
            console.warn(chalk.yellow("Suggestions:", JSON.stringify(domainNounValidation.suggested_replacements, null, 2)));
        }

        // Validate Layer 1
        const layer1Validation = await invokeAgentWithRetry(
            selfValidationAgent,
            `Validate Layer 1 output:\n${JSON.stringify(layer1Data, null, 2)}`,
            "Layer 1 Validation"
        );
        const layer1ValidationResult = parseJsonResponse(layer1Validation, "Layer 1 Validation");
        validationResults.push(ValidationSchema.parse(layer1ValidationResult));

        // ====================================================================
        // LAYER 2: Domain Module Generator Agent
        // ====================================================================
        spinner.text = "LAYER 2: Generating domain-specific modules...";
        
        const layer2Prompt = `Generate domain modules based on detected domain.

DOMAIN INFO:
${JSON.stringify(domainInfo, null, 2)}

LAYER 0 CONTEXT:
${JSON.stringify(layer0Data, null, 2)}

Generate 3-7 modules following the regex pattern: ^[a-z]+(_[a-z]+)+_module$
Examples:
- Hospitality: guest_request_module, room_booking_module
- Fintech: loan_application_module, payment_processing_module
- Marketplace: seller_onboarding_module, buyer_search_module`;
        
        const layer2Response = await invokeAgentWithRetry(
            domainModuleGeneratorAgent,
            layer2Prompt,
            "Layer 2 - Domain Modules"
        );

        let layer2Data: z.infer<typeof Layer2Schema>;
        try {
            const parsed = parseJsonResponse(layer2Response, "Layer 2");
            // Validate module names match regex
            if (parsed.modules) {
                parsed.modules = parsed.modules.filter((m: string) => /^[a-z]+(_[a-z]+)+_module$/.test(m));
                if (parsed.modules.length < 3 || parsed.modules.length > 7) {
                    throw new Error(`Module count must be between 3 and 7, got ${parsed.modules.length}`);
                }
            }
            layer2Data = Layer2Schema.parse(parsed);
        } catch (error) {
            if (error instanceof z.ZodError) {
                throw new Error(
                    `Layer 2 validation failed:\n${error.issues.map((e: z.ZodIssue) => `- ${e.path.join('.')}: ${e.message}`).join('\n')}`
                );
            }
            throw error;
        }

        // Validate Layer 2
        const layer2Validation = await invokeAgentWithRetry(
            selfValidationAgent,
            `Validate Layer 2 output:\n${JSON.stringify(layer2Data, null, 2)}`,
            "Layer 2 Validation"
        );
        const layer2ValidationResult = parseJsonResponse(layer2Validation, "Layer 2 Validation");
        validationResults.push(ValidationSchema.parse(layer2ValidationResult));

        // ====================================================================
        // LAYER 3: Raw Feature Extraction Agent
        // ====================================================================
        spinner.text = "LAYER 3: Extracting raw features and mapping to modules...";
        
        // Optimize Layer 3 prompt to prevent adapter errors
        // Use summary instead of full transcript, and compact module list
        const transcriptSummary = transcript.length > 3000 
            ? transcript.substring(0, 3000) + "\n\n[... transcript continues - focus on key features ...]"
            : transcript;
        
        // Compact module representation
        const modulesList = layer2Data.modules.map((m: any) => m.name || m).join(', ');
        
        const layer3Prompt = `Extract raw features from transcript and map to modules.
    
TRANSCRIPT SUMMARY:
${transcriptSummary}

AVAILABLE MODULES (${layer2Data.modules.length} total):
${modulesList}

INSTRUCTIONS:
- Split transcript into sentences
- Extract distinct features from each sentence
- Map each feature to the closest module name from the list above
- Use "_unassigned" if no module matches
- Return JSON with features array containing: feature (string), module (string), sentence (string)`;
        
        const layer3Response = await invokeAgentWithRetry(
            rawFeatureExtractionAgent,
            layer3Prompt,
            "Layer 3 - Raw Features"
        );

        let layer3Data: z.infer<typeof Layer3Schema>;
        try {
            const parsed = parseJsonResponse(layer3Response, "Layer 3");
            layer3Data = Layer3Schema.parse(parsed);
        } catch (error) {
            if (error instanceof z.ZodError) {
                throw new Error(
                    `Layer 3 validation failed:\n${error.issues.map((e: z.ZodIssue) => `- ${e.path.join('.')}: ${e.message}`).join('\n')}`
                );
            }
            throw error;
        }

        // Validate Layer 3
        const layer3Validation = await invokeAgentWithRetry(
            selfValidationAgent,
            `Validate Layer 3 output:\n${JSON.stringify(layer3Data, null, 2)}`,
            "Layer 3 Validation"
        );
        const layer3ValidationResult = parseJsonResponse(layer3Validation, "Layer 3 Validation");
        validationResults.push(ValidationSchema.parse(layer3ValidationResult));

        // ====================================================================
        // LAYER 4: Enhanced User Story Generator Agent
        // ====================================================================
        spinner.text = "LAYER 4: Generating user stories...";
        
        // Optimize Layer 4 prompt - use compact representations
        const actorsList = layer1Data.actors.slice(0, 10).join(', ');
        const modulesList4 = layer2Data.modules
            .slice(0, 20)
            .map((m: any) => m.name || m)
            .join(', ');
        const featuresList4 = layer3Data.features
            .slice(0, 30)
            .map((f: any) => f.feature)
            .join(', ');
        
        const layer4Prompt = `Generate user stories using actors, modules, and features.

ACTORS (${layer1Data.actors.length} total):
${actorsList}${layer1Data.actors.length > 10 ? ', ...' : ''}

MODULES (${layer2Data.modules.length} total):
${modulesList4}${layer2Data.modules.length > 20 ? ', ...' : ''}

FEATURES (${layer3Data.features.length} total):
${featuresList4}${layer3Data.features.length > 30 ? ', ...' : ''}

CRITICAL: Generate ONLY product user stories tied to actual system behavior. EXCLUDE:
- Stories about "executing test projects"
- Stories about "introducing teams" or "explaining processes"
- Stories about "sharing documents"
- Stories about "demonstrating capabilities"
- Any internal/meta/project management stories

ONLY include stories where:
- The actor actually uses/interacts with the system
- The action is a system feature/functionality
- The benefit is a product outcome (not a project outcome)

Generate user stories in format: "As a <actor>, I want <action>, so that <benefit>."
Focus on the most important features and map them to appropriate actors and modules.`;
        
        const layer4Response = await invokeAgentWithRetry(
            enhancedUserStoryAgent,
            layer4Prompt,
            "Layer 4 - User Stories"
        );

        let layer4Data: z.infer<typeof Layer4Schema>;
        try {
            const parsed = parseJsonResponse(layer4Response, "Layer 4");
            layer4Data = Layer4Schema.parse(parsed);
        } catch (error) {
            if (error instanceof z.ZodError) {
                throw new Error(
                    `Layer 4 validation failed:\n${error.issues.map((e: z.ZodIssue) => `- ${e.path.join('.')}: ${e.message}`).join('\n')}`
                );
            }
            throw error;
        }

        // Validate Layer 4
        // Include transcript context for hallucination checks
        const transcriptForValidation = transcript.length > 3000 
            ? transcript.substring(0, 3000) + "\n\n[... transcript continues ...]"
            : transcript;
        
        const layer4Validation = await invokeAgentWithRetry(
            selfValidationAgent,
            `Validate Layer 4 output against the original transcript.

ORIGINAL TRANSCRIPT (for reference):
${transcriptForValidation}

LAYER 4 OUTPUT TO VALIDATE:
${JSON.stringify(layer4Data, null, 2)}

Check if all user stories are traceable to the transcript content.`,
            "Layer 4 Validation"
        );
        const layer4ValidationResult = parseJsonResponse(layer4Validation, "Layer 4 Validation");
        validationResults.push(ValidationSchema.parse(layer4ValidationResult));

        // ====================================================================
        // Generate User Flow (High-Level Overview)
        // ====================================================================
        spinner.text = "Generating user flow and high-level overview...";
        
        // Optimize user flow prompt - use compact representations
        const actorsFlow = layer1Data.actors.slice(0, 8).join(', ');
        const modulesFlow = layer2Data.modules
            .slice(0, 15)
            .map((m: any) => m.name || m)
            .join(', ');
        const keyFeaturesFlow = layer3Data.features
            .slice(0, 20)
            .map((f: any) => f.feature)
            .join(', ');
        
        const userFlowPrompt = `You are a product analyst. Analyze the project information and create a user flow overview.

PROJECT: ${layer1Data.project_name}
PROBLEM: ${layer1Data.problem_statement.substring(0, 150)}

ACTORS: ${actorsFlow}${layer1Data.actors.length > 8 ? ', ...' : ''}
MODULES: ${modulesFlow}${layer2Data.modules.length > 15 ? ', ...' : ''}
KEY FEATURES: ${keyFeaturesFlow}${layer3Data.features.length > 20 ? ', ...' : ''}

TASK: Create a JSON document describing how users interact with this system.

REQUIRED JSON STRUCTURE:
{
  "overview": "Brief description of the system workflow",
  "primary_flows": [
    {
      "flow_name": "Name of the user flow",
      "actor": "Which user type performs this flow",
      "steps": ["Step 1", "Step 2", "Step 3"],
      "goal": "What the user achieves"
    }
  ],
  "entry_points": ["How users access the system"],
  "key_interactions": ["Important user-system interactions"]
}

INSTRUCTIONS:
1. Write a brief overview of the system workflow
2. List 3-5 primary user flows with actor, steps, and goal
3. List entry points (how users first access the system)
4. List key interactions (important touchpoints)

Return ONLY valid JSON. All fields are required.`;
        
        let userFlowResponse: string;
        let modelRefused = false;
        
        try {
            userFlowResponse = await invokeAgentWithRetry(
                userFlowGeneratorAgent, // Use dedicated user flow agent
                userFlowPrompt,
                "User Flow Generation"
            );
            
            // Check if model refused the request
            const refusalPatterns = [
                /I'?m\s+sorry/i,
                /I\s+can'?t\s+fulfill/i,
                /I\s+cannot\s+fulfill/i,
                /I\s+can'?t\s+help/i,
                /I\s+cannot\s+help/i,
                /I\s+can'?t\s+assist/i,
                /I\s+cannot\s+assist/i,
                /I\s+can'?t\s+provide/i,
                /I\s+cannot\s+provide/i,
                /refuse/i,
                /decline/i
            ];
            
            modelRefused = refusalPatterns.some(pattern => pattern.test(userFlowResponse));
            
            if (modelRefused) {
                console.warn(chalk.yellow("\n⚠️  Model refused to generate user flow. Using fallback values."));
                userFlowResponse = ""; // Clear response to trigger fallback
            }
        } catch (error) {
            console.warn(chalk.yellow(`\n⚠️  User flow generation failed: ${error instanceof Error ? error.message : String(error)}`));
            console.warn(chalk.yellow("Using fallback values for user flow."));
            userFlowResponse = ""; // Clear response to trigger fallback
            modelRefused = true;
        }

        // Log raw response for debugging (if we got one)
        if (userFlowResponse && !modelRefused) {
            console.log(chalk.gray("\n--- RAW USER FLOW RESPONSE ---"));
            console.log(chalk.gray(userFlowResponse));
            console.log(chalk.gray("--- END RAW RESPONSE ---\n"));
        }

        // Save raw response to JSON file for debugging
        const rawResponsePath = path.join(process.cwd(), "user_flow_raw_response.json");
        try {
            fs.writeFileSync(rawResponsePath, JSON.stringify({
                raw_response: userFlowResponse || "(model refused or error occurred)",
                model_refused: modelRefused,
                timestamp: new Date().toISOString()
            }, null, 2), "utf-8");
            console.log(chalk.blue(`📄 Raw user flow response saved to: ${chalk.bold(rawResponsePath)}`));
        } catch (error) {
            console.warn(chalk.yellow(`⚠️  Could not save raw response: ${error instanceof Error ? error.message : String(error)}`));
        }

        let userFlowData: z.infer<typeof UserFlowSchema>;
        
        // If model refused or response is empty, use fallback immediately
        if (modelRefused || !userFlowResponse || userFlowResponse.trim().length === 0) {
            console.warn(chalk.yellow("⚠️  Using fallback user flow data due to model refusal or empty response."));
            const defaultActor = layer1Data.actors.length > 0 ? layer1Data.actors[0] : "user";
            userFlowData = {
                overview: `Users interact with the ${layer1Data.project_name} system to ${layer1Data.goals[0] || "achieve their goals"}. The system provides a workflow that enables users to complete their primary tasks efficiently.`,
                primary_flows: layer1Data.actors.slice(0, 3).map((actor: string, idx: number) => ({
                    flow_name: `${actor} workflow`,
                    actor: actor,
                    steps: [
                        "Access the system",
                        "Navigate to relevant module",
                        "Perform primary action",
                        "View results or confirmation"
                    ],
                    goal: `Enable ${actor} to complete their primary task`
                })),
                entry_points: ["System login/access interface", "Direct module access"],
                key_interactions: [
                    "User authentication and authorization",
                    "Module navigation and feature access",
                    "Data input and processing",
                    "Result viewing and confirmation"
                ]
            };
        } else {
            try {
                const parsed = parseJsonResponse(userFlowResponse, "User Flow");
                
                // Log parsed response for debugging
                console.log(chalk.gray("\n--- PARSED USER FLOW DATA ---"));
                console.log(chalk.gray(JSON.stringify(parsed, null, 2)));
                console.log(chalk.gray("--- END PARSED DATA ---\n"));
                
                // Save parsed data to JSON file
                const parsedDataPath = path.join(process.cwd(), "user_flow_parsed_data.json");
                try {
                    fs.writeFileSync(parsedDataPath, JSON.stringify({
                        parsed_data: parsed,
                        timestamp: new Date().toISOString()
                    }, null, 2), "utf-8");
                    console.log(chalk.blue(`📄 Parsed user flow data saved to: ${chalk.bold(parsedDataPath)}`));
                } catch (error) {
                    console.warn(chalk.yellow(`⚠️  Could not save parsed data: ${error instanceof Error ? error.message : String(error)}`));
                }
                
                // Validate and provide fallbacks for missing fields
                const defaultActor = layer1Data.actors.length > 0 ? layer1Data.actors[0] : "user";
                const validated = {
                    overview: parsed?.overview || "System workflow to be determined during design phase",
                    primary_flows: Array.isArray(parsed?.primary_flows) && parsed.primary_flows.length > 0
                        ? parsed.primary_flows
                        : [{
                            flow_name: "Primary workflow",
                            actor: defaultActor,
                            steps: ["Access system", "Perform action", "View results"],
                            goal: "Complete primary task"
                        }],
                    entry_points: Array.isArray(parsed?.entry_points) && parsed.entry_points.length > 0
                        ? parsed.entry_points
                        : ["System interface"],
                    key_interactions: Array.isArray(parsed?.key_interactions) && parsed.key_interactions.length > 0
                        ? parsed.key_interactions
                        : ["User-system interaction"]
                };
                userFlowData = UserFlowSchema.parse(validated);
            } catch (error) {
                if (error instanceof z.ZodError) {
                    console.warn(chalk.yellow(`⚠️  User Flow validation failed, using fallback values:\n${error.issues.map((e: z.ZodIssue) => `- ${e.path.join('.')}: ${e.message}`).join('\n')}`));
                    // Use fallback values
                    const defaultActor = layer1Data.actors.length > 0 ? layer1Data.actors[0] : "user";
                    userFlowData = {
                        overview: "System workflow to be determined during design phase",
                        primary_flows: [{
                            flow_name: "Primary workflow",
                            actor: defaultActor,
                            steps: ["Access system", "Perform action", "View results"],
                            goal: "Complete primary task"
                        }],
                        entry_points: ["System interface"],
                        key_interactions: ["User-system interaction"]
                    };
                } else {
                    throw error;
                }
            }
        }
        
        // userFlowData is now in scope for the rest of the function

        // ====================================================================
        // Generate Additional Sections (Business Rules, Data Model, Architecture, etc.)
        // ====================================================================
        spinner.text = "Generating business rules, data model, architecture, and other sections...";
        
        // Use more transcript content for better extraction (up to 8000 chars to avoid adapter errors)
        const transcriptForSections = transcript.length > 8000 
            ? transcript.substring(0, 8000) + "\n\n[... transcript continues - focus on key information ...]"
            : transcript;
        
        const additionalSectionsPrompt = `Extract comprehensive system information from the transcript. Return ONLY valid JSON.

PROJECT: ${layer1Data.project_name}
PROBLEM: ${layer1Data.problem_statement.substring(0, 200)}

FULL TRANSCRIPT (read carefully for all details):
${transcriptForSections}

CRITICAL INSTRUCTIONS:
- If information is explicitly stated in transcript, include it as-is
- If information is inferred from context, mark it in descriptions/notes with "(inferred)" or "(inferred from [source])"
- If information is assumed, mark it with "(assumed)" or "(assumed based on [reason])"
- DO NOT include "current risks" or "business risks" - only extract project implementation risks for the risks_mitigations section
- For risks_mitigations: Only include risks related to building/operating the system (API failures, model accuracy, integration issues, etc.)

REQUIRED JSON STRUCTURE:
{
  "business_rules": {
    "rules": ["rule1", "rule2"],
    "notes": "optional notes"
  },
  "data_model": {
    "entities": [
      {
        "name": "entity_name",
        "description": "optional",
        "fields": [
          {"name": "field_name", "type": "optional", "description": "optional"}
        ]
      }
    ],
    "relationships": [
      {"from_entity": "entity1", "to_entity": "entity2", "relationship_type": "optional", "description": "optional"}
    ]
  },
  "system_architecture": {
    "components": [
      {"name": "component_name", "type": "optional", "description": "optional"}
    ],
    "data_flow": "description or 'unknown'",
    "messaging": ["pattern1", "pattern2"],
    "integrations": [
      {"name": "integration_name", "type": "optional", "description": "optional"}
    ]
  },
  "notifications": {
    "notification_rules": [
      {"when": "trigger", "who": "recipient", "channel": "optional", "description": "optional"}
    ]
  },
  "roles_permissions": {
    "roles": [
      {"role_name": "role", "permissions": ["perm1"], "description": "optional"}
    ]
  },
  "risks_mitigations": {
    "risks": [
      {"risk": "risk description", "mitigation": "optional", "severity": "optional"}
    ]
  },
  "analytics_metrics": {
    "metrics": [
      {"metric_name": "metric", "description": "optional", "measurement": "optional"}
    ]
  }
}

INSTRUCTIONS:
- Extract information from transcript for each section
- Be thorough - look for business rules, data entities, system components, notification patterns, roles, risks, and metrics
- For business rules: Look for constraints, policies, workflows, and decision rules mentioned
- For data model: Identify entities like users, rooms, requests, tasks, reservations, etc. and their relationships
- For system architecture: Identify components like chatbot, web interface, messaging channels, APIs, databases
- For notifications: Look for when notifications are sent, to whom, and via what channels
- For roles: Identify different user types and their permissions
- For risks: Look for concerns, challenges, or potential issues mentioned
- For metrics: Look for any KPIs, measurements, or success criteria mentioned
- Only use empty arrays [] if you truly cannot find any relevant information after careful review
- Use "unknown" for data_flow if not mentioned
- Return ONLY the JSON object, no markdown, no explanations`;
        
        const additionalSectionsResponse = await invokeAgentWithRetry(
            businessAnalystAgent, // Use business analyst agent for comprehensive extraction
            additionalSectionsPrompt,
            "Additional Sections Generation"
        );

        // Parse and validate each section separately with fallbacks
        let businessRulesData: z.infer<typeof BusinessRulesSchema>;
        let dataModelData: z.infer<typeof DataModelSchema>;
        let systemArchitectureData: z.infer<typeof SystemArchitectureSchema>;
        let notificationsData: z.infer<typeof NotificationsSchema>;
        let rolesPermissionsData: z.infer<typeof RolesPermissionsSchema>;
        let risksMitigationsData: z.infer<typeof RisksMitigationsSchema>;
        let analyticsMetricsData: z.infer<typeof AnalyticsMetricsSchema>;

        try {
            const parsed = parseJsonResponse(additionalSectionsResponse, "Additional Sections");
            
            // Parse each section with fallbacks for missing data
            // Try to parse each section individually to provide better error messages
            try {
                businessRulesData = BusinessRulesSchema.parse(parsed.business_rules || { rules: [] });
            } catch (e) {
                console.warn(chalk.yellow("⚠️  Business rules parsing failed, using defaults"));
                businessRulesData = { rules: [] };
            }
            
            try {
                dataModelData = DataModelSchema.parse(parsed.data_model || { entities: [], relationships: [] });
            } catch (e) {
                console.warn(chalk.yellow("⚠️  Data model parsing failed, using defaults"));
                dataModelData = { entities: [], relationships: [] };
            }
            
            try {
                systemArchitectureData = SystemArchitectureSchema.parse(parsed.system_architecture || { 
                    components: [], 
                    data_flow: "unknown",
                    messaging: [],
                    integrations: []
                });
            } catch (e) {
                console.warn(chalk.yellow("⚠️  System architecture parsing failed, using defaults"));
                systemArchitectureData = { components: [], data_flow: "unknown", messaging: [], integrations: [] };
            }
            
            try {
                notificationsData = NotificationsSchema.parse(parsed.notifications || { notification_rules: [] });
            } catch (e) {
                console.warn(chalk.yellow("⚠️  Notifications parsing failed, using defaults"));
                notificationsData = { notification_rules: [] };
            }
            
            try {
                rolesPermissionsData = RolesPermissionsSchema.parse(parsed.roles_permissions || { roles: [] });
            } catch (e) {
                console.warn(chalk.yellow("⚠️  Roles & permissions parsing failed, using defaults"));
                rolesPermissionsData = { roles: [] };
            }
            
            try {
                risksMitigationsData = RisksMitigationsSchema.parse(parsed.risks_mitigations || { risks: [] });
            } catch (e) {
                console.warn(chalk.yellow("⚠️  Risks & mitigations parsing failed, using defaults"));
                risksMitigationsData = { risks: [] };
            }
            
            try {
                analyticsMetricsData = AnalyticsMetricsSchema.parse(parsed.analytics_metrics || { metrics: [] });
            } catch (e) {
                console.warn(chalk.yellow("⚠️  Analytics & metrics parsing failed, using defaults"));
                analyticsMetricsData = { metrics: [] };
            }
        } catch (error) {
            // If main parsing fails, log the error and use defaults
            console.warn(chalk.yellow(`⚠️  Could not parse additional sections: ${error instanceof Error ? error.message : String(error)}`));
            console.warn(chalk.gray(`Response preview: ${additionalSectionsResponse.substring(0, 300)}...`));
            businessRulesData = { rules: [] };
            dataModelData = { entities: [], relationships: [] };
            systemArchitectureData = { components: [], data_flow: "unknown", messaging: [], integrations: [] };
            notificationsData = { notification_rules: [] };
            rolesPermissionsData = { roles: [] };
            risksMitigationsData = { risks: [] };
            analyticsMetricsData = { metrics: [] };
        }

        // ====================================================================
        // Generate Scope V0 using Scoping Engine
        // ====================================================================
        spinner.text = "Generating Scope V0 table...";
        
        // Optimize scope prompt - use compact representations to prevent adapter errors
        const modulesCompact = layer2Data.modules
            .slice(0, 25) // Limit modules
            .map((m: any) => `${m.name || m}${m.description ? `: ${m.description.substring(0, 50)}` : ''}`)
            .join('\n');
        
        const featuresCompact = layer3Data.features
            .slice(0, 40) // Limit features
            .map((f: any) => f.feature)
            .join(', ');
        
        const scopePrompt = `Generate Scope V0 table from the extracted data.

PROJECT: ${layer1Data.project_name}
PROBLEM: ${layer1Data.problem_statement.substring(0, 200)}
ACTORS: ${layer1Data.actors.slice(0, 5).join(', ')}
GOALS: ${layer1Data.goals.slice(0, 3).join('; ')}

MODULES (${layer2Data.modules.length} total, showing key ones):
${modulesCompact}${layer2Data.modules.length > 25 ? '\n...' : ''}

FEATURES (${layer3Data.features.length} total, showing key ones):
${featuresCompact}${layer3Data.features.length > 40 ? ', ...' : ''}

CRITICAL: Use EXACTLY these values (case-sensitive):
- priority: "Must" or "Nice" (exactly)
- complexity: "High", "Med", or "Low" (exactly - use "Med" not "Medium")

Return JSON with scope_v0_table, out_of_scope, assumptions, dependencies.`;
        
        const scopeResponse = await invokeAgentWithRetry(
            scopingEngineAgent,
            scopePrompt,
            "Scope V0 Generation"
        );

        let scopeData: any;
        try {
            const parsed = parseJsonResponse(scopeResponse, "Scope V0");
            scopeData = normalizeScopeData(parsed);
        } catch (error) {
            throw new Error(`Scope generation failed: ${error instanceof Error ? error.message : String(error)}`);
        }

        spinner.succeed("All layers processed successfully!");

        // ====================================================================
        // Combine and Enforce Deterministic Order
        // ====================================================================
        const finalOutput: FinalOutput = {
            layer0: layer0Data,
            layer1: layer1Data,
            layer2: layer2Data,
            layer3: layer3Data,
            layer4: layer4Data,
            scope_v0_table: scopeData.scope_v0_table || [],
            out_of_scope: scopeData.out_of_scope || [],
            assumptions: scopeData.assumptions || [],
            dependencies: scopeData.dependencies || [],
            user_flow: userFlowData,
            business_rules: businessRulesData,
            data_model: dataModelData,
            system_architecture: systemArchitectureData,
            notifications: notificationsData,
            roles_permissions: rolesPermissionsData,
            risks_mitigations: risksMitigationsData,
            analytics_metrics: analyticsMetricsData,
            generated_at: new Date().toISOString(),
            validation_results: validationResults,
        };

        // Filter out non-product actors and user stories
        const nonProductActorKeywords = [
            'project manager', 'organizational sponsor', 'service provider', 
            'implementation team', 'sponsor', 'representative', 'expert',
            'team member', 'stakeholder', 'decision maker'
        ];
        
        const filteredActors = finalOutput.layer1.actors.filter((actor: string) => {
            const actorLower = actor.toLowerCase();
            return !nonProductActorKeywords.some(keyword => actorLower.includes(keyword));
        });
        
        const nonProductStoryKeywords = [
            'execute test project', 'test project', 'demonstrate capability',
            'introduce team', 'explain process', 'share document',
            'review content', 'present performance', 'showcase'
        ];
        
        const filteredUserStories = finalOutput.layer4.user_stories.filter((story: any) => {
            const storyLower = story.story.toLowerCase();
            return !nonProductStoryKeywords.some(keyword => storyLower.includes(keyword));
        });
        
        // Update layer1 and layer4 with filtered data
        finalOutput.layer1.actors = filteredActors.length > 0 ? filteredActors : finalOutput.layer1.actors;
        finalOutput.layer4.user_stories = filteredUserStories.length > 0 ? filteredUserStories : finalOutput.layer4.user_stories;

        // Enforce deterministic ordering
        const orderedOutput = enforceDeterministicOrder(finalOutput);

        // ====================================================================
        // Create Enhanced Output with Simplified Root-Level Fields
        // ====================================================================
        
        // Separate scope into must-have, nice-to-have, and out-of-scope
        const mustHaveFeatures = orderedOutput.scope_v0_table
            .filter((item: any) => item.priority === "Must")
            .map((item: any) => ({
                feature: item.feature,
                module: item.module,
                complexity: item.complexity,
                description: item.description || item.feature
            }));
        
        const niceToHaveFeatures = orderedOutput.scope_v0_table
            .filter((item: any) => item.priority === "Nice")
            .map((item: any) => ({
                feature: item.feature,
                module: item.module,
                complexity: item.complexity,
                description: item.description || item.feature
            }));
        
        const enhancedOutput = {
            // Simplified root-level fields for easy access
            project_name: orderedOutput.layer1.project_name,
            problem_statement: orderedOutput.layer1.problem_statement,
            domain: orderedOutput.layer0.domain,
            subdomain: orderedOutput.layer0.subdomain,
            product_type: orderedOutput.layer0.product_type,
            // Scope sections - properly separated
            in_scope: {
                must_have_features: mustHaveFeatures,
                nice_to_have_features: niceToHaveFeatures
            },
            out_of_scope: orderedOutput.out_of_scope,
            // Legacy fields for backward compatibility
            must_have_features: mustHaveFeatures.map((item: any) => item.feature),
            nice_to_have_features: niceToHaveFeatures.map((item: any) => item.feature),
            constraints: orderedOutput.layer1.constraints || [],
            non_functional: orderedOutput.layer1.non_functional || [],
            users: orderedOutput.layer1.actors || [],
            scope_v0_table: orderedOutput.scope_v0_table,
            assumptions: orderedOutput.assumptions,
            dependencies: orderedOutput.dependencies,
            user_stories: orderedOutput.layer4.user_stories.map((story: any) => story.story),
            // Full detailed structure
            layer0: orderedOutput.layer0,
            layer1: orderedOutput.layer1,
            layer2: orderedOutput.layer2,
            layer3: orderedOutput.layer3,
            layer4: orderedOutput.layer4,
            user_flow: orderedOutput.user_flow,
            business_rules: orderedOutput.business_rules,
            data_model: orderedOutput.data_model,
            system_architecture: orderedOutput.system_architecture,
            notifications: orderedOutput.notifications,
            roles_permissions: orderedOutput.roles_permissions,
            risks_mitigations: orderedOutput.risks_mitigations,
            analytics_metrics: orderedOutput.analytics_metrics,
            validation_results: orderedOutput.validation_results,
            generated_at: orderedOutput.generated_at,
        };

        // ====================================================================
        // Save Output (including AI analysis if available)
        // ====================================================================
        const outputPath = path.join(process.cwd(), "transcript_scope_output.json");
        
        // Add AI system analysis to output if available
        if (aiSystemAnalysis && hasAIIndicators) {
            (enhancedOutput as any).ai_system_analysis = aiSystemAnalysis;
        }
        
        try {
            fs.writeFileSync(outputPath, JSON.stringify(enhancedOutput, null, 2), "utf-8");
        } catch (error) {
            throw new Error(`Failed to write output file: ${error instanceof Error ? error.message : String(error)}`);
        }

        console.log(chalk.green(`\n✅ Universal scope document generated at: ${chalk.bold(outputPath)}`));
        
        // Display AI system analysis summary if available
        if (aiSystemAnalysis && hasAIIndicators) {
            console.log(chalk.bold.cyan("\n--- AI System Detection (Chain-of-Thought) ---"));
            console.log(chalk.bold("System Type:"), chalk.yellow(aiSystemAnalysis.reasoning_chain?.step3_system_type || 'AI-based system'));
            console.log(chalk.bold("Detected Keywords:"), chalk.gray(aiSystemAnalysis.detected_keywords?.slice(0, 5).join(', ') || 'N/A'));
            if (aiSystemAnalysis.detected_keywords && aiSystemAnalysis.detected_keywords.length > 5) {
                console.log(chalk.gray(`  ... and ${aiSystemAnalysis.detected_keywords.length - 5} more`));
            }
            if (aiSystemAnalysis.reasoning_chain?.step4_characteristics) {
                const chars = aiSystemAnalysis.reasoning_chain.step4_characteristics;
                console.log(chalk.bold("Characteristics:"));
                if (chars.conversational_interface) console.log(chalk.gray(`  ✓ Conversational Interface`));
                if (chars.llm_powered) console.log(chalk.gray(`  ✓ LLM-Powered`));
                if (chars.natural_language_processing) console.log(chalk.gray(`  ✓ Natural Language Processing`));
                if (chars.user_ai_interaction) console.log(chalk.gray(`  ✓ User-AI Interaction: ${chars.user_ai_interaction}`));
            }
        }

        // ====================================================================
        // Preview
        // ====================================================================
        console.log(chalk.bold.cyan("\n--- Universal Project Summary ---"));
        console.log(chalk.bold("Domain:"), enhancedOutput.domain);
        console.log(chalk.bold("Project:"), enhancedOutput.project_name);
        console.log(chalk.bold("Problem:"), enhancedOutput.problem_statement.substring(0, 100) + "...");
        console.log(chalk.bold("Actors:"), enhancedOutput.users.length);
        console.log(chalk.bold("Modules:"), enhancedOutput.layer2.modules.length);
        console.log(chalk.bold("Raw Features:"), enhancedOutput.layer3.features.length);
        console.log(chalk.bold("User Stories:"), enhancedOutput.user_stories.length);
        console.log(chalk.bold("User Flows:"), enhancedOutput.user_flow.primary_flows.length);
        console.log(chalk.bold("Business Rules:"), enhancedOutput.business_rules.rules.length);
        console.log(chalk.bold("Data Entities:"), enhancedOutput.data_model.entities.length);
        console.log(chalk.bold("System Components:"), enhancedOutput.system_architecture.components.length);
        console.log(chalk.bold("Notification Rules:"), enhancedOutput.notifications.notification_rules.length);
        console.log(chalk.bold("Roles:"), enhancedOutput.roles_permissions.roles.length);
        console.log(chalk.bold("Risks:"), enhancedOutput.risks_mitigations.risks.length);
        console.log(chalk.bold("Metrics:"), enhancedOutput.analytics_metrics.metrics.length);
        console.log(chalk.bold("Scope Items:"), enhancedOutput.scope_v0_table.length);
        console.log(chalk.bold("Must-Have Features:"), enhancedOutput.in_scope.must_have_features.length);
        console.log(chalk.bold("Nice-to-Have Features:"), enhancedOutput.in_scope.nice_to_have_features.length);
        console.log(chalk.bold("Out of Scope:"), enhancedOutput.out_of_scope.length);
        
        // Display user flow overview
        console.log(chalk.bold.cyan("\n--- User Flow Overview ---"));
        console.log(chalk.gray(enhancedOutput.user_flow.overview.substring(0, 200) + "..."));
        console.log(chalk.bold("\nPrimary Flows:"));
        enhancedOutput.user_flow.primary_flows.forEach((flow: any, idx: number) => {
            console.log(chalk.yellow(`  ${idx + 1}. ${flow.flow_name} (${flow.actor})`));
            console.log(chalk.gray(`     Goal: ${flow.goal}`));
        });
        
        // Display additional sections summary
        if (enhancedOutput.business_rules.rules.length > 0) {
            console.log(chalk.bold.cyan("\n--- Business Rules ---"));
            enhancedOutput.business_rules.rules.slice(0, 5).forEach((rule: string, idx: number) => {
                console.log(chalk.gray(`  ${idx + 1}. ${rule}`));
            });
            if (enhancedOutput.business_rules.rules.length > 5) {
                console.log(chalk.gray(`  ... and ${enhancedOutput.business_rules.rules.length - 5} more`));
            }
        }
        
        if (enhancedOutput.data_model.entities.length > 0) {
            console.log(chalk.bold.cyan("\n--- Data Model ---"));
            console.log(chalk.gray(`  Entities: ${enhancedOutput.data_model.entities.length}`));
            if (enhancedOutput.data_model.relationships && enhancedOutput.data_model.relationships.length > 0) {
                console.log(chalk.gray(`  Relationships: ${enhancedOutput.data_model.relationships.length}`));
            }
        }
        
        if (enhancedOutput.system_architecture.components.length > 0) {
            console.log(chalk.bold.cyan("\n--- System Architecture ---"));
            console.log(chalk.gray(`  Components: ${enhancedOutput.system_architecture.components.length}`));
            if (enhancedOutput.system_architecture.data_flow && enhancedOutput.system_architecture.data_flow !== "unknown") {
                console.log(chalk.gray(`  Data Flow: ${enhancedOutput.system_architecture.data_flow.substring(0, 100)}...`));
            }
            if (enhancedOutput.system_architecture.integrations && enhancedOutput.system_architecture.integrations.length > 0) {
                console.log(chalk.gray(`  Integrations: ${enhancedOutput.system_architecture.integrations.length}`));
            }
        }
        
        // Validation summary
        const failedValidations = validationResults.filter(v => !v.is_valid);
        if (failedValidations.length > 0) {
            console.log(chalk.yellow(`\n⚠️  ${failedValidations.length} layer(s) have validation warnings. Check validation_results in output.`));
        } else {
            console.log(chalk.green("\n✅ All layers passed validation!"));
        }

    } catch (error) {
        spinner.fail("Failed to process transcript.");
        const errorMessage = error instanceof Error ? error.message : String(error);
        console.error(chalk.red(`\n❌ Error: ${errorMessage}`));
        
        if (error instanceof Error && error.stack) {
            console.error(chalk.gray(error.stack));
        }
        
        process.exit(1);
    }
}

main().catch((error) => {
    console.error(chalk.red("Fatal error:"), error);
    process.exit(1);
});
