/**
 * Complete Schema-Based Extraction Workflow
 * This module combines schema generation from main.md with user message extraction.
 */

import { generateSchemaFromMainMd, saveSchemaToFile } from "./schema_generator.js";
import { loadSchema, extractFromUserMessages, identifyMissingInformation } from "./schema_extractor.js";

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

interface WorkflowResults {
  schema: DomainSchema;
  extracted_data: ExtractedData;
  missing_information: string[];
  timestamp: string;
}

/**
 * Complete workflow: Generate schema from main.md and extract from user messages
 * @param userMessages - Array of user messages to process
 * @returns Complete analysis results
 */
async function runCompleteWorkflow(userMessages: string[]): Promise<WorkflowResults> {
  try {
    console.log("Starting complete schema-based extraction workflow...");
    
    // Step 1: Generate schema from main.md
    console.log("Step 1: Generating domain schema from main.md...");
    const schema = await generateSchemaFromMainMd();
    
    // Save the schema
    await saveSchemaToFile(schema, "generated_domain_schema.json");
    console.log("Domain schema generated and saved.");
    
    // Step 2: Extract information from user messages using the schema
    console.log("Step 2: Extracting information from user messages...");
    const extractedData = await extractFromUserMessages(userMessages, schema);
    
    // Step 3: Identify missing information
    console.log("Step 3: Identifying missing information...");
    const missingItems = await identifyMissingInformation(schema, extractedData);
    
    // Combine results
    const results = {
      schema: schema,
      extracted_data: extractedData,
      missing_information: missingItems,
      timestamp: new Date().toISOString()
    };
    
    return results;
  } catch (error) {
    console.error("Error in complete workflow:", error);
    throw error;
  }
}

/**
 * Save workflow results to a file
 * @param results - The results to save
 * @param filename - The filename to save to
 */
async function saveResults(results: WorkflowResults | DomainSchema | any, filename = "schema_extraction_results.json"): Promise<void> {
  try {
    await saveSchemaToFile(results, filename);
    console.log(`Results saved to ${filename}`);
  } catch (error) {
    console.error(`Error saving results to ${filename}:`, error);
    throw error;
  }
}

export {
  runCompleteWorkflow,
  saveResults
};