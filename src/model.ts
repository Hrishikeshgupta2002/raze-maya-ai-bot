/**
 * LLM Model Configuration
 * Centralized model setup with environment variable support
 */

import { ChatOpenAI } from "@langchain/openai";
import dotenv from "dotenv";
import { OLLAMA_CONFIG, LLM_CONFIG, ENV_VARS } from "./constants.js";

dotenv.config();

/**
 * Create and configure the LLM model
 * Uses Ollama by default with OpenAI-compatible API
 */
export function createModel(config?: {
    model?: string;
    baseURL?: string;
    apiKey?: string;
    temperature?: number;
    maxTokens?: number;
    timeout?: number;
    maxRetries?: number;
}): ChatOpenAI {
    return new ChatOpenAI({
        model: config?.model || process.env[ENV_VARS.OPENAI_MODEL] || OLLAMA_CONFIG.DEFAULT_MODEL,
        configuration: {
            baseURL: config?.baseURL || process.env[ENV_VARS.OLLAMA_BASE_URL] || OLLAMA_CONFIG.DEFAULT_BASE_URL,
        },
        apiKey: config?.apiKey || process.env[ENV_VARS.OLLAMA_API_KEY] || OLLAMA_CONFIG.DEFAULT_API_KEY,
        temperature: config?.temperature ?? LLM_CONFIG.DEFAULT_TEMPERATURE,
        maxTokens: config?.maxTokens ?? LLM_CONFIG.DEFAULT_MAX_TOKENS,
        timeout: config?.timeout ?? LLM_CONFIG.DEFAULT_TIMEOUT,
        maxRetries: config?.maxRetries ?? LLM_CONFIG.DEFAULT_MAX_RETRIES,
    });
}

/**
 * Default model instance
 * Can be overridden by importing createModel and creating a custom instance
 */
export const model = createModel();

// Log model configuration on startup
console.log(`🤖 Model: ${process.env[ENV_VARS.OPENAI_MODEL] || OLLAMA_CONFIG.DEFAULT_MODEL}`);
console.log(`🌐 Base URL: ${process.env[ENV_VARS.OLLAMA_BASE_URL] || OLLAMA_CONFIG.DEFAULT_BASE_URL}`);
