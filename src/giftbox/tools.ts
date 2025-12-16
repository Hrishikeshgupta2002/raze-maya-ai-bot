/**
 * Gift Box Curation Tools
 * Expert-level tools implementing the 9-step gift box curation workflow
 */

import { tool } from "langchain";
import { z } from "zod";
import { normalizeInput } from "./normalization.js";
import { getInventoryItems, retrieveCandidateItems, applyHardFilters } from "./inventory.js";
import { generateIntentEmbedding } from "./embeddings.js";
import {
  constructHeroComplementsBox,
  constructBalancedMidRangeBox,
  constructPremiumMinimalistBox
} from "./box-construction.js";
import { validateBoxes } from "./validation.js";
import { scoreAndRankBoxes } from "./scoring.js";
import { GiftBoxInput, NormalizedIntent, GiftBox, InventoryItem } from "./types.js";
import { searchGiftBoxItems } from "./search-workflow.js";
import { simpleSearch } from "./simple-search.js";
import { getSupabaseClient } from "./supabase.js";

/**
 * Safely parse JSON input that might be a string or already an object
 * Handles malformed JSON gracefully
 */
export function safeJsonParse<T>(input: string | T, context: string): T {
  // If already an object, return as-is
  if (typeof input !== 'string') {
    return input as T;
  }

  // Handle empty or whitespace-only strings
  const trimmed = input.trim();
  if (!trimmed) {
    throw new Error(`Empty input in ${context}`);
  }

  // CRITICAL: Detect LLM truncation patterns BEFORE attempting to parse
  // LLMs sometimes abbreviate JSON with "..." which creates invalid JSON
  const truncationPatterns = [
    /\.\.\./,           // Ellipsis
    /\.\.\.\s*["}\]]/,  // Ellipsis before closing chars
    /-\.\.\./,         // Dash followed by ellipsis
    /"\s*\.\.\.\s*"/,  // Ellipsis inside quotes
  ];

  const hasTruncation = truncationPatterns.some(pattern => pattern.test(trimmed));
  if (hasTruncation) {
    console.error(`⚠️ DETECTED LLM TRUNCATION in ${context}!`);
    console.error(`The LLM appears to have abbreviated the JSON with "..." instead of sending the complete data.`);
    console.error(`Input length: ${trimmed.length}, Preview: ${trimmed.substring(0, 200)}`);

    // Try to recover by removing truncation patterns and closing brackets
    let recovered = trimmed
      .replace(/-\.\.\./g, '')           // Remove -...
      .replace(/\.\.\./g, '')             // Remove ...
      .replace(/,\s*([}\]])/g, '$1')      // Remove trailing commas
      .replace(/"\s*([}\]])/g, '"$1');    // Ensure quotes are closed

    // Use fixTruncatedJson to close any open brackets
    recovered = fixTruncatedJson(recovered);

    try {
      const parsed = JSON.parse(recovered);
      console.log(`✅ Successfully recovered truncated JSON in ${context}`);
      return parsed as T;
    } catch (e) {
      throw new Error(`LLM TRUNCATION ERROR in ${context}: The AI model abbreviated the JSON data with "..." instead of sending complete data. This is a known issue with large JSON payloads. Input length: ${trimmed.length}, Preview: ${trimmed.substring(0, 100)}...`);
    }
  }

  // Try to parse as JSON string
  try {
    const parsed = JSON.parse(trimmed);
    return parsed as T;
  } catch (error) {
    // If parsing fails, try several recovery strategies

    // Strategy 1: Try to extract JSON from the string (might have extra text)
    const jsonMatch = trimmed.match(/\{[\s\S]*\}|\[[\s\S]*\]/);
    if (jsonMatch) {
      try {
        return JSON.parse(jsonMatch[0]) as T;
      } catch (e) {
        // Strategy 2: Try to fix common JSON issues using stack-based repair
        let fixed = jsonMatch[0];
        fixed = fixTruncatedJson(fixed);

        try {
          return JSON.parse(fixed) as T;
        } catch (e2) {
          // Still failed, continue to next strategy
        }
      }
    }

    // Log the problematic input for debugging
    console.error(`Failed to parse JSON in ${context}. Input length: ${trimmed.length}`);
    console.error(`First 500 chars:`, trimmed.substring(0, 500));
    console.error(`Last 200 chars:`, trimmed.substring(Math.max(0, trimmed.length - 200)));

    // Try to fix common truncation issues
    let recoveryAttempt = trimmed;
    recoveryAttempt = fixTruncatedJson(recoveryAttempt);

    // Try parsing the recovered JSON
    try {
      return JSON.parse(recoveryAttempt) as T;
    } catch (recoveryError) {
      // Recovery failed, continue to final error
      console.error(`Recovery attempt also failed:`, recoveryError);
    }

    // Try one more time with the original input in case it's a display issue
    try {
      return JSON.parse(input) as T;
    } catch (finalError) {
      throw new Error(`Invalid JSON in ${context}: ${error instanceof Error ? error.message : String(error)}. Input length: ${trimmed.length}, Preview: ${trimmed.substring(0, 200)}`);
    }
  }
}

/**
 * Helper function to fix truncated JSON patterns using stack-based repair
 */
