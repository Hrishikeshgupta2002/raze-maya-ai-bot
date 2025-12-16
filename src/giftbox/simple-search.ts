/**
 * Simple Search - Query Optimized Approach
 * Takes natural language input, converts to optimized query, generates embedding, does vector search
 * No JSON passing between tools - just simple text
 */

import { model } from "../model.js";
import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import { getInventoryItems } from "./inventory.js";
import { getSupabaseClient } from "./supabase.js";
import { OLLAMA_CONFIG, ENV_VARS, VECTOR_SEARCH_CONFIG } from "../constants.js";

/**
 * Generate embedding from text using Ollama
 */
async function generateEmbedding(text: string): Promise<number[] | null> {
    try {
        const ollamaUrl = process.env[ENV_VARS.OLLAMA_URL] || OLLAMA_CONFIG.DEFAULT_URL;
        const response = await fetch(`${ollamaUrl}/api/embeddings`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                model: OLLAMA_CONFIG.EMBEDDING_MODEL,
                prompt: text,
            })
        });

        if (!response.ok) {
            console.error(`Embedding API error: ${response.status}`);
            return null;
        }

        const data = await response.json();
        return data.embedding || null;
    } catch (error) {
        console.error('Error generating embedding:', error);
        return null;
    }
}

/**
 * Use LLM to convert user request into an optimized search query
 */
async function optimizeQuery(userRequest: string): Promise<string> {
    console.log("📝 Optimizing query with LLM...");

    try {
        const response = await model.invoke([
            new SystemMessage(`You are a search query optimizer for a gift shop.
Convert the user's gift request into an optimized search query.

OUTPUT FORMAT:
Return ONLY a comma-separated list of keywords/phrases for searching gift items.
Include: occasion, recipient type, preferences, product categories, themes, price range.

Example input: "I want a birthday gift for my mom, budget $50-100, she likes candles and skincare"
Example output: birthday gift, mother, mom gift, candles, scented candles, skincare, beauty products, self-care, relaxation, $50-100, luxury, premium

DO NOT include any explanation, just the comma-separated keywords.`),
            new HumanMessage(userRequest)
        ]);

        const query = typeof response.content === 'string' ? response.content.trim() : '';
        console.log("   Optimized query:", query);
        return query;
    } catch (error) {
        console.error("Error optimizing query:", error);
        // Fallback: use the original request
        return userRequest;
    }
}

/**
 * Perform vector search using Supabase
 */
async function vectorSearch(embedding: number[], limit: number = 30): Promise<any[]> {
    console.log("🔍 Performing vector search...");

    try {
        const supabase = getSupabaseClient();

        // Use the match_products RPC function (same as in inventory.ts)
        const { data, error } = await supabase.rpc('match_products', {
            query_embedding: embedding,
            match_threshold: VECTOR_SEARCH_CONFIG.DEFAULT_MATCH_THRESHOLD,
            match_count: limit
        });

        if (error) {
            console.error("Vector search error:", error);
            return [];
        }

        if (!data || data.length === 0) {
            console.log("   No vector matches found");
            return [];
        }

        console.log(`   Found ${data.length} vector matches`);

        // Fetch full product metadata for matched items
        const metadataIds = data.map((item: any) => item.metadata_id || item.id);
        const { data: products, error: productsError } = await supabase
            .from('selected_product_metadata')
            .select('*')
            .in('id', metadataIds)
            .in('status', ['active', 'synced', 'pending']);

        if (productsError || !products) {
            console.error("Error fetching product metadata:", productsError);
            return [];
        }

        // Map to items with similarity scores and SKU IDs
        return products.map((product: any) => {
            const searchResult = data.find((r: any) => (r.metadata_id || r.id) === product.id);
            return {
                id: product.id,
                sku_id: product.sku_id || null,
                name: product.product_name,
                description: product.description,
                price: product.price?.value || 0,
                category: product.product_category || product.super_category,
                tags: product.tags || [],
                similarity: searchResult?.similarity || 0,
                exists_in_db: true // All results from database search exist in DB
            };
        }).sort((a: any, b: any) => b.similarity - a.similarity);

    } catch (error) {
        console.error("Vector search failed:", error);
        return [];
    }
}

