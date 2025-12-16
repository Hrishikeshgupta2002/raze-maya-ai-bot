import { Annotation } from "@langchain/langgraph";
import { BaseMessage } from "@langchain/core/messages";
import { StoreAnnotation } from "./store.js";

export const AgentState = Annotation.Root({
  // Conversation history
  messages: Annotation<BaseMessage[]>({
    reducer: (x: BaseMessage[], y: BaseMessage[]) => x.concat(y),
  }),

  // Gift Box Curation - Input Understanding
  occasion: Annotation<string>(), // e.g., "birthday", "anniversary", "wedding"
  relationship: Annotation<string>(), // e.g., "spouse", "friend", "colleague", "parent"
  budget_min: Annotation<number>(),
  budget_max: Annotation<number>(),
  preferences: Annotation<string[]>(), // e.g., ["chocolate", "candles", "skincare", "tech"]
  tone: Annotation<string>(), // e.g., "luxury", "cute", "corporate", "romantic"
  constraints: Annotation<string[]>(), // e.g., ["no nuts", "vegan", "no perfume"]

  // Query Normalization
  normalized_intent: Annotation<any>(), // Structured intent object with canonical tags

  // Item Retrieval
  candidate_items: Annotation<any[]>(), // ~30-50 relevant items from inventory
  eligible_items: Annotation<any[]>(), // Items after hard filtering

  // Box Construction
  curated_boxes: Annotation<any[]>(), // Array of 3 box types (A, B, C)
  validated_boxes: Annotation<any[]>(), // Boxes after validation
  ranked_boxes: Annotation<any[]>(), // Top 2-3 boxes after scoring

  // Final Output
  final_boxes: Annotation<any[]>(), // Final curated gift boxes with names, items, prices, messages

  // Agentic Loop & Control
  current_phase: Annotation<string>(), // "input", "normalization", "retrieval", "filtering", "construction", "validation", "scoring", "output"
  missing_slots: Annotation<string[]>(),
  is_complete: Annotation<boolean>(),

  // Memory Store - properly integrate StoreAnnotation
  ...StoreAnnotation.spec,
});