function fixTruncatedJson(str: string): string {
  // Pre-processing: Fix common truncation patterns that regex handles well
  let processed = str;

  // Fix "text-..." patterns where quote might be missing before structural chars
  // Pattern: "text-..." followed by } or ] or ,
  processed = processed.replace(/"([^"]*?)-\.\.\."?([}\],])/g, '"$1"$2');

  // Pattern: "text-..." at end of string
  processed = processed.replace(/"([^"]*?)-\.\.\."?$/g, '"$1"');

  // Pattern: "text-... (no closing quote, no ellipsis) at end or before structural
  processed = processed.replace(/"([^"]*?)-([}\],])/g, '"$1"$2');
  processed = processed.replace(/"([^"]*?)-$/g, '"$1"');

  // Remove standalone ellipsis
  processed = processed.replace(/\.\.\./g, '');

  // Fix truncated numbers
  processed = processed.replace(/(\d+)-+\.*/g, '$1');

  // Stack-based repair
  let result = "";
  let inString = false;
  let isEscaped = false;
  const stack: string[] = []; // Stack of '{' or '['

  for (let i = 0; i < processed.length; i++) {
    const char = processed[i];

    if (inString) {
      if (isEscaped) {
        isEscaped = false;
        result += char;
      } else if (char === '\\') {
        isEscaped = true;
        result += char;
      } else if (char === '"') {
        inString = false;
        result += char;
      } else {
        result += char;
      }
    } else {
      // Not in string
      if (char === '"') {
        inString = true;
        result += char;
      } else if (char === '{') {
        stack.push('{');
        result += char;
      } else if (char === '[') {
        stack.push('[');
        result += char;
      } else if (char === '}') {
        // If we see '}', we expect '{' on stack
        if (stack.length > 0) {
          const last = stack[stack.length - 1];
          if (last === '{') {
            stack.pop();
            result += char;
          } else if (last === '[') {
            // Mismatch! We have [ but found }. 
            // Assume the array was meant to be closed.
            stack.pop(); // Pop [
            result += ']'; // Insert ]

            // Now re-process this } against the new top of stack
            if (stack.length > 0 && stack[stack.length - 1] === '{') {
              stack.pop(); // Pop {
              result += '}'; // Append the original }
            } else {
              result += '}';
            }
          }
        } else {
          result += char;
        }
      } else if (char === ']') {
        if (stack.length > 0) {
          const last = stack[stack.length - 1];
          if (last === '[') {
            stack.pop();
            result += char;
          } else if (last === '{') {
            // Mismatch! We have { but found ].
            // Close object then array?
            stack.pop();
            result += '}';
            // Check next
            if (stack.length > 0 && stack[stack.length - 1] === '[') {
              stack.pop();
              result += ']';
            } else {
              result += ']';
            }
          }
        } else {
          result += char;
        }
      } else {
        result += char;
      }
    }
  }

  // Post-processing: Close any remaining open structures
  if (inString) {
    result += '"';
  }

  while (stack.length > 0) {
    const last = stack.pop();
    if (last === '{') {
      // Check for trailing comma inside object
      if (result.trim().endsWith(',')) {
        result = result.trim().slice(0, -1);
      }
      result += '}';
    } else if (last === '[') {
      // Check for trailing comma inside array
      if (result.trim().endsWith(',')) {
        result = result.trim().slice(0, -1);
      }
      result += ']';
    }
  }

  // Final cleanup of trailing commas before closing brackets
  result = result.replace(/,\s*([}\]])/g, '$1');

  // FIX: Remove keys without values in objects (dangling keys)
  // e.g. {"min":50, "extra"} -> {"min":50}
  // This handles cases where a key was started but the value was truncated
  result = result.replace(/,\s*"[^"]+"\s*\}/g, '}');
  result = result.replace(/\{\s*"[^"]+"\s*\}/g, '{}');

  return result;
}

/**
 * Tool 1: Extract Input Understanding
 * Extracts user requirements from conversation
 */
export const extractGiftBoxInput = tool(
  async (input: {
    occasion?: string;
    relationship?: string;
    budget_min?: number | string;
    budget_max?: number | string;
    preferences?: string[];
    tone?: string;
    constraints?: string[];
  }) => {
    console.log("--- Extracting Gift Box Input ---");

    try {
      // The input should already be structured, but we validate and clean it
      const giftInput: GiftBoxInput = {
        occasion: input.occasion,
        relationship: input.relationship,
        budget_min: input.budget_min ? parseFloat(String(input.budget_min)) : undefined,
        budget_max: input.budget_max ? parseFloat(String(input.budget_max)) : undefined,
        preferences: input.preferences || [],
        tone: input.tone,
        constraints: input.constraints || [],
      };

      return JSON.stringify({
        success: true,
        input: giftInput,
        message: "Input extracted successfully"
      });
    } catch (error) {
      console.error("Error extracting input:", error);
      return JSON.stringify({
        success: false,
        error: error instanceof Error ? error.message : "Unknown error"
      });
    }
  },
  {
    name: "extract_gift_box_input",
    description: "Extracts gift box requirements from user input: occasion, relationship, budget range, preferences, tone, and constraints.",
    schema: z.object({
      occasion: z.string().optional().describe("The occasion for the gift (e.g., birthday, anniversary, wedding)"),
      relationship: z.string().optional().describe("Relationship to recipient (e.g., spouse, friend, colleague)"),
      budget_min: z.union([z.number(), z.string()]).optional().describe("Minimum budget in dollars"),
      budget_max: z.union([z.number(), z.string()]).optional().describe("Maximum budget in dollars"),
      preferences: z.array(z.string()).optional().describe("Item preferences (e.g., chocolate, candles, skincare, tech)"),
      tone: z.string().optional().describe("Desired tone (e.g., luxury, cute, corporate, romantic)"),
      constraints: z.array(z.string()).optional().describe("Constraints (e.g., no nuts, vegan, no perfume)"),
    }),
  }
);

