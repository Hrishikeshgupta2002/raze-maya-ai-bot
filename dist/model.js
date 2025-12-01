import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import * as dotenv from "dotenv";
dotenv.config();
export const model = new ChatGoogleGenerativeAI({
    model: "gemini-2.5-pro", // User requested model
    temperature: 0,
    maxOutputTokens: 8192,
});
//# sourceMappingURL=model.js.map