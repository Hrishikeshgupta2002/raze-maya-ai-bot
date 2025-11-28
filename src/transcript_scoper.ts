import * as fs from "fs";
import * as path from "path";
import chalk from "chalk";
import ora from "ora";
import { model } from "./model.js";
import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import { z } from "zod";

// Define the schema for extraction
const ExtractionSchema = z.object({
    project_name: z.string(),
    problem_statement: z.string(),
    must_have_features: z.array(z.string()),
    nice_to_have_features: z.array(z.string()).optional(),
    constraints: z.any().optional(),
    non_functional: z.any().optional(),
    users: z.array(z.string()).optional(),
});

async function main() {
    console.log(chalk.bold.blue("\n📄 Transcript Scoper"));

    const transcriptPath = path.join(process.cwd(), "transcript.txt");

    if (!fs.existsSync(transcriptPath)) {
        console.error(chalk.red(`Error: Could not find 'transcript.txt'. Please create it and paste your transcript there.`));
        return;
    }

    const transcript = fs.readFileSync(transcriptPath, "utf-8");
    if (transcript.includes("[PASTE YOUR TRANSCRIPT HERE]")) {
        console.warn(chalk.yellow("Warning: 'transcript.txt' seems to contain the placeholder text. Please replace it with real content."));
    }

    const spinner = ora('Analyzing transcript...').start();

    try {
        // Step 1: Extract Structured Data
        spinner.text = "Extracting project details...";
        const extractionPrompt = `You are an expert Technical Business Analyst with a ruthless focus on MVP. 
    Analyze the following conversation transcript and extract the project requirements.
    
    TRANSCRIPT:
    ${transcript}
    
    Rules for Extraction:
    1. IGNORE features that are explicitly "nice to have" or "later" unless they are critical for V0.
    2. MERGE duplicate or overlapping requirements.
    3. SIMPLIFY complex flows into core user stories.
    4. If the user contradicts themselves, use the LATEST information.
    5. If the timeline is short (< 2 weeks), ONLY extract the absolute must-haves (max 8-10).
    
    Extract:
    - Project Name
    - Problem Statement
    - Must-have Features (Strictly prioritized)
    - Nice-to-have Features
    - Constraints (Budget, Timeline, Tech Stack)
    - Non-functional Requirements (Security, Performance)
    - User Types
    
    Return ONLY valid JSON matching this structure:
    {
      "project_name": "string",
      "problem_statement": "string",
      "must_have_features": ["string"],
      "nice_to_have_features": ["string"],
      "constraints": {},
      "non_functional": {},
      "users": ["string"]
    }
    `;

        const extractionResponse = await model.invoke([new HumanMessage(extractionPrompt)]);
        const extractedJsonStr = typeof extractionResponse.content === 'string'
            ? extractionResponse.content.replace(/```json/g, "").replace(/```/g, "").trim()
            : JSON.stringify(extractionResponse.content);

        const extractedData = JSON.parse(extractedJsonStr);

        // Step 2: Generate Scope V0
        spinner.text = "Generating Scope V0...";
        const scopePrompt = `Based on these extracted details, generate a structured Scope V0 table.
    You are a ruthless MVP scoping engine.
    
    Details:
    ${JSON.stringify(extractedData, null, 2)}
    
    Rules:
    - Filter out any features that are not strictly necessary for the problem statement.
    - Ensure the scope is feasible within the constraints (if any).
    - Mark high-risk or high-complexity items clearly.
    
    Return a JSON object with:
    {
      "scope_v0_table": [{"module": "string", "feature": "string", "priority": "Must/Nice", "complexity": "High/Med/Low"}],
      "out_of_scope": ["string"],
      "assumptions": ["string"],
      "dependencies": ["string"]
    }
    `;
        const scopeResponse = await model.invoke([new HumanMessage(scopePrompt)]);
        const scopeJsonStr = typeof scopeResponse.content === 'string'
            ? scopeResponse.content.replace(/```json/g, "").replace(/```/g, "").trim()
            : JSON.stringify(scopeResponse.content);
        const scopeData = JSON.parse(scopeJsonStr);

        // Step 3: Generate User Stories
        spinner.text = "Generating User Stories...";
        const storiesPrompt = `Generate user stories for these features:
    ${JSON.stringify(extractedData.must_have_features)}
    
    Format: "As a [user], I want [action], so that [benefit]."
    Return a JSON array of strings.
    `;
        const storiesResponse = await model.invoke([new HumanMessage(storiesPrompt)]);
        const storiesJsonStr = typeof storiesResponse.content === 'string'
            ? storiesResponse.content.replace(/```json/g, "").replace(/```/g, "").trim()
            : JSON.stringify(storiesResponse.content);
        const userStories = JSON.parse(storiesJsonStr);

        spinner.succeed("Scoping complete!");

        // Combine and Save
        const finalOutput = {
            ...extractedData,
            ...scopeData,
            user_stories: userStories,
            generated_at: new Date().toISOString()
        };

        const outputPath = path.join(process.cwd(), "transcript_scope_output.json");
        fs.writeFileSync(outputPath, JSON.stringify(finalOutput, null, 2));

        console.log(chalk.green(`\n✅ Scope document generated at: ${chalk.bold(outputPath)}`));

        // Preview
        console.log(chalk.bold.cyan("\n--- Project Summary ---"));
        console.log(chalk.bold("Project:"), finalOutput.project_name);
        console.log(chalk.bold("Problem:"), finalOutput.problem_statement);
        console.log(chalk.bold("Features Count:"), finalOutput.must_have_features.length);
        console.log(chalk.bold("User Stories:"), finalOutput.user_stories.length);

    } catch (error) {
        spinner.fail("Failed to process transcript.");
        console.error(chalk.red(error));
    }
}

main().catch(console.error);