/**
 * Tool 2: Normalize Query
 * Converts input to canonical tags and structured intent
 */
export const normalizeGiftBoxQuery = tool(
  async (input: {
    occasion?: string;
    relationship?: string;
    budget_min?: number | string;
    budget_max?: number | string;
    preferences?: string[];
    tone?: string;
    constraints?: string[];
  }) => {
    console.log("--- Normalizing Gift Box Query ---");

    try {
      const giftInput: GiftBoxInput = {
        occasion: input.occasion,
        relationship: input.relationship,
        budget_min: input.budget_min ? parseFloat(String(input.budget_min)) : undefined,
        budget_max: input.budget_max ? parseFloat(String(input.budget_max)) : undefined,
        preferences: input.preferences || [],
        tone: input.tone,
        constraints: input.constraints || [],
      };

      const normalizedIntent = normalizeInput(giftInput);

      return JSON.stringify({
        success: true,
        normalized_intent: normalizedIntent,
        message: "Query normalized successfully"
      });
    } catch (error) {
      console.error("Error normalizing query:", error);
      return JSON.stringify({
        success: false,
        error: error instanceof Error ? error.message : "Unknown error"
      });
    }
  },
  {
    name: "normalize_gift_box_query",
    description: "Normalizes user input to canonical tags and creates a structured intent object.",
    schema: z.object({
      occasion: z.string().optional(),
      relationship: z.string().optional(),
      budget_min: z.union([z.number(), z.string()]).optional(),
      budget_max: z.union([z.number(), z.string()]).optional(),
      preferences: z.array(z.string()).optional(),
      tone: z.string().optional(),
      constraints: z.array(z.string()).optional(),
    }),
  }
);

/**
 * Tool 3: Retrieve Items
 * Fetches candidate items from inventory
 */
export const retrieveGiftBoxItems = tool(
  async (input: { normalized_intent: string }) => {
    console.log("--- Retrieving Gift Box Items ---");

    try {
      // Log the raw input for debugging
      console.log("Raw normalized_intent input type:", typeof input.normalized_intent);
      console.log("Raw normalized_intent input length:", typeof input.normalized_intent === 'string' ? input.normalized_intent.length : 'N/A');

      // Parse the input - it might be the full response from normalize_gift_box_query
      // or just the normalized_intent object
      let parsed: any;
      try {
        parsed = safeJsonParse<any>(input.normalized_intent, "normalized_intent");
      } catch (parseError) {
        // If parsing fails, try to extract just the normalized_intent part
        // Sometimes the AI might pass the full response object
        console.error("Initial parse failed, trying alternative parsing:", parseError);

        // Try to extract the normalized_intent from a potential full response
        const trimmed = typeof input.normalized_intent === 'string' ? input.normalized_intent.trim() : String(input.normalized_intent);

        // Look for the normalized_intent field in the string
        const normalizedIntentMatch = trimmed.match(/"normalized_intent"\s*:\s*(\{[\s\S]*\})/);
        if (normalizedIntentMatch && normalizedIntentMatch[1]) {
          try {
            parsed = { normalized_intent: JSON.parse(normalizedIntentMatch[1]) };
          } catch (e) {
            // If that fails, try to complete the JSON
            let jsonStr = normalizedIntentMatch[1];
            // Try to close incomplete JSON
            if (!jsonStr.endsWith('}')) {
              const openBraces = (jsonStr.match(/\{/g) || []).length;
              let closeBraces = (jsonStr.match(/\}/g) || []).length;
              while (openBraces > closeBraces) {
                jsonStr += '}';
                closeBraces++;
              }
            }
            try {
              parsed = { normalized_intent: JSON.parse(jsonStr) };
            } catch (e2) {
              throw new Error(`Could not parse normalized_intent even after recovery attempts: ${parseError instanceof Error ? parseError.message : String(parseError)}`);
            }
          }
        } else {
          throw parseError;
        }
      }

      // If it's the full response object with normalized_intent field, extract it
      let normalizedIntent: NormalizedIntent;
      if (parsed && typeof parsed === 'object' && 'normalized_intent' in parsed) {
        normalizedIntent = parsed.normalized_intent;
      } else if (parsed && typeof parsed === 'object' && 'budget_range' in parsed) {
        // It's already the normalized_intent object
        normalizedIntent = parsed as NormalizedIntent;
      } else {
        throw new Error("Could not extract normalized_intent from input");
      }

      // Validate the parsed object has required fields
      if (!normalizedIntent || typeof normalizedIntent !== 'object') {
        throw new Error("normalized_intent must be a valid object");
      }
      if (!normalizedIntent.budget_range || !normalizedIntent.preference_tags) {
        throw new Error("normalized_intent missing required fields (budget_range, preference_tags)");
      }

      // Load inventory from Supabase (async)
      const allItems = await getInventoryItems();

      // Generate intent embedding for vector search
      const intentEmbedding = await generateIntentEmbedding(normalizedIntent);

      // Retrieve candidate items (async with vector search)
      const candidateItems = await retrieveCandidateItems(normalizedIntent, allItems, intentEmbedding || undefined);

      return JSON.stringify({
        success: true,
        candidate_items: candidateItems,
        count: candidateItems.length,
        message: `Retrieved ${candidateItems.length} candidate items`
      });
    } catch (error) {
      console.error("Error retrieving items:", error);
      return JSON.stringify({
        success: false,
        error: error instanceof Error ? error.message : "Unknown error"
      });
    }
  },
  {
    name: "retrieve_gift_box_items",
    description: "Retrieves candidate items from inventory using category/tag matching, preference matching, and embedding similarity. Returns ~30-50 relevant items.",
    schema: z.object({
      normalized_intent: z.string().describe("COMPLETE JSON object of normalized intent. CRITICAL: NEVER use '...' or abbreviate. Send the ENTIRE object with all fields."),
    }),
  }
);

