# AI CTO - LangChain Schema Generation

This project uses LangChain and Google's Gemini to generate domain schemas from technical specifications and extract structured information from user messages.

## Overview

The implementation uses:
1. **LangChain Agents** to analyze technical documentation (main.md)
2. **Google's Gemini** to generate structured schemas from documentation
3. **Schema-based Extraction** to process user messages and identify missing information

## Files

- `src/schema_generator.ts`: Generates domain schemas from main.md using LangChain
- `src/schema_extractor.ts`: Extracts structured information from user messages using generated schemas
- `src/complete_workflow.ts`: Combines schema generation and extraction in a complete workflow
- `src/test_workflow.ts`: Test script demonstrating the complete workflow

## Prerequisites

Make sure you have:
1. Node.js installed
2. Google Generative AI API key set in your environment variables:
   ```bash
   export GOOGLE_GENERATIVE_AI_API_KEY=your_api_key_here
   ```

## Usage

To generate a domain schema from main.md:

```bash
npm run generate-schema-from-md
```

To run the complete workflow with test user messages:

```bash
tsx src/test_workflow.ts
```

## Workflow Process

1. **Schema Generation**: The system reads `main.md` and uses Gemini to generate a comprehensive domain schema
2. **User Message Processing**: User messages are analyzed using the generated schema
3. **Information Extraction**: Structured data is extracted from user messages
4. **Gap Analysis**: The system identifies missing information based on the schema

## Architecture Benefits

- **AI-Powered Parsing**: Uses advanced LLMs to understand complex technical documentation
- **Structured Output**: Generates consistent, usable schemas from unstructured text
- **Adaptive Extraction**: Uses the generated schema to intelligently extract information
- **Gap Identification**: Automatically identifies what information is missing

## Agent Chat UI

This project now supports the LangChain Agent Chat UI for an enhanced conversational experience!

### Quick Start (Local Setup)

1. **Set up Local Agent Chat UI:**
   ```bash
   # Windows (PowerShell)
   .\setup-local-ui.ps1
   
   # Linux/Mac (Bash)
   chmod +x setup-local-ui.sh
   ./setup-local-ui.sh
   ```
   
   Or manually:
   ```bash
   cd ..
   npx create-agent-chat-app --project-name agent-chat-ui
   cd agent-chat-ui
   pnpm install  # or npm install
   ```

2. **Start the Agent Server (Terminal 1):**
   ```bash
   npm run agent-server
   ```

3. **Start the Agent Chat UI (Terminal 2):**
   ```bash
   cd agent-chat-ui
   pnpm dev  # or npm run dev
   ```

4. **Configure Connection:**
   - Open `http://localhost:3000` in your browser
   - Graph ID: `scope-review-agent`
   - Deployment URL: `http://localhost:2024`

5. **Start Chatting!**

### Alternative: Using Hosted UI

If you prefer the hosted version:
- Visit [https://agentchat.vercel.app](https://agentchat.vercel.app)
- Use the same configuration as above

For detailed setup instructions, see:
- [LOCAL_UI_SETUP.md](./LOCAL_UI_SETUP.md) - Complete local setup guide
- [AGENT_CHAT_UI_SETUP.md](./AGENT_CHAT_UI_SETUP.md) - General setup information

## Available Scripts

- `npm start` - Run the chatbot in CLI mode
- `npm run agent-server` - Start the LangChain Agent Server for Agent Chat UI
- `npm run scope-transcript` - Process transcript.txt and generate scope analysis
- `npm run ui` - Start the web UI for viewing analysis results
- `npm run generate-prd` - Generate PRD.md from transcript_scope_output.json