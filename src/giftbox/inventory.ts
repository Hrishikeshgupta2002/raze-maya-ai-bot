/**
 * Inventory Management System
 * Handles item storage, retrieval, and filtering using Supabase with vector embeddings
 * Expert-level implementation with optimized vector similarity search
 */

import { InventoryItem, NormalizedIntent } from "./types.js";
import { getSupabaseClient, SelectedProductMetadata, ProductEmbedding } from "./supabase.js";

// Cache for inventory items
let INVENTORY_CACHE: InventoryItem[] | null = null;
let INVENTORY_CACHE_TIMESTAMP: number = 0;
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes cache

/**
 * Map database product metadata to InventoryItem format
 */
function mapProductToInventoryItem(
  product: SelectedProductMetadata,
  embedding?: number[]
): InventoryItem | null {
  // Extract price from JSONB
  let price = 0;
  if (product.price) {
    if (typeof product.price === 'object' && 'value' in product.price) {
      price = product.price.value || 0;
    } else if (typeof product.price === 'number') {
      price = product.price;
    } else if (typeof product.price === 'string') {
      // Try to parse string price
      const parsed = parseFloat(product.price);
      if (!isNaN(parsed)) {
        price = parsed;
      }
    }
  }
  
  // If still no price, try price_range field
  if (price === 0 && product.price_range) {
    const rangeMatch = product.price_range.match(/\$?(\d+\.?\d*)/);
    if (rangeMatch) {
      price = parseFloat(rangeMatch[1]);
    }
  }

  // Extract tags from JSONB array
  const tags: string[] = Array.isArray(product.tags) ? product.tags : [];
  
  // Extract image URL (prefer image_url, fallback to first image in images array)
  let imageUrl: string | undefined = product.image_url || undefined;
  if (!imageUrl && Array.isArray(product.images) && product.images.length > 0) {
    imageUrl = product.images[0]?.url;
  }

  // Build tone tags from various fields
  const toneTags: string[] = [];
  if (product.style) toneTags.push(product.style.toLowerCase());
  if (product.occasion) toneTags.push(product.occasion.toLowerCase());
  if (product.segments && Array.isArray(product.segments)) {
    toneTags.push(...product.segments.map(s => s.toLowerCase()));
  }

  // Build dietary tags from description and features
  const dietaryTags: string[] = [];
  const descriptionLower = (product.description || '').toLowerCase();
  const featuresLower = (product.features || '').toLowerCase();
  
  if (descriptionLower.includes('vegan') || featuresLower.includes('vegan')) {
    dietaryTags.push('vegan');
  }
  if (descriptionLower.includes('nut-free') || featuresLower.includes('nut-free')) {
    dietaryTags.push('nut-free');
  }
  if (descriptionLower.includes('fragrance-free') || featuresLower.includes('fragrance-free')) {
    dietaryTags.push('fragrance-free');
    }
  if (descriptionLower.includes('vegetarian') || featuresLower.includes('vegetarian')) {
    dietaryTags.push('vegetarian');
}

  // Determine category from product_category or super_category
  const category = product.product_category || product.super_category || 'general';

  // Use quantity for inventory_count if available
  let inventoryCount = 0;
  if (product.quantity) {
    if (typeof product.quantity === 'object' && 'value' in product.quantity) {
      inventoryCount = product.quantity.value || 0;
    } else if (typeof product.quantity === 'number') {
      inventoryCount = product.quantity;
    }
  }
  // Default to 1 if no quantity specified (assume available)
  if (inventoryCount === 0) inventoryCount = 1;

  // Validate required fields
  if (!product.id || !product.product_name) {
    return null;
      }
  
  // If price is 0, set a default minimum price (items without price won't be included in budget filtering)
  if (price <= 0) {
    price = 0.01; // Set minimal price to allow item to be included
  }

  return {
    id: product.id,
    name: product.product_name,
    description: product.description || '',
    price: price,
    category: category,
    tags: tags,
    inventory_count: inventoryCount,
    tone_tags: toneTags,
    dietary_tags: dietaryTags,
    embedding: embedding,
    image_url: imageUrl,
    brand: product.brand || undefined,
  };
}

