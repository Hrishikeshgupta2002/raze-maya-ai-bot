/**
 * Application Constants
 * Centralized configuration constants for the gift box curation system
 * All default values and configuration constants should be defined here
 */

/**
 * Default server configuration
 */
export const SERVER_CONFIG = {
  DEFAULT_PORT: 2024,
  DEFAULT_HOST: 'localhost',
} as const;

/**
 * Default Ollama configuration
 */
export const OLLAMA_CONFIG = {
  DEFAULT_URL: 'http://localhost:11434',
  DEFAULT_BASE_URL: 'http://localhost:11434/v1',
  DEFAULT_API_KEY: 'ollama',
  DEFAULT_MODEL: 'gpt-oss:120b-cloud',
  EMBEDDING_MODEL: 'embeddinggemma',
} as const;

/**
 * Default LLM configuration
 */
export const LLM_CONFIG = {
  DEFAULT_TEMPERATURE: 0.1,
  DEFAULT_MAX_TOKENS: 8192,
  DEFAULT_TIMEOUT: 600000, // 10 minutes
  DEFAULT_MAX_RETRIES: 3,
} as const;

/**
 * Vector search configuration
 */
export const VECTOR_SEARCH_CONFIG = {
  DEFAULT_MATCH_THRESHOLD: 0.3,
  DEFAULT_MATCH_COUNT: 30,
  EMBEDDING_DIMENSIONS: 768,
} as const;

/**
 * Gift box curation configuration
 */
export const GIFT_BOX_CONFIG = {
  MIN_ITEMS_PER_BOX: 3,
  MAX_ITEMS_PER_BOX: 5,
  DEFAULT_BOX_COUNT: 3,
} as const;

/**
 * Environment variable names
 */
export const ENV_VARS = {
  SUPABASE_URL: 'SUPABASE_URL',
  SUPABASE_ANON_KEY: 'SUPABASE_ANON_KEY',
  SUPABASE_SERVICE_ROLE_KEY: 'SUPABASE_SERVICE_ROLE_KEY',
  OLLAMA_URL: 'OLLAMA_URL',
  OLLAMA_BASE_URL: 'OLLAMA_BASE_URL',
  OLLAMA_API_KEY: 'OLLAMA_API_KEY',
  OPENAI_MODEL: 'OPENAI_MODEL',
  GEMINI_API_KEY: 'GEMINI_API_KEY',
  GOOGLE_GENERATIVE_AI_API_KEY: 'GOOGLE_GENERATIVE_AI_API_KEY',
  AGENT_PORT: 'AGENT_PORT',
  DATA_DIR: 'DATA_DIR',
  OUTPUT_DIR: 'OUTPUT_DIR',
  LOGS_DIR: 'LOGS_DIR',
  PUBLIC_DIR: 'PUBLIC_DIR',
  CHATBOT_UI_DIR: 'CHATBOT_UI_DIR',
} as const;