/**
 * Simple search function - the main entry point
 * Takes user request, returns matching items
 * ALWAYS searches the database first before returning any results
 */
export async function simpleSearch(userRequest: string): Promise<any[]> {
    console.log("\n============================================================");
    console.log("🎁 Simple Gift Search - Database Search First");
    console.log("============================================================");
    console.log("User request:", userRequest);
    console.log("");

    // ALWAYS search database first - Step 1: Optimize query using LLM
    console.log("🔍 Step 1: Optimizing query for database search...");
    const optimizedQuery = await optimizeQuery(userRequest);

    if (!optimizedQuery) {
        console.log("❌ Failed to optimize query, falling back to original");
    }

    // Step 2: Generate embedding from optimized query
    console.log("\n📊 Step 2: Generating embedding for database search...");
    const embedding = await generateEmbedding(optimizedQuery || userRequest);

    if (!embedding) {
        console.log("❌ Failed to generate embedding");
        // Even if embedding fails, try direct database search by text
        console.log("🔄 Attempting direct database text search as fallback...");
        const supabase = getSupabaseClient();
        const searchText = (optimizedQuery || userRequest).toLowerCase();
        // Search in both product_name and description fields
        const { data: textSearchResults, error } = await supabase
            .from('selected_product_metadata')
            .select('*')
            .or(`product_name.ilike.%${searchText}%,description.ilike.%${searchText}%`)
            .in('status', ['active', 'synced', 'pending'])
            .limit(30);
        
        if (!error && textSearchResults && textSearchResults.length > 0) {
            console.log(`✅ Found ${textSearchResults.length} items via text search`);
            return textSearchResults.map((product: any) => ({
                id: product.id,
                sku_id: product.sku_id || null,
                name: product.product_name,
                description: product.description,
                price: product.price?.value || 0,
                category: product.product_category || product.super_category,
                tags: product.tags || [],
                similarity: 0.5, // Default similarity for text search
                exists_in_db: true
            }));
        }
        
        // Final fallback: return empty array (no results without database search)
        console.log("❌ No database search possible - returning empty results");
        return [];
    }
    console.log("   Embedding generated (length:", embedding.length, ")");

    // Step 3: ALWAYS perform database vector search
    console.log("\n🔍 Step 3: Performing database vector search...");
    const results = await vectorSearch(embedding);
    
    // Log results with clear messaging (SKU IDs not shown to users, but included in data)
    if (results.length > 0) {
        console.log(`\n✅ Found ${results.length} matching items from database`);
        console.log("\nTop 5 results:");
        results.slice(0, 5).forEach((item, i) => {
            console.log(`   ${i + 1}. ${item.name} ($${item.price}) - Similarity: ${item.similarity?.toFixed(3) || 'N/A'}`);
        });
        console.log("   (SKU IDs are included in the data but not displayed to users)");
    } else {
        console.log(`\n⚠️  Database search completed: No products found matching "${userRequest}"`);
        console.log("   The database was searched but no matching items exist in our inventory.");
        console.log("   All returned items would have exists_in_db: false");
    }

    console.log("\n============================================================\n");
    return results;
}

/**
 * Parse budget from text
 */
export function parseBudget(text: string): { min: number, max: number } | null {
    // Match patterns like "$50-100", "50 to 100", "$50-$100", etc.
    const match = text.match(/\$?(\d+)\s*[-to]+\s*\$?(\d+)/i);
    if (match) {
        return { min: parseFloat(match[1]), max: parseFloat(match[2]) };
    }
    return null;
}

// CLI test
if (process.argv[1]?.includes('simple-search')) {
    const testRequest = process.argv[2] || "birthday gift for my friend, budget $50-100, likes chocolate and candles";
    simpleSearch(testRequest).catch(console.error);
}
