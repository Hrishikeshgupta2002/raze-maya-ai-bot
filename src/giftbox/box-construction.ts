/**
 * Gift Box Construction Engine
 * Expert-level implementation with sophisticated box generation strategies
 */

import { InventoryItem, GiftBox, BoxConstructionParams, NormalizedIntent } from "./types.js";

// Simple UUID generator
function generateId(): string {
  return `box-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * Box A: Hero + Complements
 * Choose the best hero item (highest relevance), then add 1-3 complementary items
 */
export function constructHeroComplementsBox(
  params: BoxConstructionParams
): GiftBox {
  const { eligible_items, budget_min, budget_max, normalized_intent } = params;
  
  // Find hero item (highest relevance/price ratio within budget)
  const heroCandidates = eligible_items
    .filter(item => item.price <= budget_max * 0.7) // Hero should be substantial but leave room
    .map(item => ({
      item,
      relevance: calculateItemRelevance(item, normalized_intent),
      valueRatio: calculateItemRelevance(item, normalized_intent) / item.price
    }))
    .sort((a, b) => b.valueRatio - a.valueRatio);
  
  if (heroCandidates.length === 0) {
    throw new Error("No suitable hero item found");
  }
  
  const hero = heroCandidates[0].item;
  const remainingBudget = budget_max - hero.price;
  const minRemaining = budget_min - hero.price;
  
  // Find complementary items
  const complements: InventoryItem[] = [];
  let currentTotal = hero.price;
  
  // Find items that complement the hero (different category, similar tone)
  const complementCandidates = eligible_items
    .filter(item => 
      item.id !== hero.id &&
      item.price <= remainingBudget &&
      item.category !== hero.category && // Different category for variety
      item.tone_tags.some(tone => hero.tone_tags.includes(tone)) // Similar tone
    )
    .map(item => ({
      item,
      relevance: calculateItemRelevance(item, normalized_intent),
      price: item.price
    }))
    .sort((a, b) => b.relevance - a.relevance);
  
  // Add 1-3 complementary items
  for (const candidate of complementCandidates) {
    if (complements.length >= 3) break;
    if (currentTotal + candidate.price <= budget_max) {
      complements.push(candidate.item);
      currentTotal += candidate.price;
    }
  }
  
  // Ensure we meet minimum budget
  if (currentTotal < budget_min && complementCandidates.length > complements.length) {
    // Try to add more items to reach minimum
    for (const candidate of complementCandidates) {
      if (complements.some(c => c.id === candidate.item.id)) continue;
      if (currentTotal + candidate.price <= budget_max) {
        complements.push(candidate.item);
        currentTotal += candidate.price;
        if (currentTotal >= budget_min) break;
      }
    }
  }
  
  const allItems = [hero, ...complements];
  const totalPrice = allItems.reduce((sum, item) => sum + item.price, 0);
  
  return {
    id: generateId(),
    type: "hero_complements",
    name: generateBoxName("Hero + Complements", normalized_intent),
    items: allItems,
    total_price: totalPrice,
    budget_fit: calculateBudgetFit(totalPrice, budget_min, budget_max),
    relevance_score: calculateBoxRelevance(allItems, normalized_intent),
    theme_coherence: calculateThemeCoherence(allItems),
    aesthetic_score: calculateAestheticScore(allItems, normalized_intent),
    overall_score: 0, // Will be calculated later
    why_this_curation: generateWhyMessage(allItems, normalized_intent, "hero_complements"),
    validation_status: "pending",
  };
}

/**
 * Box B: Balanced Mid-Range Box
 * Pick 2-3 mid-priced items (not hero items), add 1 small add-on
 */
export function constructBalancedMidRangeBox(
  params: BoxConstructionParams
): GiftBox {
  const { eligible_items, budget_min, budget_max, normalized_intent } = params;
  
  const budgetCenter = (budget_min + budget_max) / 2;
  const midRangeMin = budgetCenter * 0.3;
  const midRangeMax = budgetCenter * 0.6;
  
  // Find mid-priced items (not the most expensive)
  const midRangeItems = eligible_items
    .filter(item => 
      item.price >= midRangeMin && 
      item.price <= midRangeMax &&
      item.price <= budget_max * 0.4 // Not hero-level pricing
    )
    .map(item => ({
      item,
      relevance: calculateItemRelevance(item, normalized_intent),
      price: item.price
    }))
    .sort((a, b) => b.relevance - a.relevance)
    .slice(0, 10); // Top candidates
  
  if (midRangeItems.length === 0) {
    throw new Error("No suitable mid-range items found");
  }
  
  // Select 2-3 mid-range items
  const selectedItems: InventoryItem[] = [];
  let currentTotal = 0;
  
  for (const candidate of midRangeItems) {
    if (selectedItems.length >= 3) break;
    if (currentTotal + candidate.price <= budget_max * 0.7) {
      selectedItems.push(candidate.item);
      currentTotal += candidate.price;
    }
  }
  
  // Add 1 small add-on
  const addOnCandidates = eligible_items
    .filter(item => 
      !selectedItems.some(selected => selected.id === item.id) &&
      item.price <= Math.min(budget_max - currentTotal, budget_max * 0.2) &&
      (item.tags.includes("add-on") || item.price <= 30) // Small items
    )
    .sort((a, b) => b.price - a.price); // Prefer slightly more expensive add-ons
  
  if (addOnCandidates.length > 0) {
    const addOn = addOnCandidates[0];
    if (currentTotal + addOn.price <= budget_max) {
      selectedItems.push(addOn);
      currentTotal += addOn.price;
    }
  }
  
  // Ensure minimum budget
  if (currentTotal < budget_min && addOnCandidates.length > 1) {
    for (let i = 1; i < addOnCandidates.length; i++) {
      const addOn = addOnCandidates[i];
      if (currentTotal + addOn.price <= budget_max) {
        selectedItems.push(addOn);
        currentTotal += addOn.price;
        if (currentTotal >= budget_min) break;
      }
    }
  }
  
  const totalPrice = selectedItems.reduce((sum, item) => sum + item.price, 0);
  
  return {
    id: generateId(),
    type: "balanced_midrange",
    name: generateBoxName("Balanced Collection", normalized_intent),
    items: selectedItems,
    total_price: totalPrice,
    budget_fit: calculateBudgetFit(totalPrice, budget_min, budget_max),
    relevance_score: calculateBoxRelevance(selectedItems, normalized_intent),
    theme_coherence: calculateThemeCoherence(selectedItems),
    aesthetic_score: calculateAestheticScore(selectedItems, normalized_intent),
    overall_score: 0,
    why_this_curation: generateWhyMessage(selectedItems, normalized_intent, "balanced_midrange"),
    validation_status: "pending",
  };
}

/**
 * Box C: Premium or Minimalist
 * If user likes premium → 1 expensive hero + 1 luxury add-on
 * If user likes minimal → 2 high-value essentials carefully chosen
 */
export function constructPremiumMinimalistBox(
  params: BoxConstructionParams
): GiftBox {
  const { eligible_items, budget_min, budget_max, normalized_intent } = params;
  
  const isPremium = normalized_intent.tone_tags.some(tone => 
    ["luxury", "premium", "sophisticated"].includes(tone.toLowerCase())
  );
  const isMinimal = normalized_intent.tone_tags.some(tone => 
    ["minimalist", "minimal", "simple", "essential"].includes(tone.toLowerCase())
  );
  
  if (isPremium) {
    // Premium: 1 expensive hero + 1 luxury add-on
    const premiumItems = eligible_items
      .filter(item => item.price >= budget_max * 0.5) // Expensive items
      .map(item => ({
        item,
        relevance: calculateItemRelevance(item, normalized_intent),
        price: item.price
      }))
      .sort((a, b) => {
        // Prioritize by relevance, then price
        if (Math.abs(a.relevance - b.relevance) > 0.1) {
          return b.relevance - a.relevance;
        }
        return b.price - a.price; // Prefer more expensive if similar relevance
      });
    
    // If no premium items found, fallback to highest-priced items that fit budget
    if (premiumItems.length === 0) {
      // Fallback: Use top-priced items that fit within budget
      const fallbackItems = eligible_items
        .map(item => ({
          item,
          relevance: calculateItemRelevance(item, normalized_intent),
          price: item.price
        }))
        .filter(candidate => candidate.price <= budget_max)
        .sort((a, b) => {
          // Prioritize by price (descending), then relevance
          if (Math.abs(a.price - b.price) > budget_max * 0.1) {
            return b.price - a.price;
          }
          return b.relevance - a.relevance;
        })
        .slice(0, 2);
      
      if (fallbackItems.length === 0) {
        throw new Error("No items available within budget for premium box");
      }
      
      const items = fallbackItems.map(candidate => candidate.item);
      const totalPrice = items.reduce((sum, item) => sum + item.price, 0);
      
      return {
        id: generateId(),
        type: "premium_minimalist",
        name: generateBoxName("Premium Selection", normalized_intent),
        items,
        total_price: totalPrice,
        budget_fit: calculateBudgetFit(totalPrice, budget_min, budget_max),
        relevance_score: calculateBoxRelevance(items, normalized_intent),
        theme_coherence: calculateThemeCoherence(items),
        aesthetic_score: calculateAestheticScore(items, normalized_intent),
        overall_score: 0,
        why_this_curation: generateWhyMessage(items, normalized_intent, "premium_minimalist"),
        validation_status: "pending",
      };
    }
    
    const hero = premiumItems[0].item;
    const remainingBudget = budget_max - hero.price;
    
    // Find luxury add-on
    const luxuryAddOns = eligible_items
      .filter(item => 
        item.id !== hero.id &&
        item.price <= remainingBudget &&
        item.price >= remainingBudget * 0.3 && // Substantial add-on
        (item.tone_tags.includes("luxury") || item.tone_tags.includes("premium"))
      )
      .sort((a, b) => b.price - a.price);
    
    const items = [hero];
    if (luxuryAddOns.length > 0) {
      items.push(luxuryAddOns[0]);
    }
    
    const totalPrice = items.reduce((sum, item) => sum + item.price, 0);
    
    return {
      id: generateId(),
      type: "premium_minimalist",
      name: generateBoxName("Premium Selection", normalized_intent),
      items,
      total_price: totalPrice,
      budget_fit: calculateBudgetFit(totalPrice, budget_min, budget_max),
      relevance_score: calculateBoxRelevance(items, normalized_intent),
      theme_coherence: calculateThemeCoherence(items),
      aesthetic_score: calculateAestheticScore(items, normalized_intent),
      overall_score: 0,
      why_this_curation: generateWhyMessage(items, normalized_intent, "premium_minimalist"),
      validation_status: "pending",
    };
  } else if (isMinimal) {
    // Minimal: 2 high-value essentials
    const essentialItems = eligible_items
      .map(item => ({
        item,
        relevance: calculateItemRelevance(item, normalized_intent),
        valueRatio: calculateItemRelevance(item, normalized_intent) / item.price,
        price: item.price
      }))
      .sort((a, b) => b.valueRatio - a.valueRatio)
      .slice(0, 10);
    
    // Select 2 items that fit budget and are high value
    const selectedItems: InventoryItem[] = [];
    let currentTotal = 0;
    
    for (const candidate of essentialItems) {
      if (selectedItems.length >= 2) break;
      if (currentTotal + candidate.price <= budget_max) {
        selectedItems.push(candidate.item);
        currentTotal += candidate.price;
      }
    }
    
    // If we have room and haven't met minimum, add a third essential
    if (selectedItems.length < 2 || (currentTotal < budget_min && essentialItems.length > selectedItems.length)) {
      for (const candidate of essentialItems) {
        if (selectedItems.some(selected => selected.id === candidate.item.id)) continue;
        if (currentTotal + candidate.price <= budget_max) {
          selectedItems.push(candidate.item);
          currentTotal += candidate.price;
          if (currentTotal >= budget_min || selectedItems.length >= 3) break;
        }
      }
    }
    
    const totalPrice = selectedItems.reduce((sum, item) => sum + item.price, 0);
    
    return {
      id: generateId(),
      type: "premium_minimalist",
      name: generateBoxName("Essential Collection", normalized_intent),
      items: selectedItems,
      total_price: totalPrice,
      budget_fit: calculateBudgetFit(totalPrice, budget_min, budget_max),
      relevance_score: calculateBoxRelevance(selectedItems, normalized_intent),
      theme_coherence: calculateThemeCoherence(selectedItems),
      aesthetic_score: calculateAestheticScore(selectedItems, normalized_intent),
      overall_score: 0,
      why_this_curation: generateWhyMessage(selectedItems, normalized_intent, "premium_minimalist"),
      validation_status: "pending",
    };
  } else {
    // Default: Use premium strategy
    return constructPremiumMinimalistBox({ ...params, normalized_intent: {
      ...normalized_intent,
      tone_tags: [...normalized_intent.tone_tags, "luxury"]
    }});
  }
}

// Helper functions

function calculateItemRelevance(item: InventoryItem, intent: NormalizedIntent): number {
  let score = 0;
  
  // Preference match
  const preferenceMatches = intent.preference_tags.filter(pref =>
    item.tags.some(tag => 
      tag.toLowerCase().includes(pref.toLowerCase()) ||
      pref.toLowerCase().includes(tag.toLowerCase())
    )
  ).length;
  score += (preferenceMatches / Math.max(intent.preference_tags.length, 1)) * 0.4;
  
  // Tone match
  const toneMatches = intent.tone_tags.filter(tone =>
    item.tone_tags.some(itemTone => 
      itemTone.toLowerCase() === tone.toLowerCase()
    )
  ).length;
  score += (toneMatches / Math.max(intent.tone_tags.length, 1)) * 0.3;
  
  // Occasion relevance (through category)
  score += 0.2; // Base relevance
  
  // Relationship relevance (through tone)
  score += 0.1; // Base relevance
  
  return Math.min(score, 1);
}

function calculateBoxRelevance(items: InventoryItem[], intent: NormalizedIntent): number {
  if (items.length === 0) return 0;
  const avgRelevance = items.reduce((sum, item) => 
    sum + calculateItemRelevance(item, intent), 0
  ) / items.length;
  return avgRelevance;
}

function calculateThemeCoherence(items: InventoryItem[]): number {
  if (items.length <= 1) return 1;
  
  // Check tone consistency
  const allTones = items.flatMap(item => item.tone_tags);
  const uniqueTones = new Set(allTones);
  const toneCoherence = uniqueTones.size / allTones.length; // Lower is better (more consistent)
  
  // Check category diversity (some diversity is good, but not too much)
  const categories = new Set(items.map(item => item.category));
  const categoryDiversity = categories.size / items.length;
  
  // Coherence is high when tones are consistent and categories are somewhat diverse
  return Math.min(1 - toneCoherence * 0.5 + categoryDiversity * 0.3, 1);
}

function calculateAestheticScore(items: InventoryItem[], intent: NormalizedIntent): number {
  const toneMatches = items.filter(item =>
    item.tone_tags.some(tone =>
      intent.tone_tags.some(intentTone =>
        tone.toLowerCase() === intentTone.toLowerCase()
      )
    )
  ).length;
  
  return toneMatches / items.length;
}

function calculateBudgetFit(price: number, min: number, max: number): number {
  if (price < min) return 0.5; // Below minimum
  if (price > max) return 0; // Exceeds maximum
  // Optimal is near the center
  const center = (min + max) / 2;
  const distanceFromCenter = Math.abs(price - center);
  const range = max - min;
  return 1 - (distanceFromCenter / range);
}

function generateBoxName(type: string, intent: NormalizedIntent): string {
  const occasion = intent.occasion_tags[0] || "Special";
  const tone = intent.tone_tags[0] || "";
  
  const nameParts = [occasion];
  if (tone) nameParts.push(tone);
  nameParts.push(type);
  
  return nameParts.join(" ");
}

function generateWhyMessage(
  items: InventoryItem[],
  intent: NormalizedIntent,
  boxType: string
): string {
  const reasons: string[] = [];
  
  if (intent.occasion_tags.length > 0) {
    reasons.push(`Perfect for ${intent.occasion_tags[0]}`);
  }
  
  const matchedPreferences = intent.preference_tags.filter(pref =>
    items.some(item => item.tags.some(tag => tag.toLowerCase().includes(pref.toLowerCase())))
  );
  if (matchedPreferences.length > 0) {
    reasons.push(`Includes your preferences: ${matchedPreferences.join(", ")}`);
  }
  
  if (intent.tone_tags.length > 0) {
    reasons.push(`Matches the ${intent.tone_tags[0]} tone you're looking for`);
  }
  
  if (boxType === "hero_complements") {
    reasons.push("Features a standout hero item complemented by carefully selected additions");
  } else if (boxType === "balanced_midrange") {
    reasons.push("Offers great value with a balanced selection of quality items");
  } else if (boxType === "premium_minimalist") {
    reasons.push("Curated with premium quality and thoughtful selection");
  }
  
  return reasons.join(". ") + ".";
}

