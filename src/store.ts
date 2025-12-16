import { Annotation } from "@langchain/langgraph";

// Simple in-memory store for persistent data access
class InMemoryStore {
    private data: Map<string, any> = new Map();

    async get(key: string): Promise<any> {
        return this.data.get(key);
    }

    async set(key: string, value: any): Promise<void> {
        this.data.set(key, value);
    }

    async delete(key: string): Promise<void> {
        this.data.delete(key);
    }

    async listKeys(): Promise<string[]> {
        return Array.from(this.data.keys());
    }
}

// Create a singleton instance
export const store = new InMemoryStore();

// Store annotation for use in AgentState
export const StoreAnnotation = Annotation.Root({
    store: Annotation<InMemoryStore>({
        reducer: (x, y) => y,
        default: () => store
    })
});