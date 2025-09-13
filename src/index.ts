import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { logger } from 'hono/logger'
import { jwt } from 'hono/jwt'
import { authRoutes } from './routes/auth'
import { workspaceRoutes } from './routes/workspaces'
import { todoRoutes } from './routes/todos'
import { userRoutes } from './routes/users'
import { WebSocketHibernatableActor } from './durable-objects/websocket'

export { WebSocketHibernatableActor }

type Bindings = {
  JWT_SECRET: string
  DATABASE_URL: string
  GOOGLE_CLIENT_ID: string
  GOOGLE_CLIENT_SECRET: string
  GITHUB_CLIENT_ID: string
  GITHUB_CLIENT_SECRET: string
  REDIS: KVNamespace
  BUCKET: R2Bucket
  WEBSOCKET_HIBERNATION: DurableObjectNamespace
}

const app = new Hono<{ Bindings: Bindings }>()

// Global middleware
app.use('*', cors({
  origin: ['http://localhost:3000', 'http://localhost:19000', 'https://*.vercel.app'],
  allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowHeaders: ['Content-Type', 'Authorization'],
  credentials: true
}))

app.use('*', logger())

// Health check endpoint
app.get('/health', (c) => {
  return c.json({ 
    status: 'ok', 
    timestamp: new Date().toISOString(),
    environment: c.env?.NODE_ENV || 'development'
  })
})

// Authentication routes (public)
app.route('/auth', authRoutes)

// Protected API routes
app.use('/api/*', async (c, next) => {
  const jwtMiddleware = jwt({
    secret: c.env.JWT_SECRET,
    cookie: 'auth-token'
  })
  return jwtMiddleware(c, next)
})

// API routes
app.route('/api/workspaces', workspaceRoutes)
app.route('/api/todos', todoRoutes)
app.route('/api/users', userRoutes)

// WebSocket upgrade for real-time features
app.get('/websocket', async (c) => {
  const upgradeHeader = c.req.header('Upgrade')
  if (upgradeHeader !== 'websocket') {
    return c.text('Expected websocket', 400)
  }

  const workspaceId = c.req.query('workspaceId')
  const userId = c.req.query('userId')
  
  if (!workspaceId || !userId) {
    return c.text('Missing workspaceId or userId', 400)
  }

  // Get Durable Object for this workspace
  const id = c.env.WEBSOCKET_HIBERNATION.idFromName(workspaceId)
  const stub = c.env.WEBSOCKET_HIBERNATION.get(id)
  
  return stub.fetch(c.req.raw)
})

// 404 handler
app.notFound((c) => {
  return c.json({ error: 'Not Found' }, 404)
})

// Error handler
app.onError((err, c) => {
  console.error(err)
  return c.json({ 
    error: 'Internal Server Error',
    message: err.message
  }, 500)
})

export default app