import { Annotation } from "@langchain/langgraph";
import { StoreAnnotation } from "./store.js";
export const AgentState = Annotation.Root({
    // Conversation history
    messages: Annotation({
        reducer: (x, y) => x.concat(y),
    }),
    // Gift Box Curation - Input Understanding
    occasion: Annotation(), // e.g., "birthday", "anniversary", "wedding"
    relationship: Annotation(), // e.g., "spouse", "friend", "colleague", "parent"
    budget_min: Annotation(),
    budget_max: Annotation(),
    preferences: Annotation(), // e.g., ["chocolate", "candles", "skincare", "tech"]
    tone: Annotation(), // e.g., "luxury", "cute", "corporate", "romantic"
    constraints: Annotation(), // e.g., ["no nuts", "vegan", "no perfume"]
    // Query Normalization
    normalized_intent: Annotation(), // Structured intent object with canonical tags
    // Item Retrieval
    candidate_items: Annotation(), // ~30-50 relevant items from inventory
    eligible_items: Annotation(), // Items after hard filtering
    // Box Construction
    curated_boxes: Annotation(), // Array of 3 box types (A, B, C)
    validated_boxes: Annotation(), // Boxes after validation
    ranked_boxes: Annotation(), // Top 2-3 boxes after scoring
    // Final Output
    final_boxes: Annotation(), // Final curated gift boxes with names, items, prices, messages
    // Agentic Loop & Control
    current_phase: Annotation(), // "input", "normalization", "retrieval", "filtering", "construction", "validation", "scoring", "output"
    missing_slots: Annotation(),
    is_complete: Annotation(),
    // Memory Store - properly integrate StoreAnnotation
    ...StoreAnnotation.spec,
});
//# sourceMappingURL=state.js.map