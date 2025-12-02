import { Annotation } from "@langchain/langgraph";
import { BaseMessage } from "@langchain/core/messages";
import { StoreAnnotation } from "./store.js";

export const AgentState = Annotation.Root({
  // Conversation history
  messages: Annotation<BaseMessage[]>({
    reducer: (x, y) => x.concat(y),
  }),

  // Project Basics
  project_name: Annotation<string>(),
  primary_contact: Annotation<string>(),

  // Problem
  problem_statement: Annotation<string>(),
  impact: Annotation<string>(),
  success_metrics: Annotation<string>(),

  // Users
  users: Annotation<any[]>(), // Can be strings or objects with description/role

  // Requirements
  must_have_features: Annotation<string[]>(),
  nice_to_have_features: Annotation<string[]>(),

  // Non-Functional
  performance_requirements: Annotation<string[]>(),
  security_requirements: Annotation<string[]>(),
  compliance_requirements: Annotation<string[]>(),
  roles: Annotation<any[]>(), // Can be strings or objects with description/role

  // Constraints
  timeline: Annotation<string>(),
  budget: Annotation<string>(),
  tech_stack: Annotation<string[]>(),
  integrations: Annotation<string[]>(),

  // Data
  available_data: Annotation<string>(),

  // Approvals
  decision_maker: Annotation<string>(),

  // Generated Artifacts
  user_stories: Annotation<string[]>(),
  scope_v0_table: Annotation<any>(), // Can be array of objects or markdown string
  out_of_scope: Annotation<string[]>(),
  assumptions: Annotation<string[]>(),
  full_prd: Annotation<string>(),

  // Agentic Loop & Control
  current_phase: Annotation<string>(), // "anchor", "requirements", "finalization", etc.
  missing_slots: Annotation<string[]>(),
  scope_quality_report: Annotation<string>(),
  is_complete: Annotation<boolean>(),

  // Memory Store - properly integrate StoreAnnotation
  ...StoreAnnotation.spec,
});