/**
 * Tool 4: Apply Hard Filters
 * Removes items that violate constraints
 */
export const applyGiftBoxFilters = tool(
  async (input: {
    candidate_items: string;
    normalized_intent: string;
  }) => {
    console.log("--- Applying Hard Filters ---");

    try {
      // Parse candidate_items - might be full response or just the array
      let candidateItemsParsed = safeJsonParse<any>(input.candidate_items, "candidate_items");
      let candidateItems: InventoryItem[];

      if (Array.isArray(candidateItemsParsed)) {
        candidateItems = candidateItemsParsed;
      } else if (candidateItemsParsed && typeof candidateItemsParsed === 'object' && 'candidate_items' in candidateItemsParsed) {
        candidateItems = candidateItemsParsed.candidate_items;
      } else {
        throw new Error("Could not extract candidate_items array from input");
      }

      // Parse normalized_intent - might be full response or just the object
      let normalizedIntentParsed = safeJsonParse<any>(input.normalized_intent, "normalized_intent");
      let normalizedIntent: NormalizedIntent;

      if (normalizedIntentParsed && typeof normalizedIntentParsed === 'object' && 'normalized_intent' in normalizedIntentParsed) {
        normalizedIntent = normalizedIntentParsed.normalized_intent;
      } else if (normalizedIntentParsed && typeof normalizedIntentParsed === 'object' && 'budget_range' in normalizedIntentParsed) {
        normalizedIntent = normalizedIntentParsed as NormalizedIntent;
      } else {
        throw new Error("Could not extract normalized_intent from input");
      }

      // Validate required fields
      if (!normalizedIntent.budget_range || !normalizedIntent.constraint_tags || !normalizedIntent.tone_tags) {
        throw new Error("normalized_intent missing required fields");
      }

      // Get tone (use first tone tag if available, otherwise undefined)
      const tone = normalizedIntent.tone_tags && normalizedIntent.tone_tags.length > 0
        ? normalizedIntent.tone_tags[0]
        : undefined;

      const eligibleItems = applyHardFilters(
        candidateItems,
        normalizedIntent.budget_range.max,
        normalizedIntent.constraint_tags || [],
        tone
      );

      return JSON.stringify({
        success: true,
        eligible_items: eligibleItems,
        count: eligibleItems.length,
        filtered_out: candidateItems.length - eligibleItems.length,
        message: `Filtered to ${eligibleItems.length} eligible items`
      });
    } catch (error) {
      console.error("Error applying filters:", error);
      return JSON.stringify({
        success: false,
        error: error instanceof Error ? error.message : "Unknown error"
      });
    }
  },
  {
    name: "apply_gift_box_filters",
    description: "Applies hard filters to remove items that exceed budget, have zero inventory, violate dietary/cultural constraints, or don't fit the tone.",
    schema: z.object({
      candidate_items: z.string().describe("COMPLETE JSON array of candidate items. CRITICAL: NEVER abbreviate with '...' or truncate. Send the ENTIRE array, no matter how long. Every bracket must be closed."),
      normalized_intent: z.string().describe("COMPLETE JSON object of normalized intent. CRITICAL: NEVER abbreviate with '...' or truncate. Send the ENTIRE object, no matter how long. Every bracket must be closed."),
    }),
  }
);

/**
 * Tool 5: Construct Gift Boxes
 * Generates 3 box types (Hero+Complements, Balanced, Premium/Minimalist)
 */
