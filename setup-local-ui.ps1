# PowerShell script to set up local Agent Chat UI
# Run this script from the project root directory

Write-Host "🚀 Setting up Local Agent Chat UI..." -ForegroundColor Cyan
Write-Host ""

# Check if we're in the right directory
if (-not (Test-Path "package.json")) {
    Write-Host "❌ Error: Please run this script from the project root directory" -ForegroundColor Red
    exit 1
}

# Navigate to parent directory
$parentDir = Split-Path -Parent (Get-Location)
Set-Location $parentDir

# Check if agent-chat-ui already exists
if (Test-Path "agent-chat-ui") {
    Write-Host "⚠️  agent-chat-ui directory already exists" -ForegroundColor Yellow
    $overwrite = Read-Host "Do you want to remove it and create a fresh one? (y/n)"
    if ($overwrite -eq "y" -or $overwrite -eq "Y") {
        Remove-Item -Recurse -Force "agent-chat-ui"
        Write-Host "✅ Removed existing agent-chat-ui directory" -ForegroundColor Green
    } else {
        Write-Host "ℹ️  Using existing agent-chat-ui directory" -ForegroundColor Cyan
        Set-Location "agent-chat-ui"
        Write-Host ""
        Write-Host "✅ Setup complete! To start the UI:" -ForegroundColor Green
        Write-Host "   cd agent-chat-ui" -ForegroundColor Yellow
        Write-Host "   pnpm install" -ForegroundColor Yellow
        Write-Host "   pnpm dev" -ForegroundColor Yellow
        Write-Host ""
        Write-Host "Then start your agent server in another terminal:" -ForegroundColor Cyan
        Write-Host "   cd 'ai cto'" -ForegroundColor Yellow
        Write-Host "   npm run agent-server" -ForegroundColor Yellow
        exit 0
    }
}

# Create Agent Chat UI project
Write-Host "📦 Creating Agent Chat UI project..." -ForegroundColor Cyan
npx create-agent-chat-app --project-name agent-chat-ui

if ($LASTEXITCODE -ne 0) {
    Write-Host "❌ Error creating Agent Chat UI project" -ForegroundColor Red
    exit 1
}

# Navigate to the new directory
Set-Location "agent-chat-ui"

# Check if pnpm is available
$pnpmAvailable = Get-Command pnpm -ErrorAction SilentlyContinue
if ($pnpmAvailable) {
    Write-Host "📥 Installing dependencies with pnpm..." -ForegroundColor Cyan
    pnpm install
} else {
    Write-Host "📥 Installing dependencies with npm..." -ForegroundColor Cyan
    npm install
}

if ($LASTEXITCODE -ne 0) {
    Write-Host "❌ Error installing dependencies" -ForegroundColor Red
    exit 1
}

Write-Host ""
Write-Host "✅ Local Agent Chat UI setup complete!" -ForegroundColor Green
Write-Host ""
Write-Host "📋 Next steps:" -ForegroundColor Cyan
Write-Host ""
Write-Host "1. Start the Agent Server (in one terminal):" -ForegroundColor Yellow
Write-Host "   cd 'ai cto'" -ForegroundColor White
Write-Host "   npm run agent-server" -ForegroundColor White
Write-Host ""
Write-Host "2. Start the Agent Chat UI (in another terminal):" -ForegroundColor Yellow
Write-Host "   cd agent-chat-ui" -ForegroundColor White
if ($pnpmAvailable) {
    Write-Host "   pnpm dev" -ForegroundColor White
} else {
    Write-Host "   npm run dev" -ForegroundColor White
}
Write-Host ""
Write-Host "3. Configure the connection:" -ForegroundColor Yellow
Write-Host "   - Graph ID: scope-review-agent" -ForegroundColor White
Write-Host "   - Deployment URL: http://localhost:2024" -ForegroundColor White
Write-Host ""
Write-Host "4. Start chatting with your agent! 🎉" -ForegroundColor Green

