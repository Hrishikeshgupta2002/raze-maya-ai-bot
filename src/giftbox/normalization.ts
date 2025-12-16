/**
 * Query Normalization System
 * Converts user input to canonical tags and structured intent
 */

import { GiftBoxInput, NormalizedIntent } from "./types.js";

// Canonical tag mappings
const OCCASION_TAGS: Record<string, string[]> = {
  birthday: ["birthday", "birthday-party", "celebration"],
  anniversary: ["anniversary", "romantic", "celebration"],
  wedding: ["wedding", "marriage", "celebration", "formal"],
  graduation: ["graduation", "achievement", "celebration"],
  valentines: ["valentines", "romantic", "love"],
  christmas: ["christmas", "holiday", "winter"],
  mothersday: ["mothers-day", "family", "appreciation"],
  fathersday: ["fathers-day", "family", "appreciation"],
  thankyou: ["thank-you", "appreciation", "gratitude"],
  corporate: ["corporate", "business", "professional"],
};

const RELATIONSHIP_TAGS: Record<string, string[]> = {
  spouse: ["romantic", "intimate", "partner"],
  partner: ["romantic", "intimate", "partner"],
  friend: ["friendly", "casual", "fun"],
  colleague: ["professional", "corporate", "business"],
  parent: ["family", "respectful", "caring"],
  sibling: ["family", "casual", "friendly"],
  child: ["family", "loving", "caring"],
  boss: ["professional", "corporate", "respectful"],
  client: ["professional", "corporate", "appreciation"],
};

const TONE_TAGS: Record<string, string[]> = {
  luxury: ["luxury", "premium", "sophisticated", "high-end"],
  cute: ["cute", "playful", "adorable", "fun"],
  corporate: ["corporate", "professional", "business", "formal"],
  romantic: ["romantic", "intimate", "loving", "passionate"],
  minimalist: ["minimalist", "minimal", "simple", "essential", "clean"],
  thoughtful: ["thoughtful", "caring", "considerate", "meaningful"],
  fun: ["fun", "playful", "energetic", "lighthearted"],
};

const PREFERENCE_TAGS: Record<string, string[]> = {
  chocolate: ["chocolate", "sweets", "candy", "treats"],
  candles: ["candles", "home-decor", "aromatherapy", "ambiance"],
  skincare: ["skincare", "beauty", "self-care", "wellness"],
  tech: ["tech", "electronics", "gadgets", "technology"],
  coffee: ["coffee", "beverages", "gourmet"],
  tea: ["tea", "beverages", "herbal"],
  books: ["books", "reading", "literature"],
  jewelry: ["jewelry", "accessories", "fashion"],
  flowers: ["flowers", "plants", "gardening"],
  wine: ["wine", "beverages", "alcohol"],
};

const CONSTRAINT_TAGS: Record<string, string[]> = {
  vegan: ["vegan", "plant-based"],
  "no nuts": ["nut-free", "allergen-free"],
  "no perfume": ["fragrance-free", "unscented", "hypoallergenic"],
  glutenfree: ["gluten-free", "allergen-free"],
  organic: ["organic", "natural"],
};

/**
 * Normalize user input to structured intent
 */
export function normalizeInput(input: GiftBoxInput): NormalizedIntent {
  const occasion_tags = normalizeOccasion(input.occasion);
  const relationship_tags = normalizeRelationship(input.relationship);
  const preference_tags = normalizePreferences(input.preferences || []);
  const tone_tags = normalizeTone(input.tone);
  const constraint_tags = normalizeConstraints(input.constraints || []);
  
  const budget_min = input.budget_min || 0;
  const budget_max = input.budget_max || 1000;
  const budget_center = (budget_min + budget_max) / 2;
  
  return {
    occasion_tags,
    relationship_tags,
    budget_range: {
      min: budget_min,
      max: budget_max,
      center: budget_center,
    },
    preference_tags,
    tone_tags,
    constraint_tags,
    metadata: {
      confidence: calculateConfidence(input),
      extracted_at: new Date().toISOString(),
    },
  };
}