export const constructGiftBoxes = tool(
  async (input: {
    eligible_items: string;
    normalized_intent: string;
  }) => {
    console.log("--- Constructing Gift Boxes ---");

    try {
      // Parse eligible_items - might be full response or just the array
      let eligibleItemsParsed = safeJsonParse<any>(input.eligible_items, "eligible_items");
      let eligibleItems: InventoryItem[];

      if (Array.isArray(eligibleItemsParsed)) {
        eligibleItems = eligibleItemsParsed;
      } else if (eligibleItemsParsed && typeof eligibleItemsParsed === 'object' && 'eligible_items' in eligibleItemsParsed) {
        eligibleItems = eligibleItemsParsed.eligible_items;
      } else {
        throw new Error("Could not extract eligible_items array from input");
      }

      // Parse normalized_intent - might be full response or just the object
      let normalizedIntentParsed = safeJsonParse<any>(input.normalized_intent, "normalized_intent");
      let normalizedIntent: NormalizedIntent;

      if (normalizedIntentParsed && typeof normalizedIntentParsed === 'object' && 'normalized_intent' in normalizedIntentParsed) {
        normalizedIntent = normalizedIntentParsed.normalized_intent;
      } else if (normalizedIntentParsed && typeof normalizedIntentParsed === 'object' && 'budget_range' in normalizedIntentParsed) {
        normalizedIntent = normalizedIntentParsed as NormalizedIntent;
      } else {
        throw new Error("Could not extract normalized_intent from input");
      }

      // Validate that we have arrays/objects
      if (!Array.isArray(eligibleItems)) {
        throw new Error("eligible_items must be an array");
      }
      if (!normalizedIntent || typeof normalizedIntent !== 'object') {
        throw new Error("normalized_intent must be an object");
      }
      if (!normalizedIntent.budget_range) {
        throw new Error("normalized_intent missing budget_range");
      }

      const params = {
        eligible_items: eligibleItems,
        budget_min: normalizedIntent.budget_range.min,
        budget_max: normalizedIntent.budget_range.max,
        normalized_intent: normalizedIntent,
      };

      const boxes: GiftBox[] = [];

      // Construct Box A: Hero + Complements
      try {
        const boxA = constructHeroComplementsBox(params);
        boxes.push(boxA);
      } catch (error) {
        console.warn("Failed to construct Hero+Complements box:", error);
      }

      // Construct Box B: Balanced Mid-Range
      try {
        const boxB = constructBalancedMidRangeBox(params);
        boxes.push(boxB);
      } catch (error) {
        console.warn("Failed to construct Balanced box:", error);
      }

      // Construct Box C: Premium or Minimalist
      try {
        const boxC = constructPremiumMinimalistBox(params);
        boxes.push(boxC);
      } catch (error) {
        console.warn("Failed to construct Premium/Minimalist box:", error);
      }

      return JSON.stringify({
        success: true,
        boxes: boxes,
        count: boxes.length,
        message: `Constructed ${boxes.length} gift boxes`
      });
    } catch (error) {
      console.error("Error constructing boxes:", error);
      return JSON.stringify({
        success: false,
        error: error instanceof Error ? error.message : "Unknown error"
      });
    }
  },
  {
    name: "construct_gift_boxes",
    description: "Constructs 3 types of gift boxes: Box A (Hero+Complements), Box B (Balanced Mid-Range), and Box C (Premium or Minimalist).",
    schema: z.object({
      eligible_items: z.string().describe("COMPLETE JSON array of eligible items. CRITICAL: NEVER abbreviate with '...' or truncate. Send the ENTIRE array, no matter how long."),
      normalized_intent: z.string().describe("COMPLETE JSON object of normalized intent. CRITICAL: NEVER abbreviate with '...' or truncate. Send the ENTIRE object."),
    }),
  }
);

/**
 * Tool 6: Validate Boxes
 * Validates boxes for price, duplicates, availability, and thematic consistency
 */
export const validateGiftBoxes = tool(
  async (input: {
    boxes: string;
    normalized_intent: string;
  }) => {
    console.log("--- Validating Gift Boxes ---");

    try {
      // Parse boxes - might be full response or just the array
      let boxesParsed = safeJsonParse<any>(input.boxes, "boxes");
      let boxes: GiftBox[];

      if (Array.isArray(boxesParsed)) {
        boxes = boxesParsed;
      } else if (boxesParsed && typeof boxesParsed === 'object' && 'boxes' in boxesParsed) {
        boxes = boxesParsed.boxes;
      } else {
        throw new Error("Could not extract boxes array from input");
      }

      // Parse normalized_intent - might be full response or just the object
      let normalizedIntentParsed = safeJsonParse<any>(input.normalized_intent, "normalized_intent");
      let normalizedIntent: NormalizedIntent;

      if (normalizedIntentParsed && typeof normalizedIntentParsed === 'object' && 'normalized_intent' in normalizedIntentParsed) {
        normalizedIntent = normalizedIntentParsed.normalized_intent;
      } else if (normalizedIntentParsed && typeof normalizedIntentParsed === 'object' && 'budget_range' in normalizedIntentParsed) {
        normalizedIntent = normalizedIntentParsed as NormalizedIntent;
      } else {
        throw new Error("Could not extract normalized_intent from input");
      }

      if (!normalizedIntent.budget_range) {
        throw new Error("normalized_intent missing budget_range");
      }

      // Load inventory from Supabase (async)
      const allItems = await getInventoryItems();

      const validatedBoxes = validateBoxes(
        boxes,
        normalizedIntent.budget_range.min,
        normalizedIntent.budget_range.max,
        allItems
      );

      return JSON.stringify({
        success: true,
        validated_boxes: validatedBoxes,
        valid_count: validatedBoxes.filter(b => b.validation_status === "valid").length,
        message: "Boxes validated successfully"
      });
    } catch (error) {
      console.error("Error validating boxes:", error);
      return JSON.stringify({
        success: false,
        error: error instanceof Error ? error.message : "Unknown error"
      });
    }
  },
  {
    name: "validate_gift_boxes",
    description: "Validates gift boxes for total price within budget, no duplicates, all items available, and thematic consistency.",
    schema: z.object({
      boxes: z.string().describe("COMPLETE JSON array of gift boxes. CRITICAL: NEVER abbreviate with '...' or truncate. Send the ENTIRE array."),
      normalized_intent: z.string().describe("COMPLETE JSON object of normalized intent. CRITICAL: NEVER abbreviate with '...' or truncate. Send the ENTIRE object."),
    }),
  }
);

/**
 * Tool 7: Score and Rank Boxes
 * Scores boxes and returns top 2-3
 */
