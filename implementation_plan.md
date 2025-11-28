# Implementation Plan: Agentic Scoping Chatbot

This plan outlines the steps to build the LangChain-powered Agentic Scoping Chatbot in TypeScript, following the provided architecture document.

## 1. Project Setup
- [ ] Initialize a new Node.js project with TypeScript.
- [ ] Install necessary dependencies:
    - `langchain`
    - `@langchain/core`
    - `@langchain/langgraph` (Crucial for the agentic loop and state management)
    - `@langchain/openai` (or compatible model provider)
    - `zod` (For schema validation)
    - `dotenv`
- [ ] Configure `tsconfig.json`.

## 2. Data Model & State Definition
- [ ] Define the `AgentState` interface matching the "Required Slots" and "Data Model" sections.
    - Project details (name, contact, etc.)
    - Requirements buckets (Functional, Non-Functional, Constraints)
    - Generated artifacts (Scope V0, User Stories, etc.)
    - Conversation history/messages.

## 3. Tool Implementation
- [ ] Implement the server-side tools as described:
    - `generate_scope_v0`: Uses LLM to structure collected data into a table.
    - `generate_user_stories`: Converts requirements to stories.
    - `export_document`: Mock implementation (or simple JSON/Markdown file write) for export.
    - `evaluate_scope_quality`: The critic for the agentic loop.
    - `escalate_to_human`: Flagging mechanism.

## 4. Agent Logic & Graph Construction (LangGraph)
- [ ] **Node: Conversation Manager**: Handles the main dialogue flow (Greeting -> Anchor Problem -> Requirements).
    - Uses an LLM to decide which "phase" of the conversation we are in and what information is missing.
- [ ] **Node: Tool Executor**: Executes the called tools.
- [ ] **Node: Evaluator (Agentic Loop)**:
    - Checks the output of `generate_scope_v0`.
    - If gaps are found -> transitions back to `Conversation Manager` with specific instructions to ask the user.
    - If good -> transitions to `Finalization`.

## 5. Main Execution Loop
- [ ] Create a simple CLI entry point (`index.ts`) to interact with the bot in the terminal for testing.

## 6. Refinement
- [ ] Ensure the "Tone" and "Probing" logic is part of the system prompt.
- [ ] Verify the "Human Handoff" triggers.
