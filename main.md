# **Agentic Scoping Chatbot — Technical & Architecture Document**

This document provides a full, production-ready specification for building a **LangChain-powered Agentic Scoping Chatbot** that converts vague client inputs into structured project scopes. It includes architecture, flow logic, tools, memory, and an optional self-improving agentic loop.

---

# **1. Overview**

Clients often provide unclear, incomplete, or ambiguous details when describing a new technical project. This chatbot guides them through a structured discovery process, captures all necessary details, and generates a complete and defensible project scope.

The chatbot asks targeted questions, identifies missing information, probes deeper when responses are vague, and ultimately produces:

* Problem statement
* Key objectives
* User stories
* In-scope features
* Out-of-scope features
* Constraints
* Integrations
* Assumptions
* Scope V0 table
* Exportable summary (JSON/Doc/PDF)

This assistant components combine conversational reasoning, tool usage, memory, and an automated agentic loop to refine scope quality.

---

# **2. High-Level Architecture**

## **2.1 System Components**

1. **LLM (Conversational Brain)**

   * Handles dialogue
   * Infers missing context
   * Probes vague answers
   * Decides when to call tools

2. **Memory Layer**

   * Stores all captured project information
   * Tracks missing slots
   * Maintains long-turn continuity

3. **Tools Layer** (Server-side functions)

   * Generate Scope V0
   * Generate user stories
   * Export document
   * Evaluate scope quality (Agentic Loop)
   * Human handoff

4. **Agent Controller** (LangChain Agent)

   * Uses ReAct reasoning
   * Chooses next steps (ask, probe, finalize, escalate)
   * Decides when all required slots are filled

5. **Agentic Loop Subsystem** (Optional but recommended)

   * Re-checks scope quality
   * Identifies gaps
   * Asks additional questions to fill gaps
   * Improves output iteratively

---

# **3. Required Slots/Information to Capture**

These represent the minimum data required for accurate scoping.

| Category                | Fields                                           |
| ----------------------- | ------------------------------------------------ |
| Project Basics          | Project name, Primary contact                    |
| Problem                 | Problem statement, Impact, Success metrics       |
| Users                   | Primary and secondary user groups                |
| Functional Requirements | Must-have features, Nice-to-have features        |
| Non-Functional          | Performance, security, uptime, roles, compliance |
| Constraints             | Budget, timeline, tech stack, integrations       |
| Data                    | Available data, data formats, data ownership     |
| Approvals               | Key decision-maker, approval workflow            |
| MVP Definition          | The exact feature set included in MVP            |

---

# **4. Conversation Flow Design**

## **4.1 Start Session**

* Bot greets user
* Collects basic project details:

  * Project name
  * Contact person
  * High-level description

## **4.2 Anchor Problem Phase**

Bot focuses on understanding the core problem before discussing solutions.

* "What pain are we solving?"
* "Who is affected by this problem?"
* "What breaks today without this solution?"
* "What does success look like?"

## **4.3 Requirements Collection Phase**

Information is grouped into 3 buckets.

### **Bucket A — Functional**

* Core user flows
* Must-have features
* Nice-to-have features

### **Bucket B — Non-Functional**

* Security needs
* Roles/permissions
* Performance expectations
* Compliance constraints

### **Bucket C — Constraints**

* Timeline
* Budget
* Integrations
* Tech stack

If user responds vaguely:

* Bot asks follow-up clarification questions.

## **4.4 User Story Generation Phase**

Bot converts narrative requirements into structured stories.

* "As a [user], I want [action], so that [benefit]."

## **4.5 Scope V0 Generation Phase**

Once minimum slots are filled, bot calls a tool to generate:

* A Scope V0 table
* In-scope list
* Out-of-scope list
* Dependencies
* Open questions
* Assumptions

## **4.6 Finalization Phase**

Bot verifies:

* "Is this correct?"
* "Do you want to add or remove anything?"
* "Should I export this as a document?"

## **4.7 Export Phase**

Bot generates:

* JSON
* PDF / Doc
* Google Doc link

## **4.8 Human Handoff (Optional)**

Triggered when:

* Compliance/legal questions appear
* User asks for fixed estimates without constraints
* User refuses to give required details after 3 attempts

---

# **5. LangChain Agent Structure**

## **5.1 Tools to Register**

### **Tool 1 — generate_scope_v0**

Input: All captured slots
Output: Table with modules, features, dependencies, risks

### **Tool 2 — generate_user_stories**

Input: Feature list
Output: User stories list

### **Tool 3 — export_document**

Input: Full scope
Output: Google Doc/PDF

### **Tool 4 — evaluate_scope_quality (Agentic Loop)**

Input: Scope V0
Output: List of gaps, contradictions, missing details

### **Tool 5 — escalate_to_human**

Input: Project context
Output: Alert to PM

---

# **6. Agentic Loop Design**

The agentic loop improves scope quality autonomously.

## **6.1 Loop Steps**

1. Generate Scope V0
2. Pass it to the "Evaluator Agent"
3. Evaluator identifies:

   * Missing requirements
   * Ambiguities
   * Contradictions
   * High-risk assumptions
4. Evaluator outputs: "Needed clarifications"
5. Bot asks user those questions
6. Bot updates memory and regenerates improved Scope V0
7. Repeat until evaluator returns: "Scope is complete and stable"

## **6.2 Evaluator Prompt (Simplified)**

* "Read this scope draft. Identify missing details, unclear items, contradictions, and risks. Do not rewrite. Only list gaps."

## **6.3 Benefits of Agentic Loop**

* Eliminates human oversight on simple gaps
* Improves scope consistency and quality
* Forces completeness before exporting

---

# **7. Technical Architecture Diagram (Textual)**

```
User → LLM (Chat Layer)
     → Memory Store (Slot Storage)
     → Agent (ReAct/Tool Calling)
         ↳ Tool: generate_scope_v0
         ↳ Tool: generate_user_stories
         ↳ Tool: evaluate_scope_quality (Agentic Loop)
         ↳ Tool: export_document
         ↳ Tool: escalate_to_human
     → Agentic Loop Controller
     → Final Scope Output → User
```

---

# **8. Data Model for Scope Storage**

```
project_name: str
problem_statement: str
objectives: list[str]
users: list[str]
must_have_features: list[str]
nice_to_have_features: list[str]
constraints:
  - timeline
  - budget
  - integrations
  - tech_stack
non_functional:
  - performance
  - compliance
  - roles
  - security
user_stories: list[str]
scope_v0_table: list[dict]
out_of_scope: list[str]
assumptions: list[str]
```

---

# **9. Example Messages from the Bot**

* "Tell me the core problem we’re solving. Don’t describe a solution yet."
* "When you say automation, do you mean workflow automation or AI-based task execution?"
* "I see a contradiction between the timeline and required integrations. Can you clarify?"
* "I’ve generated Scope V0. Shall I refine it or export it?"

---

# **10. Testing Checklist**

* [ ] All slots captured across multiple turns
* [ ] Vague answers trigger clarifying probes
* [ ] Scope V0 generated accurately
* [ ] Agentic loop identifies gaps
* [ ] Export functions produce correct files
* [ ] Human escalation triggers correctly

---

# **11. Final Notes**

This design enables a highly reliable scoping chatbot capable of handling vague or incomplete requirements. With the agentic loop, the system becomes self-correcting and consistently produces professional-grade scope documents without human intervention.

This specification is ready for engineering implementation using LangChain in Python/JS, FastAPI, or any backend setup.