export const scoreAndRankGiftBoxes = tool(
  async (input: {
    validated_boxes: string;
    top_n?: number | string;
  }) => {
    console.log("--- Scoring and Ranking Gift Boxes ---");

    try {
      // Parse validated_boxes - might be full response or just the array
      let validatedBoxesParsed = safeJsonParse<any>(input.validated_boxes, "validated_boxes");
      let validatedBoxes: GiftBox[];

      if (Array.isArray(validatedBoxesParsed)) {
        validatedBoxes = validatedBoxesParsed;
      } else if (validatedBoxesParsed && typeof validatedBoxesParsed === 'object' && 'validated_boxes' in validatedBoxesParsed) {
        validatedBoxes = validatedBoxesParsed.validated_boxes;
      } else {
        throw new Error("Could not extract validated_boxes array from input");
      }

      const topN = input.top_n ? parseInt(String(input.top_n)) : 3;

      const rankedBoxes = scoreAndRankBoxes(validatedBoxes, undefined, topN);

      return JSON.stringify({
        success: true,
        ranked_boxes: rankedBoxes,
        count: rankedBoxes.length,
        message: `Ranked ${rankedBoxes.length} top boxes`
      });
    } catch (error) {
      console.error("Error scoring boxes:", error);
      return JSON.stringify({
        success: false,
        error: error instanceof Error ? error.message : "Unknown error"
      });
    }
  },
  {
    name: "score_and_rank_gift_boxes",
    description: "Scores boxes on relevance, preference match, aesthetic coherence, and budget fit. Returns top 2-3 boxes.",
    schema: z.object({
      validated_boxes: z.string().describe("COMPLETE JSON array of validated boxes. CRITICAL: NEVER abbreviate with '...' or truncate. Send the ENTIRE array."),
      top_n: z.union([z.number(), z.string()]).optional().describe("Number of top boxes to return (default: 3)"),
    }),
  }
);

/**
 * Tool 8: Generate Final Output
 * Creates final curated gift boxes with names, items, prices, and personalized messages
 */
export const generateGiftBoxOutput = tool(
  async (input: {
    ranked_boxes: string;
    normalized_intent: string;
  }) => {
    console.log("--- Generating Final Gift Box Output ---");

    try {
      // Parse ranked_boxes - might be full response or just the array
      let rankedBoxesParsed = safeJsonParse<any>(input.ranked_boxes, "ranked_boxes");
      let rankedBoxes: GiftBox[];

      if (Array.isArray(rankedBoxesParsed)) {
        rankedBoxes = rankedBoxesParsed;
      } else if (rankedBoxesParsed && typeof rankedBoxesParsed === 'object' && 'ranked_boxes' in rankedBoxesParsed) {
        rankedBoxes = rankedBoxesParsed.ranked_boxes;
      } else {
        throw new Error("Could not extract ranked_boxes array from input");
      }

      // Parse normalized_intent - might be full response or just the object
      let normalizedIntentParsed = safeJsonParse<any>(input.normalized_intent, "normalized_intent");
      let normalizedIntent: NormalizedIntent;

      if (normalizedIntentParsed && typeof normalizedIntentParsed === 'object' && 'normalized_intent' in normalizedIntentParsed) {
        normalizedIntent = normalizedIntentParsed.normalized_intent;
      } else if (normalizedIntentParsed && typeof normalizedIntentParsed === 'object' && 'budget_range' in normalizedIntentParsed) {
        normalizedIntent = normalizedIntentParsed as NormalizedIntent;
      } else {
        throw new Error("Could not extract normalized_intent from input");
      }

      // Add personalized messages to each box
      const finalBoxes = rankedBoxes.map((box, index) => {
        const personalizedMessage = generatePersonalizedMessage(box, normalizedIntent, index + 1);
        return {
          ...box,
          personalized_message: personalizedMessage,
        };
      });

      // Format output for display
      const output = formatBoxesForDisplay(finalBoxes, normalizedIntent);

      return JSON.stringify({
        success: true,
        final_boxes: finalBoxes,
        formatted_output: output,
        count: finalBoxes.length,
        message: "Final gift boxes generated successfully"
      });
    } catch (error) {
      console.error("Error generating output:", error);
      return JSON.stringify({
        success: false,
        error: error instanceof Error ? error.message : "Unknown error"
      });
    }
  },
  {
    name: "generate_gift_box_output",
    description: "Generates final curated gift boxes with names, items, total prices, why this curation matches the user, and optional personalized messages.",
    schema: z.object({
      ranked_boxes: z.string().describe("COMPLETE JSON array of ranked boxes. CRITICAL: NEVER abbreviate with '...' or truncate. Send the ENTIRE array."),
      normalized_intent: z.string().describe("COMPLETE JSON object of normalized intent. CRITICAL: NEVER abbreviate with '...' or truncate. Send the ENTIRE object."),
    }),
  }
);

// Helper functions

function generatePersonalizedMessage(
  box: GiftBox,
  intent: NormalizedIntent,
  boxNumber: number
): string {
  const occasion = intent.occasion_tags[0] || "special occasion";
  const relationship = intent.relationship_tags[0] || "recipient";

  return `This carefully curated ${box.type.replace("_", " ")} gift box is perfect for ${occasion}. ` +
    `Each item has been selected to match your preferences and create a memorable experience for your ${relationship}. ` +
    box.why_this_curation;
}