/**
 * Load inventory from Supabase database
 */
async function loadInventoryFromSupabase(): Promise<InventoryItem[]> {
  try {
    const supabase = getSupabaseClient();

    // Fetch all products with their embeddings
    // Join selected_product_metadata with product_embeddings
    // Use 'active', 'synced', or 'pending' status - products should be available to be included
    const { data: products, error: productsError } = await supabase
      .from('selected_product_metadata')
      .select('*')
      .in('status', ['active', 'synced', 'pending']) // Get active, synced, or pending products
      .limit(10000); // Adjust limit as needed

    if (productsError) {
      console.error('Error loading products from Supabase:', productsError);
      throw productsError;
    }

    if (!products || products.length === 0) {
      console.warn('No products found in Supabase database with status active/synced/pending');
      return [];
    }
    
    console.log(`Found ${products.length} products to load`);
    
    // Note: Embeddings are stored in product_embeddings table
    // We don't load them here to keep memory usage low
    // Embeddings will be loaded on-demand during vector similarity search via the match_products function

    // Map products to inventory items
    const items: InventoryItem[] = [];
    let skippedCount = 0;
    for (const product of products) {
      // Embeddings will be loaded on-demand during vector search
      const item = mapProductToInventoryItem(product as SelectedProductMetadata, undefined);
      if (item) {
        items.push(item);
      } else {
        skippedCount++;
      }
    }
    
    console.log(`Loaded ${items.length} items from Supabase inventory (skipped ${skippedCount} invalid items)`);
    return items;
  } catch (error) {
    console.error('Error loading inventory from Supabase:', error);
    console.warn('Falling back to empty inventory');
    return [];
  }
}

/**
 * Get all items from inventory (loaded from Supabase)
 */
export async function getInventoryItems(): Promise<InventoryItem[]> {
  const now = Date.now();
  
  // Return cached items if still valid
  if (INVENTORY_CACHE && (now - INVENTORY_CACHE_TIMESTAMP) < CACHE_TTL) {
    return [...INVENTORY_CACHE];
  }

  // Load fresh from database
  INVENTORY_CACHE = await loadInventoryFromSupabase();
  INVENTORY_CACHE_TIMESTAMP = now;
  
  return [...INVENTORY_CACHE];
}

/**
 * Get all items from inventory (synchronous wrapper - uses cached data)
 */
export function getAllItems(): InventoryItem[] {
  if (INVENTORY_CACHE === null) {
    // If cache is null, trigger async load but return empty array
    // In production, you'd want to handle this differently
    loadInventoryFromSupabase().then(items => {
      INVENTORY_CACHE = items;
      INVENTORY_CACHE_TIMESTAMP = Date.now();
    }).catch(console.error);
    return [];
  }
  return [...INVENTORY_CACHE];
}

/**
 * Reload inventory from Supabase (useful for updates)
 */
export async function reloadInventory(): Promise<void> {
  INVENTORY_CACHE = null;
  INVENTORY_CACHE_TIMESTAMP = 0;
  await getInventoryItems();
}

/**
 * Calculate cosine similarity between two vectors
 */
function cosineSimilarity(vecA: number[], vecB: number[]): number {
  if (vecA.length !== vecB.length) {
    throw new Error('Vectors must have the same length');
  }

  let dotProduct = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < vecA.length; i++) {
    dotProduct += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }

  const denominator = Math.sqrt(normA) * Math.sqrt(normB);
  if (denominator === 0) return 0;

  return dotProduct / denominator;
}

/**
 * Generate query embedding from normalized intent
 * This creates a semantic representation of the user's intent
 * In production, you'd use an embedding model to generate this
 */
function generateQueryEmbedding(intent: NormalizedIntent): number[] | null {
  // For now, we'll use vector search directly in Supabase
  // This function is a placeholder - actual implementation would use
  // an embedding model to convert the intent to a 768-dim vector
  return null;
}

/**
 * Vector similarity search using Supabase pgvector
 */
