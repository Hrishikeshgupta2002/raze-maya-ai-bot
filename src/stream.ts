// Simple stream writer for real-time feedback
export class StreamWriter {
    private callbacks: Array<(data: string) => void> = [];

    // Register a callback to receive stream data
    onMessage(callback: (data: string) => void) {
        this.callbacks.push(callback);
    }

    // Write data to all registered callbacks
    async write(data: string): Promise<void> {
        // Send to all callbacks
        for (const callback of this.callbacks) {
            try {
                callback(data);
            } catch (error) {
                console.error("Error in stream callback:", error);
            }
        }
        
        // Also log to console for debugging
        console.log("[Stream]", data);
    }

    // Clear all callbacks
    clear() {
        this.callbacks = [];
    }
}

// Create a singleton instance
export const streamWriter = new StreamWriter();