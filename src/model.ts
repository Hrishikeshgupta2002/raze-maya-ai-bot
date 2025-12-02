import { ChatOpenAI } from "@langchain/openai";
import * as dotenv from "dotenv";

dotenv.config();

// Ollama provides OpenAI-compatible API
export const model = new ChatOpenAI({
    model: "gpt-oss:120b-cloud", // Ollama GPT OSS 120B Cloud model
    configuration: {
        baseURL: process.env.OLLAMA_BASE_URL || "http://localhost:11434/v1", // Ollama OpenAI-compatible endpoint
    },
    apiKey: process.env.OLLAMA_API_KEY || "ollama", // Ollama doesn't require a real API key, but LangChain expects one
    temperature: 0,
    maxTokens: 8192, // Context window size
    timeout: 300000, // 5 minutes timeout for large models (120B model may need more time)
    maxRetries: 2, // Retry failed requests up to 2 times
});
