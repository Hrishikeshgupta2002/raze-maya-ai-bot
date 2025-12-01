/**
 * Schema Generation Agent
 * This agent reads main.md and generates a domain schema using LangChain.
 */

import { model } from "./model.js";
import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import * as fs from "fs/promises";
import * as path from "path";

// Type definitions
interface DomainSchema {
  project_name?: string;
  problem_statement?: string;
  goals?: string[];
  personas?: Array<{
    name: string;
    description?: string;
    responsibilities?: string[];
    permissions?: string[];
  }>;
  system_components?: Array<{
    name: string;
    description?: string;
    purpose?: string;
  }>;
  workflows?: Array<{
    name: string;
    steps?: string[];
    trigger?: string;
  }>;
  tools?: Array<{
    name: string;
    description?: string;
    input?: string;
    output?: string;
  }>;
  data_models?: Array<{
    name: string;
    fields?: Array<{
      name: string;
      type?: string;
      required?: boolean;
    }>;
  }>;
  functional_requirements?: string[];
  non_functional_requirements?: string[];
  constraints?: string[];
  assumptions?: string[];
  out_of_scope?: string[];
  [key: string]: any;
}

/**
 * Generate a domain schema from main.md using LangChain
 * @returns The generated domain schema
 */
async function generateSchemaFromMainMd(): Promise<DomainSchema> {
  try {
    // Read the main.md file
    const mainMdPath = path.join(process.cwd(), "main.md");
    const mainMdContent = await fs.readFile(mainMdPath, "utf-8");
    
    // Create a prompt for the LLM to generate a schema from main.md
    const schemaPrompt = `
You are an expert AI architect and technical documentation analyzer. Your task is to analyze the provided technical specification document (main.md) and generate a comprehensive domain schema that can be used for structured data extraction.

ANALYZE the entire document and EXTRACT all relevant information to create a structured schema.

DOCUMENT TO ANALYZE:
${mainMdContent}

INSTRUCTIONS:
1. Identify all key components, modules, and subsystems mentioned in the document
2. Extract all data models, entities, and their relationships
3. Identify all workflows, processes, and conversation flows
4. Extract all tools, functions, and their purposes
5. Identify all user personas and their characteristics
6. Extract all requirements, both functional and non-functional
7. Identify all constraints, assumptions, and limitations

RETURN a comprehensive JSON schema with the following structure:
{
  "project_name": "string - The name of the project",
  "problem_statement": "string - The core problem being solved",
  "goals": ["string - Key objectives and goals"],
  "personas": [
    {
      "name": "string - Persona name",
      "description": "string - Brief description",
      "responsibilities": ["string - Key responsibilities"],
      "permissions": ["string - Key permissions"]
    }
  ],
  "system_components": [
    {
      "name": "string - Component name",
      "description": "string - Component description",
      "purpose": "string - Purpose of the component"
    }
  ],
  "workflows": [
    {
      "name": "string - Workflow name",
      "steps": ["string - Step descriptions"],
      "trigger": "string - What triggers this workflow"
    }
  ],
  "tools": [
    {
      "name": "string - Tool name",
      "description": "string - Tool description",
      "input": "string - Expected input",
      "output": "string - Expected output"
    }
  ],
  "data_models": [
    {
      "name": "string - Model/entity name",
      "fields": [
        {
          "name": "string - Field name",
          "type": "string - Data type",
          "required": "boolean - Whether required"
        }
      ]
    }
  ],
  "functional_requirements": ["string - Functional requirements"],
  "non_functional_requirements": ["string - Non-functional requirements"],
  "constraints": ["string - System/project constraints"],
  "assumptions": ["string - Key assumptions"],
  "out_of_scope": ["string - Items explicitly out of scope"]
}

IMPORTANT:
- Return ONLY valid JSON
- Do not include any markdown formatting or code blocks
- Ensure all fields are properly populated based on the document
- Be comprehensive but concise
- If information is not available for a field, use an empty array or empty string
`;

    // Call the model to generate the schema
    const response = await model.invoke([
      new SystemMessage("You are an expert AI architect and technical documentation analyzer."),
      new HumanMessage(schemaPrompt)
    ]);
    
    // Extract and parse the JSON response
    let schemaJsonStr = typeof response.content === 'string' 
      ? response.content.trim()
      : JSON.stringify(response.content);
    
    // Clean up any potential markdown formatting
    schemaJsonStr = schemaJsonStr.replace(/```json/g, "").replace(/```/g, "").trim();
    
    // Parse the JSON
    const schema = JSON.parse(schemaJsonStr);
    
    return schema;
  } catch (error) {
    console.error("Error generating schema from main.md:", error);
    throw error;
  }
}

/**
 * Save the generated schema to a file
 * @param schema - The schema to save
 * @param filename - The filename to save to
 */
async function saveSchemaToFile(schema: DomainSchema | any, filename = "generated_domain_schema.json"): Promise<void> {
  try {
    const outputPath = path.join(process.cwd(), filename);
    await fs.writeFile(outputPath, JSON.stringify(schema, null, 2));
    console.log(`Schema saved to ${outputPath}`);
  } catch (error) {
    console.error(`Error saving schema to ${filename}:`, error);
    throw error;
  }
}

export {
  generateSchemaFromMainMd,
  saveSchemaToFile
};