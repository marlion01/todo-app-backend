#!/bin/bash

# Supabase Local Development Setup Script
set -e

echo "🚀 Setting up Supabase local development environment..."

# Check if Docker is running
if ! docker info >/dev/null 2>&1; then
    echo "❌ Docker is not running. Please start Docker first."
    echo "   Please install and start Docker Desktop, Rancher Desktop, or compatible container runtime"
    exit 1
fi

# Check if Supabase CLI is installed
if ! command -v supabase &> /dev/null; then
    echo "📦 Installing Supabase CLI..."
    if command -v npm &> /dev/null; then
        echo "   Installing via npm..."
        npm install -g supabase
    elif command -v brew &> /dev/null; then
        echo "   Installing via Homebrew..."
        brew install supabase/tap/supabase
    else
        echo "❌ Please install npm or Homebrew to install Supabase CLI"
        echo "   Or download from: https://github.com/supabase/cli/releases"
        exit 1
    fi
fi

# Navigate to backend directory
cd "$(dirname "$0")/.."

# Initialize Supabase project if not already initialized
if [ ! -f "supabase/config.toml" ]; then
    echo "🔧 Initializing Supabase project..."
    supabase init
    echo "✅ Supabase project initialized"
else
    echo "📁 Supabase project already initialized"
fi

# Copy environment template if .env.local doesn't exist
if [ ! -f ".env.local" ]; then
    echo "📝 Creating .env.local from template..."
    cp .env.local.template .env.local
    echo "⚠️  Please update OAuth credentials in .env.local"
else
    echo "📄 .env.local already exists"
fi

# Start Supabase services
echo "🐳 Starting Supabase services..."
echo "   This may take a few minutes on first run (downloading Docker images)"
supabase start

# Check if services are running
echo "🔍 Checking service status..."
supabase status

echo ""
echo "✅ Supabase local development environment is ready!"
echo ""
echo "📊 Access your services:"
echo "  - Studio:     http://localhost:54323"
echo "  - API:        http://localhost:54321"
echo "  - Database:   postgresql://postgres:postgres@localhost:54322/postgres"
echo "  - Inbucket:   http://localhost:54324 (Email testing)"
echo ""
echo "🔑 Next steps:"
echo "  1. Update OAuth credentials in .env.local"
echo "  2. Create database migrations: supabase migration new <name>"
echo "  3. Run migrations: supabase db reset"
echo "  4. Generate TypeScript types: npm run db:generate"
echo ""
echo "💡 Useful commands:"
echo "  - supabase stop          # Stop all services"
echo "  - supabase status        # Check service status"  
echo "  - supabase db reset      # Reset database and run migrations"
echo "  - supabase db diff       # Generate migration from schema changes"