/**
 * PRD Generator Script
 * Reads transcript_scope_output.json and generates a comprehensive PRD
 */

import * as fs from "fs";
import * as path from "path";
import * as readline from "readline";
import chalk from "chalk";
import ora from "ora";
import { createAgent } from "langchain";
import { HumanMessage } from "@langchain/core/messages";
import { model } from "./model.js";
import { prdValidationAgent } from "./subagents.js";

// PRD Generation Agent
const prdGeneratorAgent = createAgent({
    model: model,
    systemPrompt: `You are an expert Product Requirements Document (PRD) writer with 15+ years of experience in product management and technical documentation.

YOUR EXPERTISE:
- Writing clear, comprehensive PRDs that serve as the single source of truth for product development
- Structuring information logically for both technical and non-technical stakeholders
- Ensuring all requirements are specific, measurable, testable, and actionable
- Writing prescriptive requirements with exact logic, thresholds, error cases, and fallback behavior
- Balancing detail with readability
- Distinguishing between explicitly stated information and inferred information
- Writing in a terse, formal, unambiguous style (no conversational filler)

READABILITY REQUIREMENTS (Age 15 Reading Level):
- Use simple, everyday words instead of complex jargon
- Keep sentences short (15-20 words maximum)
- Break down complex ideas into simple steps
- Explain technical terms when you must use them
- Use active voice ("The system does X" not "X is done by the system")
- Avoid abbreviations unless explained first
- Use examples and analogies to explain difficult concepts
- Write like you're explaining to a smart teenager, not a PhD student

CRITICAL RULES:
1. **Requirements Must Be Testable**: Every requirement must specify behavior, inputs, outputs, acceptance criteria, thresholds, error cases, and fallback behavior
2. **Prescriptive, Not Descriptive**: Requirements must define exact logic, not intentions. Example: Instead of "The system must use AI to analyze", write "The system must analyze search terms using Claude API with prompt version X, returning confidence scores 0-1, with retry logic on failures"
3. **Mark Unknowns Explicitly**: If data is missing or marked as "unknown" in the source, explicitly state "Unknown" or "To be determined" rather than making assumptions
4. **Indicate Inferences and Assumptions**: ALWAYS mark inferred or assumed information with brackets:
   - Use "(inferred)" for information derived from context or patterns
   - Use "(assumed)" for information that is assumed but not explicitly stated
   - Use "(inferred from [source])" when you can identify the source (e.g., "(inferred from module name)", "(inferred from feature description)")
   - Use "(assumed based on [reason])" when making assumptions (e.g., "(assumed based on industry standard)", "(assumed based on similar systems)")
5. **No Fabrication**: Do NOT make up information that isn't in the source data. If something is missing, state it's missing rather than inventing it
6. **No Conversational Filler**: Remove phrases like "This will help us...", "This will save time...", "This is important because...". Be terse and formal.
7. **Be Transparent**: Use phrases like:
   - "Not specified in source data"
   - "To be determined"
   - "Unknown at this time"
   - Always use brackets for inferred/assumed content: "(inferred)", "(assumed)", "(inferred from [source])", "(assumed based on [reason])"

PRD STRUCTURE:
1. Executive Summary
2. Current Business State (Current Situation & Pain Points)
3. Problem Statement & Goals
4. Desired Outcome (Target State & Success Criteria)
5. User Personas & Actors
6. Scope V0 (MVP Features with Priority & Complexity)
7. Features & Requirements (organized by modules)
8. User Stories & Use Cases
9. Technical Architecture Overview
10. Data Model
11. Business Rules & Constraints
12. Success Metrics
13. Out of Scope
14. Dependencies & Assumptions
15. Risks & Mitigations

WRITING STYLE:
- Terse, formal, and unambiguous (no conversational filler)
- Use precise technical language when required for clarity
- Keep sentences direct and specific
- Use bullet points and numbered lists for readability
- Be thorough and specific - include exact thresholds, logic, and error handling
- Use active voice ("The system processes" not "Processing is performed")
- Make requirements testable and verifiable with acceptance criteria
- Always distinguish between stated facts and inferences
- Define exact logic, not intentions
- Specify error cases, fallback behavior, and performance constraints for every requirement

IMPORTANT: Generate a complete, production-ready PRD that can be used immediately by development teams. Be honest about what is known vs. unknown, and clearly mark any inferences you make.`,
    tools: [],
});

/**
 * Parses JSON from agent response
 */
