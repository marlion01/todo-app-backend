import { createClient } from '@supabase/supabase-js'
import type { Database } from '../types/database'

// Environment variables type definition
interface Env {
  SUPABASE_URL: string
  SUPABASE_ANON_KEY: string
  SUPABASE_SERVICE_ROLE_KEY: string
}

// Create Supabase client factory function
export function createSupabaseClient(env: Env, useServiceRole = false) {
  const supabaseUrl = env.SUPABASE_URL
  const supabaseKey = useServiceRole 
    ? env.SUPABASE_SERVICE_ROLE_KEY 
    : env.SUPABASE_ANON_KEY

  if (!supabaseUrl || !supabaseKey) {
    throw new Error('Missing Supabase environment variables')
  }

  return createClient<Database>(supabaseUrl, supabaseKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  })
}

// Create admin client for server-side operations
export function createSupabaseAdmin(env: Env) {
  return createSupabaseClient(env, true)
}

// Create client for user operations
export function createSupabaseUser(env: Env) {
  return createSupabaseClient(env, false)
}