/**
 * Web Server for Transcript Analysis UI
 * Serves a beautiful UI to view transcript analysis results
 */

import express, { Request, Response } from "express";
import * as fs from "fs";
import * as path from "path";
import { fileURLToPath } from "url";
import { dirname } from "path";
import { spawn } from "child_process";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(express.json());
app.use(express.static(path.join(__dirname, "../public")));

// API endpoint to get analysis results
app.get("/api/analysis", (req: Request, res: Response) => {
    try {
        const outputPath = path.join(process.cwd(), "transcript_scope_output.json");
        
        if (!fs.existsSync(outputPath)) {
            return res.status(404).json({ 
                error: "Analysis not found. Please run 'npm run scope-transcript' first." 
            });
        }

        const data = JSON.parse(fs.readFileSync(outputPath, "utf-8"));
        res.json(data);
    } catch (error) {
        console.error("Error reading analysis:", error);
        res.status(500).json({ 
            error: "Failed to read analysis file",
            details: error instanceof Error ? error.message : String(error)
        });
    }
});

// API endpoint to get transcript
app.get("/api/transcript", (req: Request, res: Response) => {
    try {
        const transcriptPath = path.join(process.cwd(), "transcript.txt");
        
        if (!fs.existsSync(transcriptPath)) {
            return res.status(404).json({ 
                error: "Transcript not found." 
            });
        }

        const transcript = fs.readFileSync(transcriptPath, "utf-8");
        res.json({ transcript });
    } catch (error) {
        console.error("Error reading transcript:", error);
        res.status(500).json({ 
            error: "Failed to read transcript file",
            details: error instanceof Error ? error.message : String(error)
        });
    }
});

// API endpoint to save transcript and trigger analysis
app.post("/api/analyze", async (req: Request, res: Response) => {
    try {
        const { transcript } = req.body;
        
        if (!transcript || transcript.trim().length === 0) {
            return res.status(400).json({ 
                error: "Transcript is required and cannot be empty." 
            });
        }

        // Save transcript to file
        const transcriptPath = path.join(process.cwd(), "transcript.txt");
        fs.writeFileSync(transcriptPath, transcript, "utf-8");
        
        // Trigger analysis in background
        res.json({ 
            message: "Transcript saved. Analysis started.",
            status: "processing"
        });
        
        // Run analysis in background (non-blocking)
        runAnalysis();
        
    } catch (error) {
        console.error("Error saving transcript:", error);
        res.status(500).json({ 
            error: "Failed to save transcript",
            details: error instanceof Error ? error.message : String(error)
        });
    }
});

// API endpoint to check analysis status
app.get("/api/analysis/status", (req: Request, res: Response) => {
    try {
        const outputPath = path.join(process.cwd(), "transcript_scope_output.json");
        const exists = fs.existsSync(outputPath);
        
        if (exists) {
            const stats = fs.statSync(outputPath);
            res.json({ 
                status: "complete",
                lastModified: stats.mtime.toISOString()
            });
        } else {
            res.json({ 
                status: "pending"
            });
        }
    } catch (error) {
        res.status(500).json({ 
            error: "Failed to check status",
            details: error instanceof Error ? error.message : String(error)
        });
    }
});

// Function to run analysis
function runAnalysis() {
    console.log("Starting transcript analysis...");
    const analysisProcess = spawn("npm", ["run", "scope-transcript"], {
        shell: true,
        stdio: "inherit",
        cwd: process.cwd()
    });
    
    analysisProcess.on("error", (error) => {
        console.error("Error running analysis:", error);
    });
    
    analysisProcess.on("exit", (code) => {
        if (code === 0) {
            console.log("Analysis completed successfully!");
        } else {
            console.error(`Analysis exited with code ${code}`);
        }
    });
}

// Serve the main page
app.get("/", (req: Request, res: Response) => {
    res.sendFile(path.join(__dirname, "../public/index.html"));
});

app.listen(PORT, () => {
    console.log(`\n🚀 Transcript Analysis UI running at http://localhost:${PORT}\n`);
    console.log(`📊 View your analysis results in the browser!\n`);
});

