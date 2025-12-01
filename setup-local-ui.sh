#!/bin/bash
# Bash script to set up local Agent Chat UI
# Run this script from the project root directory

echo "🚀 Setting up Local Agent Chat UI..."
echo ""

# Check if we're in the right directory
if [ ! -f "package.json" ]; then
    echo "❌ Error: Please run this script from the project root directory"
    exit 1
fi

# Navigate to parent directory
cd ..

# Check if agent-chat-ui already exists
if [ -d "agent-chat-ui" ]; then
    echo "⚠️  agent-chat-ui directory already exists"
    read -p "Do you want to remove it and create a fresh one? (y/n) " overwrite
    if [ "$overwrite" = "y" ] || [ "$overwrite" = "Y" ]; then
        rm -rf agent-chat-ui
        echo "✅ Removed existing agent-chat-ui directory"
    else
        echo "ℹ️  Using existing agent-chat-ui directory"
        cd agent-chat-ui
        echo ""
        echo "✅ Setup complete! To start the UI:"
        echo "   cd agent-chat-ui"
        echo "   pnpm install"
        echo "   pnpm dev"
        echo ""
        echo "Then start your agent server in another terminal:"
        echo "   cd 'ai cto'"
        echo "   npm run agent-server"
        exit 0
    fi
fi

# Create Agent Chat UI project
echo "📦 Creating Agent Chat UI project..."
npx create-agent-chat-app --project-name agent-chat-ui

if [ $? -ne 0 ]; then
    echo "❌ Error creating Agent Chat UI project"
    exit 1
fi

# Navigate to the new directory
cd agent-chat-ui

# Check if pnpm is available
if command -v pnpm &> /dev/null; then
    echo "📥 Installing dependencies with pnpm..."
    pnpm install
    PACKAGE_MANAGER="pnpm"
else
    echo "📥 Installing dependencies with npm..."
    npm install
    PACKAGE_MANAGER="npm"
fi

if [ $? -ne 0 ]; then
    echo "❌ Error installing dependencies"
    exit 1
fi

echo ""
echo "✅ Local Agent Chat UI setup complete!"
echo ""
echo "📋 Next steps:"
echo ""
echo "1. Start the Agent Server (in one terminal):"
echo "   cd 'ai cto'"
echo "   npm run agent-server"
echo ""
echo "2. Start the Agent Chat UI (in another terminal):"
echo "   cd agent-chat-ui"
if [ "$PACKAGE_MANAGER" = "pnpm" ]; then
    echo "   pnpm dev"
else
    echo "   npm run dev"
fi
echo ""
echo "3. Configure the connection:"
echo "   - Graph ID: scope-review-agent"
echo "   - Deployment URL: http://localhost:2024"
echo ""
echo "4. Start chatting with your agent! 🎉"

