/**
 * Box Validation System
 * Ensures boxes meet all requirements before presentation
 */

import { GiftBox, InventoryItem } from "./types.js";

export interface ValidationResult {
  isValid: boolean;
  errors: string[];
  warnings: string[];
}

/**
 * Validate a single gift box
 */
export function validateBox(
  box: GiftBox,
  budgetMin: number,
  budgetMax: number,
  allItems: InventoryItem[]
): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  
  // Check total price within budget
  if (box.total_price < budgetMin) {
    errors.push(`Total price ($${box.total_price.toFixed(2)}) is below minimum budget ($${budgetMin.toFixed(2)})`);
  }
  if (box.total_price > budgetMax) {
    errors.push(`Total price ($${box.total_price.toFixed(2)}) exceeds maximum budget ($${budgetMax.toFixed(2)})`);
  }
  
  // Check no duplicates
  const itemIds = box.items.map(item => item.id);
  const uniqueIds = new Set(itemIds);
  if (itemIds.length !== uniqueIds.size) {
    errors.push("Box contains duplicate items");
  }
  
  // Check all items still available
  const unavailableItems: string[] = [];
  box.items.forEach(item => {
    const inventoryItem = allItems.find(inv => inv.id === item.id);
    if (!inventoryItem) {
      unavailableItems.push(item.name);
    } else if (inventoryItem.inventory_count === 0) {
      unavailableItems.push(item.name);
    }
  });
  if (unavailableItems.length > 0) {
    errors.push(`Items no longer available: ${unavailableItems.join(", ")}`);
  }
  
  // Check thematic consistency
  if (box.items.length > 1) {
    const tones = box.items.flatMap(item => item.tone_tags);
    const uniqueTones = new Set(tones);
    if (uniqueTones.size > tones.length * 0.6) {
      warnings.push("Items have mixed tones - may lack thematic consistency");
    }
    
    // Check category diversity (some is good, too much is bad)
    const categories = new Set(box.items.map(item => item.category));
    if (categories.size === box.items.length && box.items.length > 2) {
      warnings.push("Items span many categories - may lack cohesion");
    }
  }
  
  // Check minimum item count
  if (box.items.length < 1) {
    errors.push("Box must contain at least one item");
  }
  
  // Check box type appropriateness
  if (box.type === "hero_complements" && box.items.length < 2) {
    warnings.push("Hero + Complements box should have at least 2 items");
  }
  if (box.type === "balanced_midrange" && box.items.length < 2) {
    warnings.push("Balanced box should have at least 2 items");
  }
  if (box.type === "premium_minimalist" && box.items.length > 3) {
    warnings.push("Premium/Minimalist box typically has 1-3 items");
  }
  
  return {
    isValid: errors.length === 0,
    errors,
    warnings
  };
}

/**
 * Validate multiple boxes
 */
export function validateBoxes(
  boxes: GiftBox[],
  budgetMin: number,
  budgetMax: number,
  allItems: InventoryItem[]
): GiftBox[] {
  return boxes.map(box => {
    const validation = validateBox(box, budgetMin, budgetMax, allItems);
    
    return {
      ...box,
      validation_status: validation.isValid ? "valid" : "invalid",
      validation_errors: validation.errors
    };
  });
}

/**
 * Rebuild a box if validation fails
 * This is a simplified version - in production, you'd have more sophisticated rebuilding logic
 */
export function rebuildBox(
  invalidBox: GiftBox,
  eligibleItems: InventoryItem[],
  budgetMin: number,
  budgetMax: number
): GiftBox | null {
  // For now, we'll mark it for regeneration
  // In a full implementation, you'd have logic to swap out problematic items
  return null; // Signal that box needs to be regenerated
}