function formatBoxesForDisplay(boxes: GiftBox[], intent: NormalizedIntent): string {
  let output = `# 🎁 Curated Gift Boxes\n\n`;
  output += `**Occasion:** ${intent.occasion_tags[0] || "General"}\n`;
  output += `**Relationship:** ${intent.relationship_tags[0] || "General"}\n`;
  output += `**Budget Range:** $${intent.budget_range.min.toFixed(2)} - $${intent.budget_range.max.toFixed(2)}\n\n`;
  output += `---\n\n`;

  boxes.forEach((box, index) => {
    output += `## ${box.name} (Option ${index + 1})\n\n`;
    output += `**Type:** ${box.type.replace("_", " ")}\n`;
    output += `**Total Price:** $${box.total_price.toFixed(2)}\n`;
    output += `**Score:** ${(box.overall_score * 100).toFixed(1)}%\n\n`;

    output += `### Items:\n`;
    box.items.forEach((item, itemIndex) => {
      output += `${itemIndex + 1}. **${item.name}** - $${item.price.toFixed(2)}\n`;
      output += `   ${item.description}\n\n`;
    });

    output += `### Why This Curation:\n`;
    output += `${box.why_this_curation}\n\n`;

    if (box.personalized_message) {
      output += `### Personalized Message:\n`;
      output += `${box.personalized_message}\n\n`;
    }

    output += `---\n\n`;
  });

  return output;
}

/**
 * Tool 3.5: Search and Retrieve Items (Combined)
 * Normalizes input and retrieves items in one step
 */
export const searchAndRetrieveItems = tool(
  async (input: {
    occasion?: string;
    relationship?: string;
    budget_min?: number | string;
    budget_max?: number | string;
    preferences?: string[];
    tone?: string;
    constraints?: string[];
  }) => {
    console.log("--- Searching and Retrieving Items (Combined) ---");

    try {
      const giftInput: GiftBoxInput = {
        occasion: input.occasion,
        relationship: input.relationship,
        budget_min: input.budget_min ? parseFloat(String(input.budget_min)) : undefined,
        budget_max: input.budget_max ? parseFloat(String(input.budget_max)) : undefined,
        preferences: input.preferences || [],
        tone: input.tone,
        constraints: input.constraints || [],
      };

      const items = await searchGiftBoxItems(giftInput);

      return JSON.stringify({
        success: true,
        candidate_items: items,
        count: items.length,
        message: `Retrieved ${items.length} candidate items`
      });
    } catch (error) {
      console.error("Error searching items:", error);
      return JSON.stringify({
        success: false,
        error: error instanceof Error ? error.message : "Unknown error"
      });
    }
  },
  {
    name: "search_and_retrieve_items",
    description: "Normalizes user input and retrieves candidate items from inventory using vector search and tag matching. Replaces normalize_gift_box_query and retrieve_gift_box_items.",
    schema: z.object({
      occasion: z.string().optional(),
      relationship: z.string().optional(),
      budget_min: z.union([z.number(), z.string()]).optional(),
      budget_max: z.union([z.number(), z.string()]).optional(),
      preferences: z.array(z.string()).optional(),
      tone: z.string().optional(),
      constraints: z.array(z.string()).optional(),
    }),
  }
);

/**
 * Tool: Simple Gift Search
 * Takes a natural language request and returns matching gift items
 * Uses LLM to optimize query, generates embedding, and performs vector search
 * No complex JSON passing - just simple text in, items out
 */
export const simpleGiftSearch = tool(
  async (input: { request: string; limit?: number }) => {
    console.log("--- Simple Gift Search ---");
    console.log("Request:", input.request);

    try {
      // Import the simple search function
      const { simpleSearch } = await import("./simple-search.js");

      // Perform the search (always searches database first)
      const results = await simpleSearch(input.request);

      // Limit results if specified
      const limitedResults = input.limit ? results.slice(0, input.limit) : results;

      // Provide clear messaging based on results
      let message: string;
      if (limitedResults.length === 0) {
        message = `No products found in database matching your request: "${input.request}". The database was searched but no matching items were found. Please try different keywords or check if the product exists in our inventory.`;
      } else {
        message = `Found ${limitedResults.length} matching gift item${limitedResults.length === 1 ? '' : 's'} in database`;
      }

      return JSON.stringify({
        success: true,
        items: limitedResults,
        count: limitedResults.length,
        message: message,
        searched_in_db: true, // Always true since we always search DB first
        products_exist_in_db: limitedResults.length > 0
      });
    } catch (error) {
      console.error("Simple search error:", error);
      return JSON.stringify({
        success: false,
        error: error instanceof Error ? error.message : "Unknown error"
      });
    }
  },
  {
    name: "simple_gift_search",
    description: "🚨 MANDATORY FIRST STEP: You MUST call this tool IMMEDIATELY and BEFORE responding whenever the user mentions ANY product, brand, category, or item name. Examples: 'iPhone', 'chocolates', 'candles', 'watches', 'skincare', 'bag', 'perfume', 'electronics', etc. DO NOT ask questions first - SEARCH FIRST, then respond with results and questions. This searches the database to find matching products. If a user message contains a noun that could be a product, CALL THIS TOOL FIRST.",
    schema: z.object({
      request: z.string().describe("Natural language description of what gift you're looking for - use the exact product name or description the user mentioned"),
      limit: z.number().optional().describe("Maximum number of items to return (default: 30)")
    }),
  }
);

/**
 * Tool: Save Gift Order
 * Exports selected gift items as a JSON file
 */