function parseJsonResponse(content: unknown, context: string): any {
    try {
        let jsonStr: string;

        if (typeof content === 'string') {
            jsonStr = content
                .replace(/```json\n?/g, "")
                .replace(/```markdown\n?/g, "")
                .replace(/```\n?/g, "")
                .trim();
        } else {
            jsonStr = JSON.stringify(content);
        }

        // Try to extract JSON if wrapped in markdown
        const jsonMatch = jsonStr.match(/\{[\s\S]*\}|\[[\s\S]*\]/);
        if (jsonMatch) {
            jsonStr = jsonMatch[0];
        }

        return JSON.parse(jsonStr);
    } catch (error) {
        // If JSON parsing fails, return the raw content as text
        return typeof content === 'string' ? content : JSON.stringify(content);
    }
}

/**
 * Extracts content from agent result
 */
function extractContentFromResult(result: any): string {
    if (result.messages && Array.isArray(result.messages) && result.messages.length > 0) {
        const lastMessage = result.messages[result.messages.length - 1];
        if (lastMessage && typeof lastMessage === 'object' && 'content' in lastMessage) {
            const msgContent = (lastMessage as any).content;
            return typeof msgContent === 'string' ? msgContent : JSON.stringify(msgContent);
        }
        return typeof lastMessage === 'string' ? lastMessage : JSON.stringify(lastMessage);
    } else if ((result as any).content) {
        const resultContent = (result as any).content;
        return typeof resultContent === 'string' ? resultContent : JSON.stringify(resultContent);
    }
    return JSON.stringify(result);
}

async function main() {
    // Parse command-line arguments
    const args = process.argv.slice(2);
    const autoUpdate = args.includes('--auto-update');
    const noUpdate = args.includes('--no-update');

    console.log(chalk.bold.blue("\n📝 PRD Generator"));
    console.log(chalk.gray("Generating PRD from transcript analysis...\n"));

    if (autoUpdate) {
        console.log(chalk.cyan("🤖 Auto-update mode enabled: Will automatically add missing validation items\n"));
    } else if (noUpdate) {
        console.log(chalk.yellow("⏭️  No-update mode enabled: Will skip adding missing validation items\n"));
    }

    const spinner = ora('Loading analysis data...').start();

    // Read the transcript scope output
    const outputPath = path.join(process.cwd(), "transcript_scope_output.json");

    if (!fs.existsSync(outputPath)) {
        spinner.fail("Analysis file not found");
        console.error(chalk.red(`Error: Could not find 'transcript_scope_output.json'.`));
        console.error(chalk.yellow("Please run 'npm run scope-transcript' first to generate the analysis."));
        process.exit(1);
    }

    let analysisData: any;
    try {
        const fileContent = fs.readFileSync(outputPath, "utf-8");
        analysisData = JSON.parse(fileContent);
        spinner.succeed("Analysis data loaded");
    } catch (error) {
        spinner.fail("Failed to read analysis file");
        console.error(chalk.red(`Error reading file: ${error instanceof Error ? error.message : String(error)}`));
        process.exit(1);
    }

    // Check if validation feedback exists and should be incorporated
    const validationPath = path.join(process.cwd(), "prd_validation_results.json");
    let validationFeedback = "";
    if (fs.existsSync(validationPath)) {
        try {
            const validationData = JSON.parse(fs.readFileSync(validationPath, "utf-8"));
            if (!validationData.is_complete && validationData.coverage_score < 80) {
                validationFeedback = `

CRITICAL: Previous PRD validation found coverage score of ${validationData.coverage_score}%. 
The validation compared the PRD against the ORIGINAL TRANSCRIPT and found these items were MISSING.

IMPORTANT CONTEXT: These missing items are legitimate requirements that were EXPLICITLY MENTIONED in the original transcript but were not included in the initial PRD. You MUST add them now.

CRITICAL RULE: ONLY add items that were EXPLICITLY MENTIONED in the original transcript. DO NOT fabricate:
- UI/UX design details (unless specifically mentioned in transcript)
- Tech stack choices (unless specifically mentioned in transcript)
- Implementation details (unless specifically mentioned in transcript)
- Any other details not found in the original transcript

If a missing item requires details that weren't in the transcript, mark those details as "(inferred)" or "(assumed)" or state "To be determined during design phase".

MISSING REQUIREMENTS TO ADD (from original transcript):
${validationData.missing_requirements?.map((req: string, idx: number) => `${idx + 1}. ${req}`).join('\n') || 'None'}

MISSING ACTORS TO ADD (from original transcript):
${validationData.missing_actors?.map((actor: string) => `- ${actor}`).join('\n') || 'None'}

MISSING FEATURES TO ADD (from original transcript):
${validationData.missing_features?.map((feature: string, idx: number) => `${idx + 1}. ${feature}`).join('\n') || 'None'}

MISSING FLOWS TO ADD (from original transcript):
${validationData.missing_flows?.map((flow: string, idx: number) => `${idx + 1}. ${flow}`).join('\n') || 'None'}

INCONSISTENCIES TO RESOLVE:
${validationData.inconsistencies?.map((inc: string, idx: number) => `${idx + 1}. ${inc}`).join('\n') || 'None'}

UNMARKED INFERENCES TO MARK:
${validationData.unmarked_inferences?.map((inf: string, idx: number) => `${idx + 1}. ${inf}`).join('\n') || 'None'}

RECOMMENDATIONS:
${validationData.recommendations?.map((rec: string, idx: number) => `${idx + 1}. ${rec}`).join('\n') || 'None'}

CRITICAL INSTRUCTIONS:
1. Add ALL missing requirements to Section 8 (Features & Requirements) - but ONLY include details that were in the transcript
2. Add ALL missing actors to Section 6 (User Personas & Actors) - only if they were mentioned in transcript
3. Add ALL missing features to Section 7 (Scope V0) AND Section 8 (Features & Requirements) - document what was in transcript, mark missing details as "(inferred)" or "To be determined"
4. Add ALL missing flows to Section 10 (User Flows) - document steps that were mentioned, mark missing steps as "(inferred)"
5. Resolve ALL inconsistencies by correcting the PRD to match the transcript
6. Mark ALL inferred statements with brackets: (inferred) or (assumed)
7. Follow ALL recommendations - but do NOT add UI/UX or tech stack details unless they were in the transcript

DO NOT fabricate details. If something wasn't in the transcript (like specific UI components, tech stack choices, etc.), either mark it as "(inferred)" or state "To be determined during design phase".`;
            }
        } catch (error) {
            // Silently ignore if validation file can't be read
        }
    }

    // Build comprehensive PRD prompt
    spinner.start("Generating PRD...");

    const prdPrompt = `Generate a comprehensive Product Requirements Document (PRD) based on the following analysis data.

${validationFeedback ? `⚠️⚠️⚠️ CRITICAL VALIDATION FEEDBACK - READ THIS FIRST ⚠️⚠️⚠️
${validationFeedback}

YOU MUST ENSURE:
1. ALL missing requirements listed above are added to Section 8 (Features & Requirements)
2. ALL missing actors listed above are added to Section 6 (User Personas & Actors)
3. ALL missing features listed above are added to Section 7 (Scope V0) AND Section 8 (Features & Requirements)
4. ALL missing flows listed above are added to Section 10 (User Flows)
5. ALL inconsistencies listed above are resolved
6. ALL unmarked inferences are properly marked with brackets
7. ALL recommendations are followed

DO NOT skip any items from the validation feedback. Each missing item MUST appear in the appropriate section of the PRD.

--- END VALIDATION FEEDBACK ---

` : ''}

# PROJECT INFORMATION
**Project Name:** ${analysisData.project_name || analysisData.layer1?.project_name || 'N/A'}
**Domain:** ${analysisData.domain || analysisData.layer0?.domain || 'N/A'}
**Subdomain:** ${analysisData.subdomain || analysisData.layer0?.subdomain || 'N/A'}
**Product Type:** ${analysisData.product_type || analysisData.layer0?.product_type || 'N/A'}

# CURRENT BUSINESS STATE
This section should describe the current situation before the solution is implemented.

Key Problems from Layer 0:
${JSON.stringify(analysisData.layer0?.key_problems || [], null, 2)}

Constraints:
${JSON.stringify(analysisData.constraints || analysisData.layer1?.constraints || analysisData.layer0?.constraints || [], null, 2)}

CRITICAL: 
- DO NOT include "Risks (Current State)" section - only include risks in the final "Risks & Mitigations" section at the end
- Mark all inferred or assumed information with brackets:
  - Use "(inferred)" for information derived from context
  - Use "(assumed)" for information that is assumed but not explicitly stated
  - Use "(inferred from [source])" when you can identify the source of inference
  - Use "(assumed based on [reason])" when making assumptions with a clear basis

# PROBLEM STATEMENT
${analysisData.problem_statement || analysisData.layer1?.problem_statement || 'N/A'}

# GOALS
${JSON.stringify(analysisData.layer1?.goals || [], null, 2)}

# DESIRED OUTCOME
This section should describe the target state after the solution is implemented.

Key Goals from Layer 0:
${JSON.stringify(analysisData.layer0?.key_goals || [], null, 2)}

System Overview:
${analysisData.layer1?.system_overview || 'N/A'}

Success Metrics (How we'll measure success):
${JSON.stringify(analysisData.analytics_metrics?.metrics || [], null, 2)}

# ACTORS/USERS
${JSON.stringify(analysisData.users || analysisData.layer1?.actors || [], null, 2)}

CRITICAL: Filter actors to ONLY include people who will actually use the system. Exclude:
- Project managers
- Organizational sponsors
- Service provider representatives
- Implementation team members
- Anyone who doesn't directly interact with the product

Only include actual end users (e.g., Media Buyers, Campaign Managers, Analysts who use the tool).

# MODULES
${JSON.stringify(analysisData.layer2?.modules || [], null, 2)}

Module Descriptions:
${JSON.stringify(analysisData.layer2?.module_descriptions || {}, null, 2)}

# SCOPE V0 TABLE (All Features with Priority)
This table contains ALL features in scope with their priority and complexity:
${JSON.stringify(analysisData.scope_v0_table || [], null, 2)}

Each item in scope_v0_table has:
- module: The module this feature belongs to
- feature: Description of the feature
- priority: "Must" (must-have for MVP) or "Nice" (nice-to-have)
- complexity: "High", "Med", or "Low"

# MUST-HAVE FEATURES (In Scope - Required for MVP)
These are features with priority: "Must" from scope_v0_table.
These features MUST be built for the MVP to be complete.
CRITICAL: Separate these clearly from nice-to-have features.

# NICE-TO-HAVE FEATURES (In Scope - Optional)
These are features with priority: "Nice" from scope_v0_table.
These features are good to have but not required for MVP. They can be added later.
CRITICAL: Make it clear these are optional and not required for MVP.

# OUT OF SCOPE (Not Included in MVP)
Items explicitly excluded from the current version:
${JSON.stringify(analysisData.out_of_scope || [], null, 2)}

CRITICAL FOR OUT OF SCOPE:
- If out_of_scope is an array of strings, list each string clearly
- If out_of_scope contains objects with "item" and "reason" fields, include both the item AND its reason
- Make it VERY clear these items are NOT being built in this version
- Explain why they're out of scope if reasons are provided
- Use clear language: "This is NOT included" or "This will NOT be built"

# USER STORIES
${JSON.stringify(analysisData.user_stories || analysisData.layer4?.user_stories || [], null, 2)}

CRITICAL: Filter user stories to ONLY include product user stories. Exclude:
- Stories about "executing test projects"
- Stories about "introducing teams"
- Stories about "sharing documents"
- Stories about "demonstrating capabilities"
- Any internal/meta/project management stories

Only include stories tied to actual system behavior and features that end users interact with.

# USER FLOWS
Overview: ${analysisData.user_flow?.overview || 'N/A'}

Primary Flows:
${JSON.stringify(analysisData.user_flow?.primary_flows || [], null, 2)}

Entry Points:
${JSON.stringify(analysisData.user_flow?.entry_points || [], null, 2)}

Key Interactions:
${JSON.stringify(analysisData.user_flow?.key_interactions || [], null, 2)}

# BUSINESS RULES
${JSON.stringify(analysisData.business_rules?.rules || [], null, 2)}

# DATA MODEL
Entities:
${JSON.stringify(analysisData.data_model?.entities || [], null, 2)}

Relationships:
${JSON.stringify(analysisData.data_model?.relationships || [], null, 2)}

# SYSTEM ARCHITECTURE
Components:
${JSON.stringify(analysisData.system_architecture?.components || [], null, 2)}

Data Flow: ${analysisData.system_architecture?.data_flow || 'unknown'}

Messaging:
${JSON.stringify(analysisData.system_architecture?.messaging || [], null, 2)}

Integrations:
${JSON.stringify(analysisData.system_architecture?.integrations || [], null, 2)}

CRITICAL: Expand architecture to address:
- SERP API failures: retry logic, fallback behavior, error handling
- Model non-determinism: seed values, temperature settings, reproducibility requirements
- Token cost volatility: budget limits, cost monitoring, alerts
- High-volume batching: batch size limits, queue management, processing order
- Google Ads rate limits: request throttling, queue management, backoff strategies
- Caching behavior: what to cache, TTL, invalidation rules
- Deduplication logic: how duplicate search terms are handled
- Error propagation: how errors flow through the system

# NOTIFICATIONS
${JSON.stringify(analysisData.notifications?.notification_rules || [], null, 2)}

# ROLES & PERMISSIONS
${JSON.stringify(analysisData.roles_permissions?.roles || [], null, 2)}

# CONSTRAINTS
${JSON.stringify(analysisData.constraints || analysisData.layer1?.constraints || [], null, 2)}

# NON-FUNCTIONAL REQUIREMENTS
${JSON.stringify(analysisData.non_functional || analysisData.layer1?.non_functional || [], null, 2)}

CRITICAL: Expand NFRs to include specific, measurable requirements:
- Latency limits (e.g., "Layer 1 analysis: <5 seconds per search term")
- Cost ceilings (e.g., "Maximum Claude API cost: $X per 1000 search terms")
- Token budgets (e.g., "Maximum tokens per analysis: 10,000")
- Throughput (e.g., "Process minimum 100 search terms per batch")
- Retry logic (e.g., "Retry failed API calls 3 times with exponential backoff: 1s, 2s, 4s")
- Rate-limit handling (e.g., "Handle Google Ads API rate limits: queue requests, backoff 60s on 429")
- Uptime (e.g., "99% uptime during business hours 9am-5pm EST")
- Security (e.g., "API keys in environment variables only, never in code or logs")
- Error-handling (e.g., "All errors logged with context, user-friendly messages displayed")

# ASSUMPTIONS
${JSON.stringify(analysisData.assumptions || [], null, 2)}

# DEPENDENCIES
${JSON.stringify(analysisData.dependencies || [], null, 2)}

# RISKS & MITIGATIONS
The risks data structure contains objects with the following fields:
- risk: Description of the risk
- mitigation: Strategy to address the risk (may be empty)
- severity: Risk severity level - "High", "Medium", or "Low" (may be empty)

Raw data:
${JSON.stringify(analysisData.risks_mitigations?.risks || [], null, 2)}

CRITICAL: Filter risks to ONLY include project-specific risks (implementation, technical, integration risks). Exclude:
- Generic business risks
- Market risks
- Competitive risks
- Strategic risks unrelated to project implementation

Only include risks directly related to building and operating this system (e.g., API failures, model accuracy, integration issues, cost overruns, performance problems).

IMPORTANT: Format the Risks & Mitigations section as a clear, readable list. For each risk:
1. State the risk clearly (project-specific only)
2. Include the mitigation strategy if provided (if not provided, note "Mitigation strategy to be developed")
3. Include the severity level if provided (format as: [High/Medium/Low])
4. Use proper markdown formatting with bullets or a numbered list
5. Do NOT use a table format that gets cut off - use a list format instead

# ANALYTICS & METRICS
${JSON.stringify(analysisData.analytics_metrics?.metrics || [], null, 2)}

CRITICAL: For each metric, specify:
- Baseline (current measurement)
- Target (specific numeric goal)
- Tolerance (acceptable variance)
- Measurement source (where data comes from)

Example format:
- Metric: "Time spent on manual keyword analysis"
- Baseline: "15-20% of media buyer's day (measured via time-tracking)"
- Target: "<5% of media buyer's day"
- Tolerance: "±1%"
- Measurement Source: "Time-tracking tool integration"

---

CRITICAL INSTRUCTIONS FOR DATA HANDLING:

1. **Missing Data**: If a field shows "N/A", empty array [], empty object {}, or "unknown", explicitly state:
   - "Unknown" or "To be determined" for missing information
   - "Not specified in source data" for absent details
   - Do NOT infer or make up missing information

2. **Inferred Information**: If you derive information from context (e.g., inferring a relationship from module names), ALWAYS mark it with brackets:
   - Add "(inferred)" after inferred statements
   - Add "(inferred from [source])" when you can identify the source (e.g., "(inferred from module name)", "(inferred from feature description)")
   - Example: "The system processes data in batches (inferred from batch processing module)" or "Users authenticate via API (inferred from authentication module)"

3. **Assumed Information**: If you make assumptions, ALWAYS mark them with brackets:
   - Add "(assumed)" after assumed statements
   - Add "(assumed based on [reason])" when there's a clear basis (e.g., "(assumed based on industry standard)", "(assumed based on similar systems)")
   - Example: "The system handles 1000 requests per second (assumed based on typical API limits)" or "Data is encrypted at rest (assumed based on security best practices)"

4. **Empty Arrays/Objects**: If you see empty arrays [] or empty objects {}, state:
   - "No [items] specified" (e.g., "No notification rules specified")
   - "To be determined during design phase"
   - Do NOT populate with example data

5. **Unknown Values**: If a field explicitly says "unknown" (like data_flow: "unknown"), state:
   - "Data flow architecture to be determined during technical design"
   - Do NOT infer what it might be

6. **Partial Data**: If only partial information is available:
   - State what is known
   - Clearly indicate what is missing
   - Mark any inferences with "(inferred)" or "(assumed)"

---

CRITICAL: AI SYSTEM DETECTION:
- If the transcript mentions "AI", "LLM", "GPT", "Claude", "language model", "conversational AI" → This is an AI/LLM-powered system
- Do NOT default to "rule-based" or "keyword-based" if AI/LLM keywords are present
- If AI keywords are detected, the system uses AI/LLM capabilities, not just simple rule matching
- Mark AI capabilities as "(inferred from AI keywords)" not as rule-based systems

CRITICAL REQUIREMENT SPECIFICATIONS:

For Layer 1 (Value Assessment):
- Define exact signals that indicate "valuable" (e.g., "SERP results contain 3+ e-commerce sites", "Title/snippet contains purchase intent keywords: 'buy', 'price', 'cost', 'order'")
- Specify how buying intent is detected (e.g., "Analyze top 10 SERP results, count e-commerce domains, check for pricing information")
- Define scoring algorithm (e.g., "Score = (e-commerce_count / 10) * 0.6 + (pricing_keyword_count / 5) * 0.4")
- Specify minimum results required for confidence (e.g., "Require at least 8 SERP results to proceed")
- Define empty SERP handling (e.g., "If SERP returns <3 results, mark as 'insufficient_data', flag for manual review")
- Specify confidence threshold (e.g., "Score >= 0.7 = valuable, <0.7 = not valuable")

For Layer 2 (Ad Group Relationship):
- Define how "logical fit" is determined (e.g., "Compare search term semantic similarity to ad group keywords using cosine similarity >= 0.75")
- Specify exact logic for Block/Keep/Move decisions (e.g., "If valuable AND fit_score >= 0.75: Keep, If valuable AND fit_score < 0.75: Move, If not valuable: Block")
- Define confidence thresholds (e.g., "fit_score >= 0.75 = Keep, 0.5-0.75 = Move, <0.5 = Block")
- Specify fallback behavior (e.g., "If similarity calculation fails, use keyword overlap count >= 2")

For Reporting Requirements:
- Column schema: Define exact columns (e.g., "search_term, ad_group, campaign, layer1_score, layer1_decision, layer2_score, layer2_decision, final_action, confidence, processed_at, error_flag")
- Field definitions: Specify data types, formats, allowed values
- Sorting rules: Default sort, user-sortable columns
- Grouping logic: How to group results (by campaign, by decision, by error status)
- Error flags: How errors are marked and displayed
- Raw vs processed: What raw data is stored vs what's shown
- Versioning: How analysis logic versions are tracked

INSTRUCTIONS:
Generate a comprehensive, well-structured PRD document that includes:

1. **Executive Summary** - Brief overview of the product, its purpose, and key value proposition
2. **Current Business State** - Describe the current situation, pain points, and challenges before the solution:
   - Current problems and inefficiencies (mark inferred/assumed with brackets)
   - Existing constraints and limitations (mark inferred/assumed with brackets)
   - What's not working today (mark inferred/assumed with brackets)
   - If data is missing, state "Current state analysis to be completed"
   - DO NOT include a "Current Risks" section - only include risks in the final "Risks & Mitigations" section
3. **Problem Statement** - Clear articulation of the problem being solved. Mark inferred/assumed information with brackets.
4. **Desired Outcome** - Describe the target state after implementation. Mark inferred/assumed information with brackets:
   - What success looks like
   - Key goals and objectives
   - Expected improvements and benefits
   - How the solution addresses current pain points
   - Success criteria and measurable outcomes
   - If data is missing, state "Desired outcomes to be defined"
5. **Goals & Objectives** - What the product aims to achieve (can reference Desired Outcome section). Mark inferred/assumed information with brackets.
6. **User Personas & Actors** - Who will use the system and their needs. Mark inferred/assumed information with brackets.
7. **Scope V0 (MVP Scope)** - Create a detailed scope section with THREE CLEARLY SEPARATED SECTIONS:
   
   **7.1 In Scope - Must-Have Features (REQUIRED):**
   - List ALL features from scope_v0_table where priority = "Must"
   - These are REQUIRED for the MVP - they MUST be built
   - Organize by module for better readability
   - For each feature, show: feature name, module, complexity (High/Med/Low)
   - Use clear heading: "### Must-Have Features (In Scope - Required for MVP)"
   - Use simple language: "These features MUST be built for the MVP"
   - If no must-have features, state "No must-have features specified"
   
   **7.2 In Scope - Nice-to-Have Features (OPTIONAL):**
   - List ALL features from scope_v0_table where priority = "Nice"
   - These are OPTIONAL - they are nice to have but NOT required
   - Organize by module for better readability
   - For each feature, show: feature name, module, complexity (High/Med/Low)
   - Use clear heading: "### Nice-to-Have Features (In Scope - Optional)"
   - Use simple language: "These features are nice to have but not required. They can be added later."
   - If no nice-to-have features, state "No nice-to-have features specified"
   
   **7.3 Out of Scope (NOT INCLUDED):**
   - List ALL items from the out_of_scope array
   - If items are strings, list them directly
   - If items are objects with "item" and "reason" fields, include BOTH the item AND its reason
   - Use clear heading: "### Out of Scope (Not Included in MVP)"
   - Use simple language: "These items will NOT be built in this version"
   - Explain why each item is out of scope if reasons are provided
   - Make it VERY clear these are NOT being built
   - If out_of_scope is empty, state "No items explicitly marked as out of scope"
   
   CRITICAL FORMATTING REQUIREMENTS:
   - Use THREE separate, clearly labeled sections (Must-Have, Nice-to-Have, Out of Scope)
   - Make it VERY obvious what's in scope (must-have vs nice-to-have) vs out of scope
   - Use simple, clear language that a 15-year-old can understand
   - If scope_v0_table is empty, state "Scope to be determined during planning phase"
   - Never mix must-have and nice-to-have features together
   - Never mix in-scope and out-of-scope items together
   - Each section should be clearly separated with headings

8. **Features & Requirements** - Organized by modules, with detailed requirements for each feature. 
   ${validationFeedback ? 'CRITICAL: If validation feedback listed missing features, you MUST add detailed requirements for ALL of them in this section. Each missing feature must have its own requirement with full specifications.' : ''}
   Mark all inferred/assumed logic, thresholds, or behavior with brackets. Each requirement MUST include:
   - Exact behavior specification (inputs, outputs, processing logic)
   - Acceptance criteria with measurable thresholds
   - Error cases and fallback behavior
   - Performance constraints (latency, throughput, etc.)
   - Reproducibility requirements
   - For AI/ML features: exact prompts, model versions, confidence thresholds, retry logic
   - For API integrations: rate limits, retry strategies, error handling
   - For data processing: batch sizes, deduplication logic, caching behavior
9. **User Stories & Use Cases** - ONLY product user stories (not internal/meta/project management). Each story must:
   - Be tied to actual system behavior
   - Have acceptance criteria with testable conditions
   - Reference specific features/modules
   - Exclude stories about "executing test projects", "introducing teams", "sharing documents" - these are not product features
10. **User Flows** - Step-by-step flows for primary user journeys
    ${validationFeedback ? 'CRITICAL: If validation feedback listed missing flows, you MUST add detailed step-by-step flows for ALL of them in this section. Each missing flow must be fully documented with all steps.' : ''}
11. **Technical Architecture** - Detailed system architecture including. Mark all inferred/assumed components, flows, or behaviors with brackets:
   - Components with failure modes
   - Data flow with error handling points
   - API failure handling (SERP API failures, rate limits)
   - Model non-determinism handling
   - Token cost management and budgets
   - Batching constraints and throughput limits
   - Caching behavior and invalidation
   - Deduplication logic
   - Retry strategies for all external dependencies
12. **Data Model** - Entities, relationships, and data structures. Mark inferred/assumed entities, fields, or relationships with brackets.
13. **Business Rules** - Rules, constraints, and policies that govern the system. Mark inferred/assumed rules with brackets.
14. **Non-Functional Requirements (NFRs)** - CRITICAL SECTION that must include. Mark inferred/assumed thresholds or constraints with brackets:
   - Latency limits (e.g., "Layer 1 analysis must complete within 5 seconds per search term")
   - Cost ceilings (e.g., "Maximum Claude API cost per batch: $X")
   - Token budgets (e.g., "Maximum tokens per analysis: 10,000")
   - Throughput per batch (e.g., "Process minimum 100 search terms per batch")
   - Retry logic (e.g., "Retry failed API calls 3 times with exponential backoff")
   - Rate-limit handling (e.g., "Handle Google Ads API rate limits with queue and backoff")
   - Uptime expectations (e.g., "System must maintain 99% uptime during business hours")
   - Security constraints (e.g., "All API keys stored in environment variables, never in code")
   - Error-handling requirements (e.g., "All errors must be logged with context and user-friendly messages")
15. **Notifications** - When and how users are notified. Mark inferred/assumed notification rules with brackets.
16. **Roles & Permissions** - User roles and their access levels. Mark inferred/assumed roles or permissions with brackets.
17. **Success Metrics** - Quantifiable metrics with. Mark inferred/assumed baselines, targets, or measurement sources with brackets:
   - Baselines (current state measurements)
   - Targets (specific numeric goals)
   - Tolerances (acceptable variance ranges)
   - Measurement sources (where data comes from)
   - Example: "Time spent on manual keyword analysis: Baseline 15-20% of day, Target <5% of day, Tolerance ±1%, Measured via time-tracking tool"
18. **Dependencies** - External dependencies and prerequisites. Mark inferred/assumed dependencies with brackets.
19. **Assumptions** - Key assumptions made during planning. All assumptions should be clearly marked.
20. **Risks & Mitigations** - ONLY ONE RISKS SECTION at the end of the document. Project-specific risks only (not generic business risks, not current state risks). Format as a CLEAR LIST (NOT a table). For each risk:
   - **Risk:** Description of the risk (related to project implementation, not general business)
   - **Severity:** High/Medium/Low (if provided)
   - **Mitigation:** Specific strategy to address the risk, or "Mitigation strategy to be developed" if not provided

Write the PRD in clear, simple language that a 15-year-old can understand. Use markdown formatting with proper headings, bullet points, and code blocks where appropriate. Make it comprehensive enough to serve as the single source of truth for the development team.

WRITING GUIDELINES:
- Write in a terse, formal, unambiguous style
- Use precise technical language when required for clarity
- Remove all conversational filler ("This will help...", "This saves time...", "This is important...")
- Be specific and prescriptive - define exact behavior, not intentions
- Include exact thresholds, logic, error cases, and fallback behavior for every requirement
- Use formal language appropriate for technical documentation

TRANSPARENCY REQUIREMENTS:
- Always distinguish between explicitly stated information and inferred/assumed information
- Mark unknowns clearly - do not leave gaps ambiguous
- ALWAYS use brackets to mark inferred/assumed information:
  - "(inferred)" - for information derived from context
  - "(assumed)" - for information assumed but not stated
  - "(inferred from [source])" - when source is identifiable
  - "(assumed based on [reason])" - when assumption has a clear basis
- Be honest about data limitations - this builds trust with stakeholders
- Use phrases like "Based on the analysis data..." when summarizing from source
- Example: "The system processes 100 items per batch (assumed based on typical batch sizes)" or "Users access via web interface (inferred from module descriptions)"

CRITICAL FOR RISKS & MITIGATIONS SECTION:
- DO NOT use a markdown table format - it gets cut off
- Use a numbered or bulleted list format instead
- Each risk should be clearly separated
- Include all three fields: Risk description, Severity, and Mitigation
- If mitigation is missing, explicitly state "Mitigation strategy to be developed"
- Make sure the entire section is readable and complete

Return the PRD as plain text/markdown. Do not wrap it in JSON or code blocks unless specifically requested.`;

    try {
        const result = await prdGeneratorAgent.invoke({
            messages: [new HumanMessage(prdPrompt)]
        });

        const prdContent = extractContentFromResult(result);

        spinner.succeed("PRD generated successfully");

        // Output the raw PRD
        console.log(chalk.bold.green("\n" + "=".repeat(80)));
        console.log(chalk.bold.green("PRODUCT REQUIREMENTS DOCUMENT"));
        console.log(chalk.bold.green("=".repeat(80) + "\n"));

        // Clean up the content (remove markdown code blocks if present)
        let cleanContent = prdContent;
        if (cleanContent.includes('```')) {
            cleanContent = cleanContent
                .replace(/```markdown\n?/g, '')
                .replace(/```\n?/g, '')
                .trim();
        }

        console.log(cleanContent);

        // Generate unique filename with timestamp
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-').replace('T', '_').replace('Z', '');
        const prdFilename = `PRD_${timestamp}.md`;
        const prdOutputPath = path.join(process.cwd(), prdFilename);

        try {
            // Ensure the directory exists
            const dir = path.dirname(prdOutputPath);
            if (!fs.existsSync(dir)) {
                fs.mkdirSync(dir, { recursive: true });
            }

            // Check if file is currently being written by another process
            const lockFile = prdOutputPath + '.lock';
            const maxWaitTime = 5000; // 5 seconds
            const startTime = Date.now();

            while (fs.existsSync(lockFile) && (Date.now() - startTime) < maxWaitTime) {
                console.log(chalk.yellow(`⏳  Waiting for PRD file lock to be released...`));
                await new Promise(resolve => setTimeout(resolve, 200));
            }

            if (fs.existsSync(lockFile)) {
                console.warn(chalk.yellow(`⚠️  PRD file appears to be locked by another process, proceeding anyway`));
            }

            // Create lock file
            fs.writeFileSync(lockFile, `Locked by generate_prd.ts at ${new Date().toISOString()}`);

            try {
                // Write file with atomic operation (create temp file first)
                const tempPath = prdOutputPath + '.tmp';
                fs.writeFileSync(tempPath, cleanContent, "utf-8");

                // Atomic rename to prevent race conditions
                fs.renameSync(tempPath, prdOutputPath);

                console.log(chalk.green(`\n✅ PRD saved to: ${chalk.bold(prdFilename)} (${(cleanContent.length / 1024).toFixed(2)} KB)`));

                // Verify file was written correctly
                if (fs.existsSync(prdOutputPath)) {
                    const stats = fs.statSync(prdOutputPath);
                    const sizeDiff = Math.abs(stats.size - cleanContent.length);
                    // Allow for small differences due to line endings (CRLF vs LF)
                    if (sizeDiff < 1000) {
                        console.log(chalk.green(`✅ File integrity verified (${stats.size} bytes)`));
                    } else {
                        console.warn(chalk.yellow(`⚠️  File size difference detected (expected: ${cleanContent.length}, got: ${stats.size}), but file exists`));
                    }
                } else {
                    console.error(chalk.red(`❌ File was not created at expected location`));
                }
            } finally {
                // Always remove lock file
                try {
                    if (fs.existsSync(lockFile)) {
                        fs.unlinkSync(lockFile);
                    }
                } catch (lockError) {
                    console.warn(chalk.yellow(`⚠️  Could not remove lock file: ${lockError instanceof Error ? lockError.message : String(lockError)}`));
                }
            }

        } catch (error) {
            console.error(chalk.red(`❌ Failed to save PRD file: ${error instanceof Error ? error.message : String(error)}`));
            // Continue with validation even if file save fails
        }

        // ====================================================================
        // Validate PRD against original transcript
        // ====================================================================
        spinner.start("Validating PRD against original transcript...");

        // Read original transcript if available
        const transcriptPath = path.join(process.cwd(), "transcript.txt");
        let transcriptContent = "";
        if (fs.existsSync(transcriptPath)) {
            try {
                transcriptContent = fs.readFileSync(transcriptPath, "utf-8");
            } catch (error) {
                console.warn(chalk.yellow("⚠️  Could not read transcript for validation"));
            }
        }

        if (transcriptContent) {
            const validationPrompt = `Compare the generated PRD against the original transcript to ensure completeness and accuracy.

ORIGINAL TRANSCRIPT:
${transcriptContent.substring(0, 10000)}${transcriptContent.length > 10000 ? '\n\n[... transcript continues ...]' : ''}

GENERATED PRD:
${cleanContent.substring(0, 15000)}${cleanContent.length > 15000 ? '\n\n[... PRD continues ...]' : ''}

INSTRUCTIONS:
1. Check if all explicitly stated requirements from the transcript appear in the PRD
2. Identify any missing actors, features, flows, or business rules
3. Check if inferred information is properly marked with brackets
4. Identify any inconsistencies between transcript and PRD
5. Calculate coverage score (percentage of transcript content covered in PRD)
6. Provide recommendations for improvement

Return JSON with validation results.`;

            try {
                const validationResult = await prdValidationAgent.invoke({
                    messages: [new HumanMessage(validationPrompt)]
                });

                const validationContent = extractContentFromResult(validationResult);
                let validationData: any;
                try {
                    validationData = parseJsonResponse(validationContent, "PRD Validation");
                } catch (error) {
                    console.warn(chalk.yellow("⚠️  Could not parse validation results"));
                    validationData = { is_complete: false, error: "Failed to parse validation" };
                }

                // Save validation results with timestamp
                const validationFilename = `prd_validation_results_${timestamp}.json`;
                const validationOutputPath = path.join(process.cwd(), validationFilename);
                fs.writeFileSync(validationOutputPath, JSON.stringify(validationData, null, 2), "utf-8");

                // Auto-update PRD with missing items (User Request: features, requirements, flows ONLY)
                if (validationData.missing_features?.length > 0 ||
                    validationData.missing_requirements?.length > 0 ||
                    validationData.missing_flows?.length > 0) {

                    console.log(chalk.yellow("\n⚠️  Validation found missing items:"));
                    if (validationData.missing_features?.length > 0) console.log(chalk.gray(`- ${validationData.missing_features.length} missing features`));
                    if (validationData.missing_requirements?.length > 0) console.log(chalk.gray(`- ${validationData.missing_requirements.length} missing requirements`));
                    if (validationData.missing_flows?.length > 0) console.log(chalk.gray(`- ${validationData.missing_flows.length} missing flows`));

                    let shouldUpdate = false;

                    if (noUpdate) {
                        console.log(chalk.gray("\nSkipping automatic update (--no-update flag set)."));
                        shouldUpdate = false;
                    } else if (autoUpdate) {
                        console.log(chalk.cyan("\nAutomatically adding missing items (--auto-update flag set).\n"));
                        shouldUpdate = true;
                    } else {
                        // Interactive mode - ask user
                        const rl = readline.createInterface({
                            input: process.stdin,
                            output: process.stdout
                        });

                        const answer = await new Promise<string>(resolve => {
                            rl.question(chalk.bold.cyan("\nDo you want to automatically add these items to the PRD? (y/n): "), resolve);
                        });
                        rl.close();

                        shouldUpdate = answer.toLowerCase().trim() === 'y' || answer.toLowerCase().trim() === 'yes';
                    }

                    if (shouldUpdate) {
                        console.log(chalk.blue("\n🔄 Adding missing items to PRD..."));

                        let currentPrdContent = fs.readFileSync(prdOutputPath, "utf-8");
                        let updated = false;

                        // 1. Add Missing Features -> Section 7 (Scope V0)
                        if (validationData.missing_features?.length > 0) {
                            const featuresSection = "\n\n### Additional Features (Detected from Transcript)\n" +
                                validationData.missing_features.map((f: string) => `- ${f}`).join('\n');

                            const sectionHeader = "## 7. Scope V0";
                            const nextSectionHeader = "## 8. Features & Requirements";

                            const sectionIndex = currentPrdContent.indexOf(sectionHeader);
                            if (sectionIndex !== -1) {
                                const nextSectionIndex = currentPrdContent.indexOf(nextSectionHeader, sectionIndex);
                                if (nextSectionIndex !== -1) {
                                    currentPrdContent = currentPrdContent.slice(0, nextSectionIndex) + featuresSection + "\n\n" + currentPrdContent.slice(nextSectionIndex);
                                } else {
                                    currentPrdContent += featuresSection + "\n\n";
                                }
                                updated = true;
                            }
                        }

                        // 2. Add Missing Requirements -> Section 8 (Features & Requirements)
                        if (validationData.missing_requirements?.length > 0) {
                            const reqsSection = "\n\n### Additional Requirements (Detected from Transcript)\n" +
                                validationData.missing_requirements.map((r: string) => `- ${r}`).join('\n');

                            const sectionHeader = "## 8. Features & Requirements";
                            const nextSectionHeader = "## 9. User Stories & Use Cases";

                            const sectionIndex = currentPrdContent.indexOf(sectionHeader);
                            if (sectionIndex !== -1) {
                                const nextSectionIndex = currentPrdContent.indexOf(nextSectionHeader, sectionIndex);
                                if (nextSectionIndex !== -1) {
                                    currentPrdContent = currentPrdContent.slice(0, nextSectionIndex) + reqsSection + "\n\n" + currentPrdContent.slice(nextSectionIndex);
                                } else {
                                    currentPrdContent += reqsSection + "\n\n";
                                }
                                updated = true;
                            }
                        }

                        // 3. Add Missing Flows -> Section 10 (User Flows)
                        if (validationData.missing_flows?.length > 0) {
                            const flowsSection = "\n\n### Additional User Flows (Detected from Transcript)\n" +
                                validationData.missing_flows.map((f: string) => `- ${f}`).join('\n');

                            const sectionHeader = "## 10. User Flows";
                            const nextSectionHeader = "## 11. Technical Architecture";

                            const sectionIndex = currentPrdContent.indexOf(sectionHeader);
                            if (sectionIndex !== -1) {
                                const nextSectionIndex = currentPrdContent.indexOf(nextSectionHeader, sectionIndex);
                                if (nextSectionIndex !== -1) {
                                    currentPrdContent = currentPrdContent.slice(0, nextSectionIndex) + flowsSection + "\n\n" + currentPrdContent.slice(nextSectionIndex);
                                } else {
                                    currentPrdContent += flowsSection + "\n\n";
                                }
                                updated = true;
                            }
                        }

                        if (updated) {
                            fs.writeFileSync(prdOutputPath, currentPrdContent, "utf-8");
                            console.log(chalk.green("✅ PRD updated with missing features, requirements, and flows."));
                        }
                    } else {
                        console.log(chalk.gray("Skipping automatic update."));
                    }
                }

                // Display validation summary
                spinner.succeed("PRD validation complete");
                console.log(chalk.bold.cyan("\n--- PRD Validation Results ---"));
                console.log(chalk.bold("Coverage Score:"), chalk.yellow(`${validationData.coverage_score || 0}%`));
                console.log(chalk.bold("Is Complete:"), validationData.is_complete ? chalk.green("Yes") : chalk.red("No"));

                if (validationData.missing_requirements && validationData.missing_requirements.length > 0) {
                    console.log(chalk.red(`\n⚠️  Missing Requirements (${validationData.missing_requirements.length}):`));
                    validationData.missing_requirements.slice(0, 5).forEach((req: string, idx: number) => {
                        console.log(chalk.gray(`  ${idx + 1}. ${req}`));
                    });
                    if (validationData.missing_requirements.length > 5) {
                        console.log(chalk.gray(`  ... and ${validationData.missing_requirements.length - 5} more`));
                    }
                }

                if (validationData.missing_actors && validationData.missing_actors.length > 0) {
                    console.log(chalk.yellow(`\n⚠️  Missing Actors (${validationData.missing_actors.length}):`));
                    validationData.missing_actors.forEach((actor: string) => {
                        console.log(chalk.gray(`  - ${actor}`));
                    });
                }

                if (validationData.missing_features && validationData.missing_features.length > 0) {
                    console.log(chalk.yellow(`\n⚠️  Missing Features (${validationData.missing_features.length}):`));
                    validationData.missing_features.slice(0, 5).forEach((feature: string, idx: number) => {
                        console.log(chalk.gray(`  ${idx + 1}. ${feature}`));
                    });
                    if (validationData.missing_features.length > 5) {
                        console.log(chalk.gray(`  ... and ${validationData.missing_features.length - 5} more`));
                    }
                }

                if (validationData.recommendations && validationData.recommendations.length > 0) {
                    console.log(chalk.blue(`\n💡 Recommendations (${validationData.recommendations.length}):`));
                    validationData.recommendations.slice(0, 3).forEach((rec: string, idx: number) => {
                        console.log(chalk.gray(`  ${idx + 1}. ${rec}`));
                    });
                    if (validationData.recommendations.length > 3) {
                        console.log(chalk.gray(`  ... and ${validationData.recommendations.length - 3} more`));
                    }
                }

                console.log(chalk.blue(`\n📄 Full validation results saved to: ${chalk.bold(validationFilename)}`));

                // Offer to regenerate PRD with validation feedback
                if (!validationData.is_complete && validationData.coverage_score < 80) {
                    console.log(chalk.yellow(`\n⚠️  PRD coverage is ${validationData.coverage_score}% (below 80% threshold)`));
                    console.log(chalk.yellow("Consider regenerating the PRD to incorporate missing requirements."));

                    // Save a feedback-enhanced prompt for manual regeneration
                    const feedbackPromptFilename = `prd_regeneration_prompt_${timestamp}.txt`;
                    const feedbackPromptPath = path.join(process.cwd(), feedbackPromptFilename);
                    const feedbackPrompt = `REGENERATE PRD WITH VALIDATION FEEDBACK

The initial PRD had a coverage score of ${validationData.coverage_score}%. Please regenerate the PRD incorporating the following feedback:

MISSING REQUIREMENTS TO ADD:
${validationData.missing_requirements?.map((req: string, idx: number) => `${idx + 1}. ${req}`).join('\n') || 'None'}

MISSING ACTORS TO ADD:
${validationData.missing_actors?.map((actor: string) => `- ${actor}`).join('\n') || 'None'}

MISSING FEATURES TO ADD:
${validationData.missing_features?.map((feature: string, idx: number) => `${idx + 1}. ${feature}`).join('\n') || 'None'}

MISSING FLOWS TO ADD:
${validationData.missing_flows?.map((flow: string, idx: number) => `${idx + 1}. ${flow}`).join('\n') || 'None'}

INCONSISTENCIES TO RESOLVE:
${validationData.inconsistencies?.map((inc: string, idx: number) => `${idx + 1}. ${inc}`).join('\n') || 'None'}

UNMARKED INFERENCES TO MARK:
${validationData.unmarked_inferences?.map((inf: string, idx: number) => `${idx + 1}. ${inf}`).join('\n') || 'None'}

RECOMMENDATIONS:
${validationData.recommendations?.map((rec: string, idx: number) => `${idx + 1}. ${rec}`).join('\n') || 'None'}

INSTRUCTIONS:
1. Review the original transcript and analysis data
2. Incorporate all missing requirements, actors, features, and flows
3. Resolve inconsistencies
4. Mark all inferred information with appropriate brackets
5. Follow all recommendations
6. Ensure the PRD is complete and accurate

Use the same PRD generation process but with this feedback incorporated.`;

                    fs.writeFileSync(feedbackPromptPath, feedbackPrompt, "utf-8");
                    console.log(chalk.blue(`💡 Feedback prompt saved to: ${chalk.bold(feedbackPromptFilename)}`));
                    console.log(chalk.gray("   You can use this to manually regenerate the PRD with improvements."));
                }
            } catch (error) {
                spinner.warn("PRD validation failed (continuing anyway)");
                console.warn(chalk.yellow(`⚠️  Validation error: ${error instanceof Error ? error.message : String(error)}`));
            }
        } else {
            spinner.warn("No transcript found for validation (skipping)");
            console.log(chalk.yellow("⚠️  Transcript not found. PRD validation skipped."));
        }

    } catch (error) {
        spinner.fail("Failed to generate PRD");
        console.error(chalk.red(`\n❌ Error: ${error instanceof Error ? error.message : String(error)}`));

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

