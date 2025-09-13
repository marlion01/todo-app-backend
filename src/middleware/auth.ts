import { Context, MiddlewareHandler } from 'hono'
import { createSupabaseAdmin } from '../lib/supabase'

// JWT payload interface
interface JWTPayload {
  sub: string
  email?: string
  role?: string
  aud: string
  exp: number
  iat: number
}

// User context interface
interface UserContext {
  id: string
  email?: string
  role?: string
}

// Extend Hono context with user information
declare module 'hono' {
  interface ContextVariableMap {
    user: UserContext
  }
}

// Environment variables for authentication
interface AuthEnv {
  SUPABASE_URL: string
  SUPABASE_ANON_KEY: string
  SUPABASE_SERVICE_ROLE_KEY: string
  JWT_SECRET: string
}

// Authentication middleware
export function authMiddleware(): MiddlewareHandler {
  return async (c: Context, next) => {
    try {
      const authHeader = c.req.header('Authorization')
      
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return c.json({ error: 'Missing or invalid authorization header' }, 401)
      }

      const token = authHeader.substring(7) // Remove 'Bearer ' prefix
      const env = c.env as AuthEnv

      // Create Supabase admin client
      const supabase = createSupabaseAdmin(env)

      // Verify JWT token with Supabase
      const { data: { user }, error } = await supabase.auth.getUser(token)

      if (error || !user) {
        return c.json({ error: 'Invalid or expired token' }, 401)
      }

      // Set user context
      c.set('user', {
        id: user.id,
        email: user.email,
        role: user.user_metadata?.role || 'user'
      })

      await next()
    } catch (error) {
      console.error('Auth middleware error:', error)
      return c.json({ error: 'Authentication failed' }, 401)
    }
  }
}

// Optional authentication middleware (doesn't fail if no token)
export function optionalAuthMiddleware(): MiddlewareHandler {
  return async (c: Context, next) => {
    try {
      const authHeader = c.req.header('Authorization')
      
      if (authHeader && authHeader.startsWith('Bearer ')) {
        const token = authHeader.substring(7)
        const env = c.env as AuthEnv
        const supabase = createSupabaseAdmin(env)

        const { data: { user }, error } = await supabase.auth.getUser(token)

        if (!error && user) {
          c.set('user', {
            id: user.id,
            email: user.email,
            role: user.user_metadata?.role || 'user'
          })
        }
      }

      await next()
    } catch (error) {
      console.error('Optional auth middleware error:', error)
      // Continue without authentication
      await next()
    }
  }
}

// Role-based authorization middleware
export function requireRole(requiredRole: string): MiddlewareHandler {
  return async (c: Context, next) => {
    const user = c.get('user')
    
    if (!user) {
      return c.json({ error: 'Authentication required' }, 401)
    }

    if (user.role !== requiredRole && user.role !== 'admin') {
      return c.json({ error: 'Insufficient permissions' }, 403)
    }

    await next()
  }
}

// Workspace member authorization middleware
export function requireWorkspaceMember(workspaceIdParam = 'workspaceId'): MiddlewareHandler {
  return async (c: Context, next) => {
    try {
      const user = c.get('user')
      if (!user) {
        return c.json({ error: 'Authentication required' }, 401)
      }

      const workspaceId = c.req.param(workspaceIdParam)
      if (!workspaceId) {
        return c.json({ error: 'Workspace ID required' }, 400)
      }

      const env = c.env as AuthEnv
      const supabase = createSupabaseAdmin(env)

      // Check if user is workspace owner or member
      const { data: workspace } = await supabase
        .from('workspaces')
        .select('owner_id')
        .eq('id', workspaceId)
        .single()

      if (workspace?.owner_id === user.id) {
        await next()
        return
      }

      // Check workspace membership
      const { data: membership } = await supabase
        .from('workspace_members')
        .select('role')
        .eq('workspace_id', workspaceId)
        .eq('user_id', user.id)
        .single()

      if (!membership) {
        return c.json({ error: 'Access denied to workspace' }, 403)
      }

      await next()
    } catch (error) {
      console.error('Workspace auth error:', error)
      return c.json({ error: 'Authorization failed' }, 500)
    }
  }
}