/**
 * Type definitions for Gift Box Curation System
 * Expert-level type system with comprehensive coverage
 */

export interface GiftBoxInput {
  occasion?: string;
  relationship?: string;
  budget_min?: number;
  budget_max?: number;
  preferences?: string[];
  tone?: string;
  constraints?: string[];
}

export interface NormalizedIntent {
  occasion_tags: string[];
  relationship_tags: string[];
  budget_range: {
    min: number;
    max: number;
    center: number;
  };
  preference_tags: string[];
  tone_tags: string[];
  constraint_tags: string[];
  metadata: {
    confidence: number;
    extracted_at: string;
  };
}

export interface InventoryItem {
  id: string;
  name: string;
  description: string;
  price: number;
  category: string;
  tags: string[];
  inventory_count: number;
  tone_tags: string[];
  dietary_tags: string[];
  embedding?: number[]; // For similarity search
  image_url?: string;
  brand?: string;
}

export interface GiftBox {
  id: string;
  type: "hero_complements" | "balanced_midrange" | "premium_minimalist";
  name: string;
  items: InventoryItem[];
  total_price: number;
  budget_fit: number; // 0-1 score
  relevance_score: number; // 0-1 score
  theme_coherence: number; // 0-1 score
  aesthetic_score: number; // 0-1 score
  overall_score: number; // Combined weighted score
  personalized_message?: string;
  why_this_curation: string;
  validation_status: "valid" | "invalid" | "pending";
  validation_errors?: string[];
}

export interface BoxConstructionParams {
  eligible_items: InventoryItem[];
  budget_min: number;
  budget_max: number;
  normalized_intent: NormalizedIntent;
}

export interface ScoringWeights {
  relevance: number; // Weight for relevance to occasion
  preference_match: number; // Weight for preference matching
  aesthetic_coherence: number; // Weight for theme/aesthetic consistency
  budget_fit: number; // Weight for budget optimization
}

export const DEFAULT_SCORING_WEIGHTS: ScoringWeights = {
  relevance: 0.3,
  preference_match: 0.25,
  aesthetic_coherence: 0.25,
  budget_fit: 0.2,
};

