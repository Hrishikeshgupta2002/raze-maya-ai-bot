import { Annotation } from "@langchain/langgraph";
export const AgentState = Annotation.Root({
    // Conversation history
    messages: Annotation({
        reducer: (x, y) => x.concat(y),
    }),
    // Project Basics
    project_name: Annotation(),
    primary_contact: Annotation(),
    // Problem
    problem_statement: Annotation(),
    impact: Annotation(),
    success_metrics: Annotation(),
    // Users
    users: Annotation(),
    // Requirements
    must_have_features: Annotation(),
    nice_to_have_features: Annotation(),
    // Non-Functional
    performance_requirements: Annotation(),
    security_requirements: Annotation(),
    compliance_requirements: Annotation(),
    roles: Annotation(),
    // Constraints
    timeline: Annotation(),
    budget: Annotation(),
    tech_stack: Annotation(),
    integrations: Annotation(),
    // Data
    available_data: Annotation(),
    // Approvals
    decision_maker: Annotation(),
    // Generated Artifacts
    user_stories: Annotation(),
    scope_v0_table: Annotation(), // List of objects
    out_of_scope: Annotation(),
    assumptions: Annotation(),
    // Agentic Loop & Control
    current_phase: Annotation(), // "anchor", "requirements", "finalization", etc.
    missing_slots: Annotation(),
    scope_quality_report: Annotation(),
    is_complete: Annotation(),
});
//# sourceMappingURL=state.js.map