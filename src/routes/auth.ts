import { Hono } from 'hono'
import { createSupabaseAdmin, createSupabaseUser } from '../lib/supabase'

const auth = new Hono()

// Environment variables interface
interface AuthEnv {
  SUPABASE_URL: string
  SUPABASE_ANON_KEY: string
  SUPABASE_SERVICE_ROLE_KEY: string
}

// Google OAuth initiation
auth.get('/google', async (c) => {
  const env = c.env as AuthEnv
  const supabase = createSupabaseUser(env)
  
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: `${new URL(c.req.url).origin}/auth/callback`
    }
  })
  
  if (error || !data.url) {
    return c.json({ error: 'Failed to initiate Google OAuth' }, 500)
  }
  
  return c.redirect(data.url)
})

// Apple OAuth initiation
auth.get('/apple', async (c) => {
  const env = c.env as AuthEnv
  const supabase = createSupabaseUser(env)
  
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'apple',
    options: {
      redirectTo: `${new URL(c.req.url).origin}/auth/callback`
    }
  })
  
  if (error || !data.url) {
    return c.json({ error: 'Failed to initiate Apple OAuth' }, 500)
  }
  
  return c.redirect(data.url)
})

// OAuth callback for all providers
auth.get('/callback', async (c) => {
  const env = c.env as AuthEnv
  const supabase = createSupabaseUser(env)
  
  try {
    const { data, error } = await supabase.auth.exchangeCodeForSession(c.req.query('code') || '')
    
    if (error || !data.session) {
      console.error('OAuth callback error:', error)
      return c.redirect('/login?error=oauth_failed')
    }

    const { session, user } = data
    
    // Store user data in our database
    const adminSupabase = createSupabaseAdmin(env)
    const { error: dbError } = await adminSupabase
      .from('users')
      .upsert({
        id: user.id,
        email: user.email || '',
        name: user.user_metadata?.full_name || user.user_metadata?.name || user.email?.split('@')[0] || '',
        avatar: user.user_metadata?.avatar_url || user.user_metadata?.picture || null,
        provider: user.app_metadata?.provider || 'email',
        provider_id: user.user_metadata?.provider_id || user.id,
        metadata: user.user_metadata || {}
      })
    
    if (dbError) {
      console.error('Database error:', dbError)
    }

    // Set session cookie
    c.cookie('sb-access-token', session.access_token, {
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      maxAge: session.expires_in
    })
    
    c.cookie('sb-refresh-token', session.refresh_token, {
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      maxAge: 60 * 60 * 24 * 30 // 30 days
    })

    return c.redirect('/dashboard')
  } catch (error) {
    console.error('OAuth callback error:', error)
    return c.redirect('/login?error=oauth_failed')
  }
})

// Email/password registration
auth.post('/register', async (c) => {
  const env = c.env as AuthEnv
  const supabase = createSupabaseUser(env)
  
  try {
    const { email, password, name } = await c.req.json()
    
    if (!email || !password || !name) {
      return c.json({ error: 'Email, password, and name are required' }, 400)
    }

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: name }
      }
    })
    
    if (error) {
      return c.json({ error: error.message }, 400)
    }

    if (data.user && !data.session) {
      return c.json({ 
        message: 'Registration successful. Please check your email to confirm your account.',
        needsConfirmation: true 
      })
    }

    // Auto-confirmed user, store in database
    if (data.user && data.session) {
      const adminSupabase = createSupabaseAdmin(env)
      await adminSupabase
        .from('users')
        .upsert({
          id: data.user.id,
          email: data.user.email || '',
          name: name,
          provider: 'email'
        })
    }

    return c.json({ 
      message: 'Registration successful',
      user: data.user 
    })
  } catch (error) {
    console.error('Registration error:', error)
    return c.json({ error: 'Registration failed' }, 500)
  }
})

// Email/password login
auth.post('/login', async (c) => {
  const env = c.env as AuthEnv
  const supabase = createSupabaseUser(env)
  
  try {
    const { email, password } = await c.req.json()
    
    if (!email || !password) {
      return c.json({ error: 'Email and password are required' }, 400)
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password
    })
    
    if (error) {
      return c.json({ error: error.message }, 400)
    }

    // Set session cookies
    c.cookie('sb-access-token', data.session.access_token, {
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      maxAge: data.session.expires_in
    })
    
    c.cookie('sb-refresh-token', data.session.refresh_token, {
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      maxAge: 60 * 60 * 24 * 30 // 30 days
    })

    return c.json({ 
      message: 'Login successful',
      user: data.user,
      session: data.session
    })
  } catch (error) {
    console.error('Login error:', error)
    return c.json({ error: 'Login failed' }, 500)
  }
})

// Get current user info
auth.get('/me', async (c) => {
  const env = c.env as AuthEnv
  const supabase = createSupabaseAdmin(env)
  
  try {
    const accessToken = c.req.header('Authorization')?.replace('Bearer ', '') || 
                       c.req.header('authorization')?.replace('Bearer ', '')
    
    if (!accessToken) {
      return c.json({ error: 'No access token provided' }, 401)
    }

    const { data: { user }, error } = await supabase.auth.getUser(accessToken)
    
    if (error || !user) {
      return c.json({ error: 'Invalid or expired token' }, 401)
    }

    // Get user data from our database
    const { data: userData } = await supabase
      .from('users')
      .select('*')
      .eq('id', user.id)
      .single()
    
    return c.json({
      id: user.id,
      email: user.email,
      name: userData?.name || user.user_metadata?.full_name || user.email?.split('@')[0],
      avatar: userData?.avatar,
      provider: userData?.provider || 'email',
      metadata: userData?.metadata
    })
  } catch (error) {
    console.error('Get user error:', error)
    return c.json({ error: 'Unauthorized' }, 401)
  }
})

// Logout
auth.post('/logout', async (c) => {
  const env = c.env as AuthEnv
  const supabase = createSupabaseAdmin(env)
  
  try {
    const accessToken = c.req.header('Authorization')?.replace('Bearer ', '')
    
    if (accessToken) {
      await supabase.auth.admin.signOut(accessToken)
    }
  } catch (error) {
    console.error('Logout error:', error)
  }
  
  // Clear cookies
  c.cookie('sb-access-token', '', {
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    maxAge: 0
  })
  
  c.cookie('sb-refresh-token', '', {
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    maxAge: 0
  })
  
  return c.json({ message: 'Logged out successfully' })
})

// Refresh token
auth.post('/refresh', async (c) => {
  const env = c.env as AuthEnv
  const supabase = createSupabaseUser(env)
  
  try {
    const { refresh_token } = await c.req.json()
    
    if (!refresh_token) {
      return c.json({ error: 'Refresh token required' }, 400)
    }

    const { data, error } = await supabase.auth.refreshSession({
      refresh_token
    })
    
    if (error || !data.session) {
      return c.json({ error: 'Invalid refresh token' }, 401)
    }

    // Set new session cookies
    c.cookie('sb-access-token', data.session.access_token, {
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      maxAge: data.session.expires_in
    })
    
    c.cookie('sb-refresh-token', data.session.refresh_token, {
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      maxAge: 60 * 60 * 24 * 30 // 30 days
    })

    return c.json({ 
      message: 'Token refreshed successfully',
      session: data.session
    })
  } catch (error) {
    console.error('Refresh token error:', error)
    return c.json({ error: 'Token refresh failed' }, 500)
  }
})

export { auth as authRoutes }