export const saveGiftOrder = tool(
  async (input: {
    items: string;
    occasion?: string;
    recipient?: string;
    budget?: string;
    notes?: string;
  }) => {
    console.log("--- Saving Gift Order ---");

    try {
      const fs = await import("fs");
      const path = await import("path");

      // Parse items
      let itemsList: any[];
      try {
        itemsList = JSON.parse(input.items);
      } catch {
        // If not valid JSON, try to use as-is
        itemsList = [{ description: input.items }];
      }

      // Search for each product in the database and enrich with SKU ID
      console.log(`Searching for ${itemsList.length} products in database...`);
      const supabase = getSupabaseClient();
      const enrichedItems = await Promise.all(
        itemsList.map(async (item: any) => {
          try {
            let matchedProduct: any = null;

            // First, try to find by ID directly in database (most efficient)
            if (item.id) {
              const { data: productById, error } = await supabase
                .from('selected_product_metadata')
                .select('*')
                .eq('id', item.id)
                .in('status', ['active', 'synced', 'pending'])
                .limit(1)
                .single();

              if (!error && productById) {
                matchedProduct = productById;
              }
            }

            // If no match by ID, perform semantic search by name/description
            if (!matchedProduct) {
              // Build search query from item data
              const searchQuery = item.name || item.product_name || item.description || JSON.stringify(item);

              // Perform simple search to find matching products
              const searchResults = await simpleSearch(searchQuery);

              if (searchResults.length > 0) {
                const itemName = (item.name || item.product_name || '').toLowerCase().trim();

                // Try to find exact or close match by name
                matchedProduct = searchResults.find((result: any) => {
                  const resultName = (result.name || '').toLowerCase().trim();
                  return resultName === itemName || resultName.includes(itemName) || itemName.includes(resultName);
                });

                // If still no match, use the first search result (best match)
                if (!matchedProduct) {
                  matchedProduct = searchResults[0];
                }

                // If search result already has SKU ID, use it; otherwise fetch full product data
                if (matchedProduct && matchedProduct.id) {
                  // If search result already has sku_id from database search, use it
                  if (matchedProduct.sku_id) {
                    // Search result already has SKU ID, just ensure we have full product data
                    const { data: fullProduct, error } = await supabase
                      .from('selected_product_metadata')
                      .select('*')
                      .eq('id', matchedProduct.id)
                      .in('status', ['active', 'synced', 'pending'])
                      .limit(1)
                      .single();

                    if (!error && fullProduct) {
                      matchedProduct = fullProduct;
                    }
                  } else {
                    // Fetch full product data to get SKU ID
                    const { data: fullProduct, error } = await supabase
                      .from('selected_product_metadata')
                      .select('*')
                      .eq('id', matchedProduct.id)
                      .in('status', ['active', 'synced', 'pending'])
                      .limit(1)
                      .single();

                    if (!error && fullProduct) {
                      matchedProduct = fullProduct;
                    }
                  }
                }
              }
            }

            // Enrich item with SKU ID and existence status
            const enrichedItem = {
              ...item,
              sku_id: matchedProduct?.sku_id || null,
              exists_in_db: !!matchedProduct,
              db_product_id: matchedProduct?.id || null,
              db_product_name: matchedProduct?.product_name || null
            };

            if (!matchedProduct) {
              console.log(`⚠️  Product not found in database: ${item.name || item.product_name || item.description || 'Unknown'}`);
            } else {
              console.log(`✅ Found product: ${matchedProduct.product_name} (SKU ID saved in JSON)`);
            }

            return enrichedItem;
          } catch (error) {
            console.error(`Error searching for product:`, error);
            // Return item with error status
            return {
              ...item,
              sku_id: null,
              exists_in_db: false,
              search_error: error instanceof Error ? error.message : "Unknown error"
            };
          }
        })
      );

      // Create order object with enriched items
      const order = {
        order_id: `ORDER-${Date.now()}`,
        created_at: new Date().toISOString(),
        occasion: input.occasion || "Not specified",
        recipient: input.recipient || "Not specified",
        budget: input.budget || "Not specified",
        notes: input.notes || "",
        items: enrichedItems,
        total_items: enrichedItems.length,
        items_in_db: enrichedItems.filter((item: any) => item.exists_in_db).length,
        items_not_in_db: enrichedItems.filter((item: any) => !item.exists_in_db).length,
        status: "saved"
      };

      // Use config system for cross-platform path resolution
      const { getConfig } = await import("../config.js");
      const config = getConfig();

      // Ensure output directory exists
      if (!fs.existsSync(config.outputDir)) {
        fs.mkdirSync(config.outputDir, { recursive: true });
      }

      // Save to file in configured output directory
      const fileName = `gift-order-${Date.now()}.json`;
      const filePath = path.join(config.outputDir, fileName);

      fs.writeFileSync(filePath, JSON.stringify(order, null, 2));

      const itemsNotInDb = enrichedItems.filter((item: any) => !item.exists_in_db);
      const warningMessage = itemsNotInDb.length > 0
        ? ` Warning: ${itemsNotInDb.length} product(s) not found in database.`
        : '';

      return JSON.stringify({
        success: true,
        message: `Order saved successfully!${warningMessage}`,
        file_path: filePath,
        file_name: fileName,
        order_id: order.order_id,
        total_items: order.total_items,
        items_in_db: order.items_in_db,
        items_not_in_db: order.items_not_in_db
      });
    } catch (error) {
      console.error("Error saving order:", error);
      return JSON.stringify({
        success: false,
        error: error instanceof Error ? error.message : "Unknown error"
      });
    }
  },
  {
    name: "save_gift_order",
    description: "Save selected gift items as a JSON order file. Use this when the user wants to save or export their gift selection.",
    schema: z.object({
      items: z.string().describe("JSON string of selected gift items"),
      occasion: z.string().optional().describe("The occasion for the gift"),
      recipient: z.string().optional().describe("Who the gift is for"),
      budget: z.string().optional().describe("Budget range"),
      notes: z.string().optional().describe("Any additional notes")
    }),
  }
);