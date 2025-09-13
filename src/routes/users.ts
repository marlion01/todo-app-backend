import { Hono } from 'hono'

const users = new Hono()

// Get current user profile
users.get('/me', async (c) => {
  const payload = c.get('jwtPayload')
  
  // TODO: Implement database query
  return c.json({
    id: payload.sub,
    email: payload.email,
    name: payload.name,
    avatar: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  })
})

// Update user profile
users.put('/me', async (c) => {
  const payload = c.get('jwtPayload')
  const body = await c.req.json()
  
  // TODO: Implement database update
  return c.json({
    id: payload.sub,
    email: payload.email,
    name: body.name || payload.name,
    avatar: body.avatar,
    updatedAt: new Date().toISOString()
  })
})

// Get user by ID
users.get('/:id', async (c) => {
  const id = c.req.param('id')
  
  // TODO: Implement database query
  return c.json({
    id,
    name: 'User Name',
    avatar: null,
    email: 'user@example.com' // Only for workspace members
  })
})

// Search users
users.get('/search', async (c) => {
  const query = c.req.query('q')
  
  if (!query) {
    return c.json({ error: 'Query parameter required' }, 400)
  }
  
  // TODO: Implement database search
  return c.json([
    {
      id: '1',
      name: 'John Doe',
      email: 'john@example.com',
      avatar: null
    }
  ])
})

export { users as userRoutes }