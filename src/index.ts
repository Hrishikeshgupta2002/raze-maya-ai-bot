import { graph } from "./graph.js";
import { HumanMessage } from "@langchain/core/messages";
import * as readline from "readline";
import chalk from "chalk";
import boxen from "boxen";
import Table from "cli-table3";
import figlet from "figlet";
import * as fs from "fs";
import * as path from "path";

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

// Rich CLI Utilities
class RichCLI {
    static async showWelcome() {
        console.clear();
        const title = await new Promise<string>((resolve) => {
            figlet("AI CTO", { font: "Big" }, (err, data) => {
                resolve(err ? "AI CTO" : data || "AI CTO");
            });
        });

        console.log(chalk.cyan(title));
        console.log(chalk.gray("=".repeat(50)));

        const welcomeBox = boxen(
            chalk.bold.white("🤖 AI CTO by begig - Your Universal PRD Schema Generator\n\n") +
            chalk.white("Transform your ideas into comprehensive Product Requirements Documents with AI-powered analysis.\n\n") +
            chalk.cyan("About begig:\n") +
            chalk.white("begig is a freelancer tech marketplace connecting businesses with top technical talent.\n") +
            chalk.white("This tool helps you define precise project scope so you can find the perfect developers and designers.\n\n") +
            chalk.cyan("✨ Features:\n") +
            chalk.white("  • Intelligent project scoping\n") +
            chalk.white("  • Universal PRD schema generation\n") +
            chalk.white("  • Multi-agent collaboration\n") +
            chalk.white("  • Real-time validation\n\n") +
            chalk.yellow("💡 Ready to build something amazing?"),
            {
                padding: 1,
                margin: 1,
                borderStyle: 'round',
                borderColor: 'cyan',
                backgroundColor: '#001122'
            }
        );
        console.log(welcomeBox);
    }


    static async getLatestPRDLink(): Promise<string> {
        try {
            // Check for latest PRD file
            const files = fs.readdirSync('.');
            const prdFiles = files.filter(file =>
                file.startsWith('prd_') && file.endsWith('.md')
            ).sort().reverse();

            if (prdFiles.length > 0) {
                const latestPRD = prdFiles[0];
                const fullPath = path.resolve(latestPRD);
                return `file://${fullPath.replace(/\\/g, '/')}`;
            }

            // Fallback to PRD.md if no timestamped files
            if (fs.existsSync('PRD.md')) {
                return `file://${path.resolve('PRD.md').replace(/\\/g, '/')}`;
            }

            return 'No PRD generated yet';
        } catch (error) {
            return 'Unable to locate PRD file';
        }
    }

    static showPRDLink(link: string) {
        const prdBox = boxen(
            chalk.bold.green("📄 Latest PRD Generated!\n\n") +
            chalk.white("Your Product Requirements Document is ready:\n") +
            chalk.cyan(link) + "\n\n" +
            chalk.yellow("💡 Open this link in your browser to view the complete PRD"),
            {
                padding: 1,
                margin: 1,
                borderStyle: 'double',
                borderColor: 'green',
                backgroundColor: '#002200'
            }
        );
        console.log(prdBox);
    }


    static formatAIResponse(content: string): string {
        // Clean up the content
        let formatted = content
            .replace(/\n{3,}/g, '\n\n')  // Remove excessive newlines
            .trim();

        // Format JSON objects
        formatted = this.formatJSONInContent(formatted);

        // Format tables
        formatted = this.formatTablesInContent(formatted);

        // Add markdown formatting
        formatted = this.formatMarkdown(formatted);

        return formatted;
    }

    static formatJSONInContent(content: string): string {
        // Find JSON-like content and format it properly
        const jsonRegex = /\{[\s\S]*?\}|\[[\s\S]*?\]/g;
        return content.replace(jsonRegex, (match) => {
            try {
                const parsed = JSON.parse(match);
                const formatted = JSON.stringify(parsed, null, 2);

                // Create a box around the JSON
                const jsonBox = boxen(
                    chalk.gray(formatted),
                    {
                        padding: 1,
                        margin: { top: 1, bottom: 1 },
                        borderStyle: 'round',
                        borderColor: 'blue',
                        backgroundColor: '#000011',
                        title: '📋 JSON Data',
                        titleAlignment: 'center'
                    }
                );

                return '\n' + jsonBox + '\n';
            } catch (e) {
                // Not valid JSON, return as is
                return match;
            }
        });
    }

    static formatTablesInContent(content: string): string {
        const lines = content.split('\n');
        const formattedLines: string[] = [];
        let inTable = false;
        let tableRows: string[][] = [];
        let tableHeaders: string[] = [];

        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];

