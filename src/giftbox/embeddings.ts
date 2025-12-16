/**
 * Embedding Generation Utilities
 * Helper functions for generating embeddings from normalized intents
 * Uses Ollama's embeddinggemma model (matches product embeddings)
 */

import { NormalizedIntent } from "./types.js";
import { OLLAMA_CONFIG, ENV_VARS } from "../constants.js";

/**
 * Generate embedding from normalized intent using Ollama's embeddinggemma model
 * This creates a semantic representation suitable for vector similarity search
 * Matches the product embeddings generated with the same model
 */
export async function generateIntentEmbedding(
  intent: NormalizedIntent
): Promise<number[] | null> {
  try {
    const ollamaUrl = process.env[ENV_VARS.OLLAMA_URL] || OLLAMA_CONFIG.DEFAULT_URL;

    // Convert intent to descriptive text for embedding
    const description = intentToText(intent);
    
    if (!description || description.trim().length === 0) {
      console.warn('Empty intent description, cannot generate embedding');
      return null;
    }

    // Call Ollama embedding API using embeddinggemma model
    const response = await fetch(`${ollamaUrl}/api/embeddings`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: OLLAMA_CONFIG.EMBEDDING_MODEL,
        prompt: description,
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`Ollama API error (${response.status}):`, errorText);
      return null;
    }

    const data = await response.json();
    
    // Extract embedding from response
    // Response structure: { embedding: [0.1, 0.2, ...] }
    if (data.embedding && Array.isArray(data.embedding)) {
      return data.embedding;
    } else {
      console.error('Unexpected Ollama API response structure:', data);
      return null;
    }
  } catch (error) {
    console.error('Error generating intent embedding with Ollama:', error);
    return null;
  }
}

/**
 * Convert normalized intent to a descriptive text for embedding
 */
export function intentToText(intent: NormalizedIntent): string {
  const parts: string[] = [];
  
  if (intent.occasion_tags.length > 0) {
    parts.push(`occasion: ${intent.occasion_tags.join(', ')}`);
  }
  
  if (intent.relationship_tags.length > 0) {
    parts.push(`relationship: ${intent.relationship_tags.join(', ')}`);
  }
  
  if (intent.preference_tags.length > 0) {
    parts.push(`preferences: ${intent.preference_tags.join(', ')}`);
  }
  
  if (intent.tone_tags.length > 0) {
    parts.push(`tone: ${intent.tone_tags.join(', ')}`);
  }
  
  if (intent.budget_range) {
    parts.push(`budget: $${intent.budget_range.min} to $${intent.budget_range.max}`);
  }
  
  if (intent.constraint_tags.length > 0) {
    parts.push(`constraints: ${intent.constraint_tags.join(', ')}`);
  }
  
  return parts.join(', ');
}

