import { GiftBoxInput } from "./types.js";
import { normalizeInput } from "./normalization.js";
import { generateIntentEmbedding, intentToText } from "./embeddings.js";
import { getInventoryItems, retrieveCandidateItems } from "./inventory.js";

/**
 * Search Workflow
 * Takes raw agent input, normalizes it, creates an optimized query, 
 * generates an embedding, and performs a vector search.
 */
export async function searchGiftBoxItems(input: GiftBoxInput) {
    console.log("--- Starting Search Workflow ---");

    // 1. Normalize Input
    console.log("1. Normalizing input...");
    const normalizedIntent = normalizeInput(input);
    console.log("Normalized Intent:", JSON.stringify(normalizedIntent, null, 2));

    // 2. Create Prompt for Optimized Query (Intent to Text)
    // This converts the structured intent into a semantic string optimized for embedding generation
    console.log("2. Creating optimized query prompt...");
    const queryText = intentToText(normalizedIntent);
    console.log("Optimized Query Text:", queryText);

    // 3. Generate Embedding
    // Converts the query text into a vector using the embedding model
    console.log("3. Generating embedding...");
    const embedding = await generateIntentEmbedding(normalizedIntent);

    if (!embedding) {
        console.error("Failed to generate embedding");
        // We can still search using tags/categories even if embedding fails
    } else {
        console.log("Embedding generated successfully (length: " + embedding.length + ")");
    }

    // 4. Perform Vector Search (and other strategies)
    console.log("4. Performing vector search and retrieval...");
    // We need to load inventory items first (cached)
    const allItems = await getInventoryItems();

    // retrieveCandidateItems handles vector search + tag matching + preference matching
    const results = await retrieveCandidateItems(normalizedIntent, allItems, embedding || undefined);

    console.log(`Found ${results.length} candidate items`);

    // Log top 5 results for debugging
    if (results.length > 0) {
        console.log("Top 5 results:");
        results.slice(0, 5).forEach((item, i) => {
            console.log(`${i + 1}. ${item.name} ($${item.price}) - Score: ${(item as any).vector_similarity || 'N/A'}`);
        });
    }

    return results;
}

// Allow running directly for testing
// Check if this file is being run directly using import.meta.url
import { fileURLToPath } from 'url';
import path from 'path';

const __filename = fileURLToPath(import.meta.url);
const entryFile = process.argv[1];

if (entryFile === __filename) {
    const exampleInput: GiftBoxInput = {
        occasion: "birthday",
        relationship: "friend",
        preferences: ["chocolate", "tech"],
        budget_min: 50,
        budget_max: 100,
        tone: "fun"
    };

    console.log("Running example search with input:", exampleInput);
    searchGiftBoxItems(exampleInput).catch(console.error);
}