async function vectorSimilaritySearch(
  queryEmbedding: number[],
  limit: number = 50,
  threshold: number = 0.5
): Promise<InventoryItem[]> {
  try {
    const supabase = getSupabaseClient();

    // Use Supabase's vector similarity search
    // Note: This requires the pgvector extension and proper indexing
    const { data, error } = await supabase.rpc('match_products', {
      query_embedding: queryEmbedding,
      match_threshold: threshold,
      match_count: limit,
    });

    if (error) {
      console.error('Vector similarity search error:', error);
      // Fallback to regular search
      return [];
    }

    if (!data || data.length === 0) {
      return [];
    }

    // Fetch full product metadata for matched items
    const metadataIds = data.map((item: any) => item.metadata_id || item.id);
    const { data: products, error: productsError } = await supabase
      .from('selected_product_metadata')
      .select('*')
      .in('id', metadataIds)
      .in('status', ['active', 'synced', 'pending']); // Get active, synced, or pending products

    if (productsError || !products) {
      console.error('Error fetching product metadata:', productsError);
      return [];
    }

    // Map to inventory items with similarity scores
    const items: InventoryItem[] = [];
    for (const product of products) {
      // Find corresponding similarity score from search results
      const searchResult = data.find((r: any) => 
        (r.metadata_id || r.id) === product.id
      );
      
      // Note: Embedding not needed in memory, it's stored in DB
      // We use the similarity score for ranking
      const item = mapProductToInventoryItem(
        product as SelectedProductMetadata,
        undefined
      );
      if (item) {
        // Store similarity score for ranking (if available)
        if (searchResult?.similarity !== undefined) {
          (item as any).vector_similarity = searchResult.similarity;
        }
        items.push(item);
      }
    }
    
    // Sort by similarity score (highest first) to prioritize best matches
    items.sort((a, b) => {
      const simA = (a as any).vector_similarity || 0;
      const simB = (b as any).vector_similarity || 0;
      return simB - simA;
    });

    return items;
  } catch (error) {
    console.error('Error in vector similarity search:', error);
    return [];
  }
}

/**
 * Get items by category/tag match
 */
export function getItemsByCategoryTag(
  items: InventoryItem[],
  category?: string,
  tags?: string[]
): InventoryItem[] {
  return items.filter(item => {
    if (category && item.category !== category) return false;
    if (tags && tags.length > 0) {
      const hasMatchingTag = tags.some(tag => 
        item.tags.some(itemTag => 
          itemTag.toLowerCase().includes(tag.toLowerCase()) ||
          tag.toLowerCase().includes(itemTag.toLowerCase())
        )
      );
      if (!hasMatchingTag) return false;
    }
    return true;
  });
}

/**
 * Filter items by hard constraints
 */
export function applyHardFilters(
  items: InventoryItem[],
  budgetMax: number,
  constraints: string[],
  tone?: string
): InventoryItem[] {
  return items.filter(item => {
    // Budget filter
    if (item.price > budgetMax) return false;
    
    // Inventory filter
    if (item.inventory_count === 0) return false;
    
    // Constraint filters
    for (const constraint of constraints) {
      const constraintLower = constraint.toLowerCase();
      
      // Dietary constraints
      if (constraintLower.includes("vegan") && !item.dietary_tags.includes("vegan")) {
        return false;
      }
      if (constraintLower.includes("no nuts") || constraintLower.includes("nut-free")) {
        if (!item.dietary_tags.includes("nut-free") && 
            item.tags.some(t => t.toLowerCase().includes("nut"))) {
          return false;
        }
      }
      if (constraintLower.includes("no perfume") || constraintLower.includes("fragrance-free")) {
        if (!item.dietary_tags.includes("fragrance-free") && 
            (item.tags.some(t => t.toLowerCase().includes("scented")) ||
             item.tags.some(t => t.toLowerCase().includes("perfume")))) {
          return false;
        }
      }
    }
    
    // Optional tone filter (soft filter)
    if (tone && !item.tone_tags.some(t => t.toLowerCase() === tone.toLowerCase())) {
      // Soft filter - don't exclude, but lower priority
    }
    
    return true;
  });
}

