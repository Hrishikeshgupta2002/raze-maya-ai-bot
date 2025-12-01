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