function normalizeOccasion(occasion?: string): string[] {
  if (!occasion) return ["general", "gift"];
  
  const occasionLower = occasion.toLowerCase();
  
  // Direct match
  for (const [key, tags] of Object.entries(OCCASION_TAGS)) {
    if (occasionLower.includes(key)) {
      return tags;
    }
  }
  
  // Partial match
  for (const [key, tags] of Object.entries(OCCASION_TAGS)) {
    if (key.includes(occasionLower) || occasionLower.includes(key)) {
      return tags;
    }
  }
  
  // Default
  return [occasionLower, "celebration"];
}

function normalizeRelationship(relationship?: string): string[] {
  if (!relationship) return ["general", "recipient"];
  
  const relationshipLower = relationship.toLowerCase();
  
  // Direct match
  for (const [key, tags] of Object.entries(RELATIONSHIP_TAGS)) {
    if (relationshipLower.includes(key)) {
      return tags;
    }
  }
  
  // Partial match
  for (const [key, tags] of Object.entries(RELATIONSHIP_TAGS)) {
    if (key.includes(relationshipLower) || relationshipLower.includes(key)) {
      return tags;
    }
  }
  
  // Default
  return [relationshipLower, "recipient"];
}

function normalizePreferences(preferences: string[]): string[] {
  if (!preferences || preferences.length === 0) return [];
  
  const normalized: string[] = [];
  
  for (const pref of preferences) {
    const prefLower = pref.toLowerCase();
    
    // Direct match
    let found = false;
    for (const [key, tags] of Object.entries(PREFERENCE_TAGS)) {
      if (prefLower.includes(key) || key.includes(prefLower)) {
        normalized.push(...tags);
        found = true;
        break;
      }
    }
    
    if (!found) {
      normalized.push(prefLower);
    }
  }
  
  return [...new Set(normalized)]; // Remove duplicates
}

function normalizeTone(tone?: string): string[] {
  if (!tone) return ["thoughtful"];
  
  const toneLower = tone.toLowerCase();
  
  // Direct match
  for (const [key, tags] of Object.entries(TONE_TAGS)) {
    if (toneLower.includes(key)) {
      return tags;
    }
  }
  
  // Partial match
  for (const [key, tags] of Object.entries(TONE_TAGS)) {
    if (key.includes(toneLower) || toneLower.includes(key)) {
      return tags;
    }
  }
  
  // Default
  return [toneLower, "thoughtful"];
}

function normalizeConstraints(constraints: string[]): string[] {
  if (!constraints || constraints.length === 0) return [];
  
  const normalized: string[] = [];
  
  for (const constraint of constraints) {
    const constraintLower = constraint.toLowerCase();
    
    // Direct match
    let found = false;
    for (const [key, tags] of Object.entries(CONSTRAINT_TAGS)) {
      if (constraintLower.includes(key) || key.includes(constraintLower)) {
        normalized.push(...tags);
        found = true;
        break;
      }
    }
    
    if (!found) {
      normalized.push(constraintLower);
    }
  }
  
  return [...new Set(normalized)]; // Remove duplicates
}

function calculateConfidence(input: GiftBoxInput): number {
  let confidence = 0;
  let factors = 0;
  
  if (input.occasion) {
    confidence += 0.2;
    factors++;
  }
  if (input.relationship) {
    confidence += 0.2;
    factors++;
  }
  if (input.budget_min && input.budget_max) {
    confidence += 0.2;
    factors++;
  }
  if (input.preferences && input.preferences.length > 0) {
    confidence += 0.2;
    factors++;
  }
  if (input.tone) {
    confidence += 0.1;
    factors++;
  }
  if (input.constraints && input.constraints.length > 0) {
    confidence += 0.1;
    factors++;
  }
  
  return Math.min(confidence, 1);
}

