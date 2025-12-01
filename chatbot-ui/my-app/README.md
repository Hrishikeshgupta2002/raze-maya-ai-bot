# Assistant UI - Scope Review Agent

This is the [assistant-ui](https://github.com/Yonom/assistant-ui) starter project configured to connect to the Scope Review Agent server.

## Getting Started

1. **Make sure your agent server is running:**
   ```bash
   # In the main project directory
   cd "C:\Users\hrish\OneDrive\Desktop\ai cto"
   npm run agent-server
   ```

2. **Configure the agent server URL (optional):**
   
   The default is `http://localhost:2024`. To change it, edit `.env.local`:
   ```
   AGENT_SERVER_URL=http://localhost:2024
   ```

3. **Run the development server:**
   ```bash
   cd chatbot-ui/my-app
   npm run dev
   # or
   pnpm dev
   # or
   yarn dev
   ```

4. **Open your browser:**
   
   Navigate to [http://localhost:3000](http://localhost:3000) to see the assistant UI.

## Configuration

The assistant UI connects to your agent server at `http://localhost:2024/chat` by default.

The API route at `app/api/chat/route.ts` proxies requests to your agent server and converts the response format to work with assistant-ui.

## Features

- ✅ Beautiful Claude-like UI
- ✅ Thread management
- ✅ Markdown support
- ✅ Real-time streaming
- ✅ Connected to your Scope Review Agent

## Troubleshooting

If you see connection errors:
1. Ensure the agent server is running: `npm run agent-server`
2. Check that the server is accessible at `http://localhost:2024`
3. Verify the `AGENT_SERVER_URL` in `.env.local` matches your server