/**
 * Calculate embedding similarity using actual vector embeddings
 */
export function calculateSimilarity(
  item: InventoryItem,
  intent: NormalizedIntent,
  intentEmbedding?: number[]
): number {
  // If we have embeddings, use cosine similarity
  if (item.embedding && intentEmbedding) {
    try {
      return cosineSimilarity(item.embedding, intentEmbedding);
    } catch (error) {
      console.warn(`Error calculating vector similarity for item ${item.id}:`, error);
    }
  }

  // Fallback to tag-based similarity if embeddings not available
  let score = 0;
  let maxScore = 0;
  
  // Preference match
  const preferenceMatches = intent.preference_tags.filter(pref =>
    item.tags.some(tag => 
      tag.toLowerCase().includes(pref.toLowerCase()) ||
      pref.toLowerCase().includes(tag.toLowerCase())
    )
  ).length;
  score += preferenceMatches * 0.3;
  maxScore += intent.preference_tags.length * 0.3;
  
  // Occasion match (through tone)
  const occasionToneMatch = intent.tone_tags.some(tone =>
    item.tone_tags.some(itemTone => 
      itemTone.toLowerCase() === tone.toLowerCase()
    )
  ) ? 0.2 : 0;
  score += occasionToneMatch;
  maxScore += 0.2;
  
  // Category relevance
  const categoryRelevance = 0.1;
  score += categoryRelevance;
  maxScore += categoryRelevance;
  
  // Normalize to 0-1
  return maxScore > 0 ? Math.min(score / maxScore, 1) : 0;
}

/**
 * Retrieve candidate items using multiple strategies including vector search
 */
export async function retrieveCandidateItems(
  intent: NormalizedIntent,
  allItems: InventoryItem[],
  intentEmbedding?: number[]
): Promise<InventoryItem[]> {
  const candidates: InventoryItem[] = [];
  const seenIds = new Set<string>();
  
  // Strategy 1: Vector similarity search (if embedding available)
  // Note: embeddinggemma produces 768-dimensional vectors
  if (intentEmbedding && Array.isArray(intentEmbedding) && intentEmbedding.length > 0) {
    try {
      // Use vector search with lower threshold to get more results
      const vectorMatches = await vectorSimilaritySearch(intentEmbedding, 30, 0.2);
      console.log(`   Vector search found ${vectorMatches.length} similar products`);
      vectorMatches.forEach(item => {
        if (!seenIds.has(item.id)) {
          candidates.push(item);
          seenIds.add(item.id);
        }
      });
    } catch (error) {
      console.warn('Vector search failed, falling back to other strategies:', error);
    }
  } else {
    console.log('   No query embedding available, skipping vector search');
  }
  
  // Strategy 2: Category/tag match
  const categoryMatches = getItemsByCategoryTag(
    allItems,
    undefined,
    intent.preference_tags
  );
  categoryMatches.forEach(item => {
    if (!seenIds.has(item.id)) {
      candidates.push(item);
      seenIds.add(item.id);
    }
  });
  
  // Strategy 3: Preference match
  intent.preference_tags.forEach(pref => {
    const matches = allItems.filter(item =>
      item.tags.some(tag => 
        tag.toLowerCase().includes(pref.toLowerCase()) ||
        pref.toLowerCase().includes(tag.toLowerCase())
      )
    );
    matches.forEach(item => {
      if (!seenIds.has(item.id)) {
        candidates.push(item);
        seenIds.add(item.id);
      }
    });
  });
  
  // Strategy 4: Embedding similarity (using actual embeddings if available)
  const similarityScores = allItems
    .map(item => ({
      item,
      similarity: calculateSimilarity(item, intent, intentEmbedding)
    }))
    .filter(({ similarity }) => similarity > 0.1)
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, 20);
  
  similarityScores.forEach(({ item }) => {
    if (!seenIds.has(item.id)) {
      candidates.push(item);
      seenIds.add(item.id);
    }
  });
  
  // Return top 30-50 items
  return candidates.slice(0, 50);
}
