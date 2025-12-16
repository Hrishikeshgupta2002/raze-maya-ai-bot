/**
 * CLI Utilities Module
 * Rich formatting and display utilities for command-line interface
 * Separated from main application logic for modularity
 */

import chalk from "chalk";
import boxen from "boxen";
import Table from "cli-table3";
import figlet from "figlet";

/**
 * Display welcome banner for CLI
 */
export async function showWelcome(): Promise<void> {
    console.clear();
    const title = await new Promise<string>((resolve) => {
        figlet("Gift Box Curator", { font: "Big" }, (err, data) => {
            resolve(err ? "Gift Box Curator" : data || "Gift Box Curator");
        });
    });

    console.log(chalk.cyan(title));
    console.log(chalk.gray("=".repeat(50)));

    const welcomeBox = boxen(
        chalk.bold.white("🎁 Gift Box Curation System - Expert-Level Gift Selection\n\n") +
        chalk.white("Create the perfect personalized gift box with AI-powered curation.\n") +
        chalk.white("I'll help you find the ideal gifts for any occasion, relationship, and budget.\n\n") +
        chalk.cyan("✨ Features:\n") +
        chalk.white("  • 9-step intelligent curation workflow\n") +
        chalk.white("  • 200+ gift options across all categories\n") +
        chalk.white("  • Personalized recommendations\n") +
        chalk.white("  • Budget-optimized selections\n") +
        chalk.white("  • Dietary and constraint filtering\n\n") +
        chalk.yellow("💡 Ready to create the perfect gift?"),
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

/**
 * Format AI response content for CLI display
 */
export function formatAIResponse(content: string): string {
    // Clean up the content
    let formatted = content
        .replace(/\n{3,}/g, '\n\n')  // Remove excessive newlines
        .trim();

    // Format JSON objects
    formatted = formatJSONInContent(formatted);

    // Format tables
    formatted = formatTablesInContent(formatted);

    // Add markdown formatting
    formatted = formatMarkdown(formatted);

    return formatted;
}

/**
 * Format JSON objects in content
 */
function formatJSONInContent(content: string): string {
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

/**
 * Format tables in content
 */
function formatTablesInContent(content: string): string {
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
                const tableOutput = createFormattedTable(tableHeaders, tableRows);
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
        const tableOutput = createFormattedTable(tableHeaders, tableRows);
        formattedLines.push(tableOutput);
    }

    return formattedLines.join('\n');
}

/**
 * Create a formatted table from headers and rows
 */
function createFormattedTable(headers: string[], rows: string[][]): string {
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

/**
 * Format markdown in content
 */
function formatMarkdown(content: string): string {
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

/**
 * Show thinking animation
 */
export function showThinkingAnimation() {
    const frames = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];
    let i = 0;
    const interval = setInterval(() => {
        process.stdout.write(`\r${chalk.cyan(frames[i])} ${chalk.bold('Maya is thinking...')}`);
        i = (i + 1) % frames.length;
    }, 100);

    return {
        stop: () => {
            clearInterval(interval);
            process.stdout.write('\r' + ' '.repeat(40) + '\r');
        }
    };
}

