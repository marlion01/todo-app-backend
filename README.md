# Todo Sharing App Backend

Backend API server for the Todo Sharing App, built with Hono and Cloudflare Workers, using Supabase for database and authentication.

## Architecture

- **Framework**: Hono (lightweight web framework)
- **Runtime**: Cloudflare Workers
- **Database**: Supabase (PostgreSQL)
- **Authentication**: Supabase Auth with OAuth providers
- **Real-time**: WebSocket via Cloudflare Durable Objects
- **Type Safety**: TypeScript with Zod validation

## Environment Setup

### Local Development (Supabase CLI)

1. **Install Supabase CLI** (if not already installed):
   ```bash
   # Via npm
   npm install -g supabase
   
   # Via Homebrew (macOS)
   brew install supabase/tap/supabase
   ```

2. **Setup Supabase locally**:
   ```bash
   npm run supabase:setup
   ```
   This will:
   - Initialize Supabase project (`supabase init`)
   - Start all services (`supabase start`)
   - Create environment template

3. **Configure environment**:
   ```bash
   cp .env.local.template .env.local
   # Update the keys from 'supabase status' output
   ```

4. **Start development server**:
   ```bash
   npm run dev
   ```

### Staging/Production (Supabase Cloud)

1. **Configure environment**:
   ```bash
   # For staging
   cp .env.staging.template .env.staging
   
   # For production  
   cp .env.production.template .env.production
   ```

2. **Deploy**:
   ```bash
   # Staging
   npm run deploy:staging
   
   # Production
   npm run deploy:production
   ```

## Available Scripts

### Development
- `npm run dev` - Start development server with local Supabase
- `npm run build` - Build the application
- `npm run type-check` - Type check TypeScript
- `npm run lint` - Lint code
- `npm run test` - Run tests

### Supabase
- `npm run supabase:setup` - Initial Supabase setup with CLI
- `npm run supabase:init` - Initialize Supabase project
- `npm run supabase:start` - Start Supabase services
- `npm run supabase:stop` - Stop Supabase services
- `npm run supabase:status` - Check service status
- `npm run supabase:reset` - Reset local database and run migrations

### Database
- `npm run db:migrate:new <name>` - Create new migration
- `npm run db:migrate` - Apply all migrations (reset database)
- `npm run db:diff` - Generate migration from schema changes
- `npm run db:generate` - Generate TypeScript types from database
- `npm run db:seed` - Seed database with initial data

## Services URLs

### Local Development
- **API**: http://localhost:54321
- **Studio**: http://localhost:54323
- **Database**: postgresql://postgres:postgres@localhost:54322/postgres
- **Inbucket (Email)**: http://localhost:54324

### OAuth Configuration

Update the following in your `.env.local`:

```bash
SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID=your-google-client-id
SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET=your-google-client-secret
SUPABASE_AUTH_EXTERNAL_APPLE_CLIENT_ID=your-apple-client-id
SUPABASE_AUTH_EXTERNAL_APPLE_SECRET=your-apple-client-secret
```

## API Endpoints

### Authentication
- `POST /auth/login` - Login with email/password
- `POST /auth/register` - Register new user
- `POST /auth/logout` - Logout
- `GET /auth/me` - Get current user
- `GET /auth/oauth/:provider` - OAuth login

### Workspaces
- `GET /workspaces` - List user workspaces
- `POST /workspaces` - Create workspace
- `GET /workspaces/:id` - Get workspace details
- `PUT /workspaces/:id` - Update workspace
- `DELETE /workspaces/:id` - Delete workspace

### Todos
- `GET /workspaces/:id/todos` - List workspace todos
- `POST /workspaces/:id/todos` - Create todo
- `GET /todos/:id` - Get todo details
- `PUT /todos/:id` - Update todo
- `DELETE /todos/:id` - Delete todo
- `POST /todos/:id/toggle` - Toggle todo completion

### Users
- `GET /users/me` - Get current user profile
- `PUT /users/me` - Update user profile
- `GET /users/:id` - Get user by ID

## WebSocket Real-time

WebSocket connections are handled via Cloudflare Durable Objects for real-time updates:

- Todo creation/updates/deletion
- User typing indicators
- Workspace activity

Connection URL: `ws://localhost:8787/ws/:workspaceId`

## Development Workflow

1. **Initial Setup**: `npm run supabase:setup` (one-time)
2. **Start Services**: `npm run supabase:start`
3. **Create Migration**: `npm run db:migrate:new <migration_name>`
4. **Apply Migrations**: `npm run db:migrate`
5. **Generate Types**: `npm run db:generate`
6. **Start Dev Server**: `npm run dev`
7. **Make Changes and Test**
8. **Quality Checks**:
   - `npm run test`
   - `npm run type-check`
   - `npm run lint`

### Key Supabase CLI Commands
- `supabase status` - View all service URLs and keys
- `supabase logs` - View service logs
- `supabase db reset` - Reset database with migrations
- `supabase stop` - Stop all services

## Deployment

The app is deployed to Cloudflare Workers:

1. Configure environment variables in Cloudflare dashboard
2. Run deployment script for target environment
3. Verify deployment health checks

## Documentation

See the [main repository](../../README.md) for full project documentation.