            // Check if this looks like a table row (contains | separators)
            if (line.includes('|') && line.split('|').length > 2) {
                const cells = line.split('|').map(cell => cell.trim()).filter(cell => cell.length > 0);

                if (!inTable) {
                    // Start of table - this should be headers
                    tableHeaders = cells;
                    inTable = true;
                } else if (cells.every(cell => cell.match(/^[-:\s]+$/))) {
                    // Separator row, skip it
                    continue;
                } else {
                    // Data row
                    tableRows.push(cells);
                }
            } else {
                // Not a table row
                if (inTable) {
                    // End of table, format it
                    const tableOutput = this.createFormattedTable(tableHeaders, tableRows);
                    formattedLines.push(tableOutput);
                    tableHeaders = [];
                    tableRows = [];
                    inTable = false;
                }
                formattedLines.push(line);
            }
        }

        // Handle table at end of content
        if (inTable) {
            const tableOutput = this.createFormattedTable(tableHeaders, tableRows);
            formattedLines.push(tableOutput);
        }

        return formattedLines.join('\n');
    }

    static createFormattedTable(headers: string[], rows: string[][]): string {
        if (headers.length === 0) return '';

        const table = new Table({
            head: headers.map(h => chalk.cyan.bold(h)),
            colWidths: headers.map(() => Math.max(15, ...headers.map(h => h.length))), // Auto-width based on content
            style: {
                head: ['cyan'],
                border: ['gray']
            }
        });

        rows.forEach(row => {
            table.push(row.map(cell => chalk.white(cell)));
        });

        return '\n' + table.toString() + '\n';
    }

    static formatMarkdown(content: string): string {
        let formatted = content;

        // Format bold text
        if (formatted.includes('**')) {
            formatted = formatted.replace(/\*\*(.*?)\*\*/g, chalk.bold.yellow('$1'));
        }

        // Format italic text
        if (formatted.includes('*')) {
            formatted = formatted.replace(/(?<!\*)\*(?!\*)([^*]+)\*/g, chalk.italic.cyan('$1'));
        }

        // Format headers
        formatted = formatted.replace(/^### (.*$)/gm, chalk.bold.magenta('$1'));
        formatted = formatted.replace(/^## (.*$)/gm, chalk.bold.blue('$1'));
        formatted = formatted.replace(/^# (.*$)/gm, chalk.bold.cyan('$1'));

        // Format code blocks
        formatted = formatted.replace(/```([\s\S]*?)```/g, (match, code) => {
            const codeBox = boxen(
                chalk.gray(code.trim()),
                {
                    padding: 1,
                    borderStyle: 'single',
                    borderColor: 'yellow',
                    backgroundColor: '#111111'
                }
            );
            return '\n' + codeBox + '\n';
        });

        // Format inline code
        formatted = formatted.replace(/`([^`]+)`/g, chalk.yellow.bgGray('$1'));

        // Format links
        formatted = formatted.replace(/\[([^\]]+)\]\(([^)]+)\)/g, chalk.blue.underline('$1'));

        return formatted;
    }

    static showThinkingAnimation() {
        const frames = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];
        let i = 0;
        const interval = setInterval(() => {
            process.stdout.write(`\r${chalk.cyan(frames[i])} ${chalk.bold('AI CTO is thinking...')}`);
            i = (i + 1) % frames.length;
        }, 100);

        return {
            stop: () => {
                clearInterval(interval);
                process.stdout.write('\r' + ' '.repeat(30) + '\r');
            }
        };
    }
}

// Main CLI Functions
async function startInteractiveChat() {
    console.log(chalk.bold.cyan("\n🚀 Starting Interactive Scoping Session"));
    console.log(chalk.gray("I'll help you define your project scope with intelligent questions.\n"));

    const config = {
        configurable: {
            thread_id: `cli-${Date.now()}`
        }
    };

    const askQuestion = () => {
        rl.question(chalk.bold.green("You: "), async (input) => {
            if (input.toLowerCase() === "exit" || input.toLowerCase() === "quit") {
                console.log(chalk.blue("\n👋 Thanks for using AI CTO!"));

                // Always show PRD link at the end
                const prdLink = await RichCLI.getLatestPRDLink();
                if (prdLink !== 'No PRD generated yet') {
                    RichCLI.showPRDLink(prdLink);
                }

                rl.close();
                return;
            }

            const thinking = RichCLI.showThinkingAnimation();

            try {
                const userMessage = new HumanMessage(input);
                const result = await graph.invoke({ messages: [userMessage] }, config);
                thinking.stop();

                const messages = result.messages || [];
                let lastAIMessage = null;

                // Find the last AI message
                for (let i = messages.length - 1; i >= 0; i--) {
                    const msg = messages[i];
                    if (!msg) continue;

                    let msgType: string | undefined;
                    try {
                        if (typeof msg._getType === 'function') {
                            msgType = msg._getType();
                        } else if (typeof (msg as any).getType === 'function') {
                            msgType = (msg as any).getType();
                        } else {
                            msgType = (msg as any).__type || (msg as any).type;
                        }
                    } catch (e) { }

                    if (msgType === "ai" || msgType === "AIMessage" || msgType === "assistant") {
                        lastAIMessage = msg;
                        break;
                    }
                }

                if (lastAIMessage) {
                    let content = "";

                    if (typeof lastAIMessage.content === 'string') {
                        content = lastAIMessage.content;
                    } else if (Array.isArray(lastAIMessage.content)) {
                        content = lastAIMessage.content
                            .map((item: any) => typeof item === 'string' ? item : item?.text || '')
                            .filter((s: string) => s && s.trim().length > 0)
                            .join('\n\n');
                    }

                    if (content && content.trim().length > 0) {
                        console.log(chalk.bold.magenta("\n🤖 AI CTO: "));
                        console.log(RichCLI.formatAIResponse(content));
                        console.log(); // Empty line for spacing
                    } else {
                        console.log(chalk.yellow("\n⚠️  Received empty response. The AI might be processing...\n"));
                    }
                } else {
                    console.log(chalk.yellow("\n⚠️  Could not extract AI response. Please try rephrasing your question.\n"));
                }

            } catch (error) {
                thinking.stop();
                console.error(chalk.red("\n❌ An error occurred:"), error instanceof Error ? error.message : String(error));
                console.log(chalk.yellow("\nPlease try again or type 'exit' to quit.\n"));
            }

            askQuestion();
        });
    };

    console.log(chalk.bold.magenta("🤖 AI CTO: ") + "Hello! I'm your AI CTO. I'll help you scope your project efficiently. What would you like to build?\n");
    askQuestion();
}


// Main CLI Function
async function main() {
    await RichCLI.showWelcome();
    await startInteractiveChat();
}

main().catch(console.error);
