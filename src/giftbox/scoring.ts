/**
 * Scoring and Ranking System
 * Expert-level scoring algorithm for gift box ranking
 */

import { GiftBox, ScoringWeights, DEFAULT_SCORING_WEIGHTS } from "./types.js";

/**
 * Score a single gift box
 */
export function scoreBox(
  box: GiftBox,
  weights: ScoringWeights = DEFAULT_SCORING_WEIGHTS
): GiftBox {
  const overallScore = 
    box.relevance_score * weights.relevance +
    box.aesthetic_score * weights.preference_match +
    box.theme_coherence * weights.aesthetic_coherence +
    box.budget_fit * weights.budget_fit;
  
  return {
    ...box,
    overall_score: Math.min(Math.max(overallScore, 0), 1) // Clamp to 0-1
  };
}

/**
 * Score and rank multiple boxes
 */
export function scoreAndRankBoxes(
  boxes: GiftBox[],
  weights: ScoringWeights = DEFAULT_SCORING_WEIGHTS,
  topN: number = 3
): GiftBox[] {
  // Score all boxes
  const scoredBoxes = boxes.map(box => scoreBox(box, weights));
  
  // Filter to only valid boxes
  const validBoxes = scoredBoxes.filter(box => box.validation_status === "valid");
  
  // Sort by overall score (descending)
  const ranked = validBoxes.sort((a, b) => b.overall_score - a.overall_score);
  
  // Return top N boxes
  return ranked.slice(0, topN);
}

/**
 * Adjust scoring weights based on user preferences
 */
export function adjustWeightsForPreferences(
  baseWeights: ScoringWeights,
  preferences: {
    prioritizeRelevance?: boolean;
    prioritizeBudget?: boolean;
    prioritizeAesthetics?: boolean;
  }
): ScoringWeights {
  let weights = { ...baseWeights };
  
  if (preferences.prioritizeRelevance) {
    weights.relevance = Math.min(weights.relevance * 1.5, 0.5);
    weights.budget_fit = Math.max(weights.budget_fit * 0.7, 0.1);
    weights.aesthetic_coherence = Math.max(weights.aesthetic_coherence * 0.8, 0.15);
    weights.preference_match = Math.max(weights.preference_match * 0.9, 0.15);
  }
  
  if (preferences.prioritizeBudget) {
    weights.budget_fit = Math.min(weights.budget_fit * 1.5, 0.4);
    weights.relevance = Math.max(weights.relevance * 0.8, 0.2);
  }
  
  if (preferences.prioritizeAesthetics) {
    weights.aesthetic_coherence = Math.min(weights.aesthetic_coherence * 1.5, 0.4);
    weights.preference_match = Math.min(weights.preference_match * 1.3, 0.35);
    weights.budget_fit = Math.max(weights.budget_fit * 0.7, 0.1);
  }
  
  // Normalize weights to sum to 1
  const total = weights.relevance + weights.preference_match + 
                weights.aesthetic_coherence + weights.budget_fit;
  if (total > 0) {
    weights.relevance /= total;
    weights.preference_match /= total;
    weights.aesthetic_coherence /= total;
    weights.budget_fit /= total;
  }
  
  return weights;
}

