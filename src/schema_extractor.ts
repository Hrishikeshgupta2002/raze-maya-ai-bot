/**
 * Schema-Based Extraction Module
 * This module uses a domain schema to extract structured information from user messages.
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

interface ExtractedData {
  project_name?: string;
  problem_statement?: string;
  extracted_personas?: any[];
  extracted_workflows?: any[];
  extracted_tools?: any[];
  extracted_data_models?: any[];
  extracted_functional_requirements?: string[];
  extracted_non_functional_requirements?: string[];
  extracted_constraints?: string[];
  extracted_assumptions?: string[];
  extracted_out_of_scope?: string[];
  missing_information?: string[];
  [key: string]: any;
}

/**
 * Load the domain schema from file
 * @param schemaPath - Path to the schema file
 * @returns The loaded schema
 */
async function loadSchema(schemaPath = "generated_domain_schema.json"): Promise<DomainSchema> {
  try {
    const fullPath = path.join(process.cwd(), schemaPath);
    const schemaContent = await fs.readFile(fullPath, "utf-8");
    return JSON.parse(schemaContent);
  } catch (error) {
    console.error(`Error loading schema from ${schemaPath}:`, error);
    throw error;
  }
}

/**
 * Extract structured information from user messages using the domain schema
 * @param userMessages - Array of user messages
 * @param schema - The domain schema to use for extraction
 * @returns Extracted structured information
 */
async function extractFromUserMessages(userMessages: string[], schema: DomainSchema): Promise<ExtractedData> {
  try {
    // Combine all user messages into a single transcript
    const transcript = userMessages.join("\n\n");
    
    // Create a prompt for structured extraction based on the schema
    const extractionPrompt = `
You are an expert requirements analyst. Your task is to extract structured information from user messages based on the provided domain schema.

DOMAIN SCHEMA:
${JSON.stringify(schema, null, 2)}

USER MESSAGES:
${transcript}

INSTRUCTIONS:
Based on the domain schema and user messages, extract all relevant information in the following JSON structure:
{
  "project_name": "string - Project name (if mentioned)",
  "problem_statement": "string - Core problem being solved (if mentioned)",
  "extracted_personas": [
    {
      "name": "string - Persona name",
      "description": "string - Description if provided",
      "responsibilities": ["string - Responsibilities if mentioned"],
      "permissions": ["string - Permissions if mentioned"]
    }
  ],
  "extracted_workflows": [
    {
      "name": "string - Workflow name",
      "steps": ["string - Steps if described"],
      "trigger": "string - Trigger condition if mentioned"
    }
  ],
  "extracted_tools": [
    {
      "name": "string - Tool name",
      "description": "string - Description if provided",
      "purpose": "string - Purpose if mentioned"
    }
  ],
  "extracted_data_models": [
    {
      "name": "string - Model name",
      "fields": [
        {
          "name": "string - Field name",
          "type": "string - Type if mentioned",
          "required": "boolean - Required status if mentioned"
        }
      ]
    }
  ],
  "extracted_functional_requirements": ["string - Functional requirements mentioned"],
  "extracted_non_functional_requirements": ["string - Non-functional requirements mentioned"],
  "extracted_constraints": ["string - Constraints mentioned"],
  "extracted_assumptions": ["string - Assumptions made"],
  "extracted_out_of_scope": ["string - Out of scope items mentioned"],
  "missing_information": ["string - Information that is missing based on the schema but not provided in messages"]
}

IMPORTANT:
- Return ONLY valid JSON
- Do not include any markdown formatting or code blocks
- Only extract information that is explicitly mentioned in the user messages
- For missing_information, identify what the schema expects but is not provided in the messages
- Be comprehensive but only include information that can be clearly identified
`;

    // Call the model to perform extraction
    const response = await model.invoke([
      new SystemMessage("You are an expert requirements analyst."),
      new HumanMessage(extractionPrompt)
    ]);
    
    // Extract and parse the JSON response
    let extractionJsonStr = typeof response.content === 'string' 
      ? response.content.trim()
      : JSON.stringify(response.content);
    
    // Clean up any potential markdown formatting
    extractionJsonStr = extractionJsonStr.replace(/```json/g, "").replace(/```/g, "").trim();
    
    // Parse the JSON
    const extractedData = JSON.parse(extractionJsonStr);
    
    return extractedData;
  } catch (error) {
    console.error("Error extracting information from user messages:", error);
    throw error;
  }
}

/**
 * Identify missing information based on the schema
 * @param schema - The domain schema
 * @param extractedData - The data extracted from user messages
 * @returns List of missing information
 */
async function identifyMissingInformation(schema: DomainSchema, extractedData: ExtractedData): Promise<string[]> {
  try {
    const missingInfoPrompt = `
Given the domain schema and the extracted data, identify what critical information is missing that would be needed for a complete requirements specification.

DOMAIN SCHEMA:
${JSON.stringify(schema, null, 2)}

EXTRACTED DATA:
${JSON.stringify(extractedData, null, 2)}

INSTRUCTIONS:
List the most critical missing information that would be needed to create a complete requirements specification. Focus on:
1. Key components from the schema that have no corresponding data in the extracted information
2. Essential fields that are empty or incomplete
3. Critical workflows or personas that are not mentioned
4. Important requirements categories that are missing

Return a JSON array of strings describing the missing information:
["missing item 1", "missing item 2", ...]

IMPORTANT:
- Return ONLY valid JSON
- Do not include any markdown formatting or code blocks
- Focus on the most critical missing information
`;

    // Call the model to identify missing information
    const response = await model.invoke([
      new SystemMessage("You are an expert requirements analyst."),
      new HumanMessage(missingInfoPrompt)
    ]);
    
    // Extract and parse the JSON response
    let missingJsonStr = typeof response.content === 'string' 
      ? response.content.trim()
      : JSON.stringify(response.content);
    
    // Clean up any potential markdown formatting
    missingJsonStr = missingJsonStr.replace(/```json/g, "").replace(/```/g, "").trim();
    
    // Parse the JSON
    const missingItems = JSON.parse(missingJsonStr);
    
    return missingItems;
  } catch (error) {
    console.error("Error identifying missing information:", error);
    throw error;
  }
}

export {
  loadSchema,
  extractFromUserMessages,
  identifyMissingInformation
};