/**
 * Script to generate domain schema from main.md using LangChain
 */

import { generateSchemaFromMainMd, saveSchemaToFile } from "./schema_generator.js";

async function main() {
  try {
    console.log("Generating domain schema from main.md using LangChain...");
    
    // Generate the domain schema
    const schema = await generateSchemaFromMainMd();
    
    // Save the schema to a file
    await saveSchemaToFile(schema, "generated_domain_schema.json");
    
    console.log("Domain schema generated successfully!");
    console.log("\n--- Generated Schema ---");
    console.log(JSON.stringify(schema, null, 2));
  } catch (error) {
    console.error("Error generating domain schema:", error);
  }
}

// Run the script
main();