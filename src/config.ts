/**
 * Centralized Configuration System
 * Provides dynamic path resolution for cross-platform compatibility
 * Supports environment variables and intelligent defaults
 */

import * as path from "path";
import * as fs from "fs";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Get the project root directory (where package.json is located)
export function getProjectRoot(): string {
    let currentDir = __dirname;

    // Walk up directories until we find package.json
    while (currentDir !== path.dirname(currentDir)) {
        if (fs.existsSync(path.join(currentDir, 'package.json'))) {
            return currentDir;
        }
        currentDir = path.dirname(currentDir);
    }

    // Fallback to current working directory if package.json not found
    return process.cwd();
}

// Configuration interface
export interface ProjectPaths {
    projectRoot: string;
    dataDir: string;
    outputDir: string;
    logsDir: string;
    publicDir: string;
    chatbotUiDir: string;
}

// Get configuration with environment variable support
export function getConfig(): ProjectPaths {
    const projectRoot = getProjectRoot();

    return {
        projectRoot,
        dataDir: process.env.DATA_DIR || path.join(projectRoot, 'data'),
        outputDir: process.env.OUTPUT_DIR || projectRoot,
        logsDir: process.env.LOGS_DIR || projectRoot,
        publicDir: process.env.PUBLIC_DIR || path.join(projectRoot, 'public'),
        chatbotUiDir: process.env.CHATBOT_UI_DIR || path.join(projectRoot, 'chatbot-ui', 'my-app')
    };
}

// Path resolution functions
export const paths = {
    // Data files
    transcript: () => path.join(getConfig().outputDir, 'transcript.txt'),
    transcriptScopeOutput: () => path.join(getConfig().outputDir, 'transcript_scope_output.json'),
    userFlowRawResponse: () => path.join(getConfig().outputDir, 'user_flow_raw_response.json'),
    userFlowParsedData: () => path.join(getConfig().outputDir, 'user_flow_parsed_data.json'),

    // Schema files
    mainMd: () => path.join(getConfig().outputDir, 'main.md'),

    // Log files
    escalationsLog: () => path.join(getConfig().logsDir, 'escalations.log'),

    // Directories
    public: () => getConfig().publicDir,
    chatbotUi: () => getConfig().chatbotUiDir,

    // Configuration access
    getConfig: () => getConfig(),

    // Utility functions
    ensureDirectoryExists: (dirPath: string): void => {
        if (!fs.existsSync(dirPath)) {
            fs.mkdirSync(dirPath, { recursive: true });
        }
    },

    resolveRelativeToProject: (relativePath: string): string => {
        return path.join(getConfig().projectRoot, relativePath);
    }
};

// Export default config
export default getConfig();
