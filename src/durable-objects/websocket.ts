interface WebSocketSession {
  webSocket: WebSocket
  userId: string
  workspaceId: string
  joinedAt: Date
}

export class WebSocketHibernatableActor {
  private sessions = new Map<string, WebSocketSession>()
  private env: Env
  private ctx: DurableObjectState

  constructor(ctx: DurableObjectState, env: Env) {
    this.ctx = ctx
    this.env = env
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url)
    
    if (url.pathname === '/websocket') {
      return this.handleWebSocketUpgrade(request)
    }

    if (url.pathname === '/broadcast') {
      return this.handleBroadcast(request)
    }

    return new Response('Not found', { status: 404 })
  }

  private async handleWebSocketUpgrade(request: Request): Promise<Response> {
    const upgradeHeader = request.headers.get('Upgrade')
    if (upgradeHeader !== 'websocket') {
      return new Response('Expected websocket', { status: 400 })
    }

    const url = new URL(request.url)
    const workspaceId = url.searchParams.get('workspaceId')
    const userId = url.searchParams.get('userId')
    
    if (!workspaceId || !userId) {
      return new Response('Missing workspaceId or userId', { status: 400 })
    }

    // Create WebSocket pair
    const [client, server] = Object.values(new WebSocketPair())
    
    // Handle the WebSocket connection
    await this.handleWebSocket(server, workspaceId, userId)
    
    return new Response(null, {
      status: 101,
      webSocket: client
    })
  }

  private async handleWebSocket(webSocket: WebSocket, workspaceId: string, userId: string) {
    webSocket.accept()
    
    const sessionId = `${userId}-${Date.now()}`
    const session: WebSocketSession = {
      webSocket,
      userId,
      workspaceId,
      joinedAt: new Date()
    }
    
    this.sessions.set(sessionId, session)
    
    // Send welcome message
    webSocket.send(JSON.stringify({
      type: 'connected',
      sessionId,
      workspaceId,
      timestamp: new Date().toISOString()
    }))

    // Notify other users in the workspace
    this.broadcastToWorkspace(workspaceId, {
      type: 'user_joined',
      userId,
      timestamp: new Date().toISOString()
    }, sessionId)

    // Handle incoming messages
    webSocket.addEventListener('message', async (event) => {
      try {
        const message = JSON.parse(event.data as string)
        await this.handleMessage(sessionId, message)
      } catch (error) {
        console.error('Error handling WebSocket message:', error)
        webSocket.send(JSON.stringify({
          type: 'error',
          message: 'Invalid message format'
        }))
      }
    })

    // Handle connection close
    webSocket.addEventListener('close', () => {
      this.sessions.delete(sessionId)
      
      // Notify other users
      this.broadcastToWorkspace(workspaceId, {
        type: 'user_left',
        userId,
        timestamp: new Date().toISOString()
      })
    })

    // Handle errors
    webSocket.addEventListener('error', (event) => {
      console.error('WebSocket error:', event)
      this.sessions.delete(sessionId)
    })
  }

  private async handleMessage(sessionId: string, message: any) {
    const session = this.sessions.get(sessionId)
    if (!session) {
      return
    }

    const { workspaceId, userId } = session

    switch (message.type) {
      case 'todo_created':
        this.broadcastToWorkspace(workspaceId, {
          type: 'todo_created',
          todo: message.todo,
          userId,
          timestamp: new Date().toISOString()
        }, sessionId)
        break

      case 'todo_updated':
        this.broadcastToWorkspace(workspaceId, {
          type: 'todo_updated',
          todo: message.todo,
          userId,
          timestamp: new Date().toISOString()
        }, sessionId)
        break

      case 'todo_deleted':
        this.broadcastToWorkspace(workspaceId, {
          type: 'todo_deleted',
          todoId: message.todoId,
          userId,
          timestamp: new Date().toISOString()
        }, sessionId)
        break

      case 'user_typing':
        this.broadcastToWorkspace(workspaceId, {
          type: 'user_typing',
          userId,
          todoId: message.todoId,
          isTyping: message.isTyping,
          timestamp: new Date().toISOString()
        }, sessionId)
        break

      case 'workspace_updated':
        this.broadcastToWorkspace(workspaceId, {
          type: 'workspace_updated',
          workspace: message.workspace,
          userId,
          timestamp: new Date().toISOString()
        }, sessionId)
        break

      case 'ping':
        session.webSocket.send(JSON.stringify({
          type: 'pong',
          timestamp: new Date().toISOString()
        }))
        break

      default:
        session.webSocket.send(JSON.stringify({
          type: 'error',
          message: `Unknown message type: ${message.type}`
        }))
    }
  }

  private broadcastToWorkspace(workspaceId: string, message: any, excludeSessionId?: string) {
    let sentCount = 0
    
    for (const [sessionId, session] of this.sessions) {
      if (session.workspaceId === workspaceId && sessionId !== excludeSessionId) {
        if (session.webSocket.readyState === WebSocket.READY_STATE_OPEN) {
          try {
            session.webSocket.send(JSON.stringify(message))
            sentCount++
          } catch (error) {
            console.error('Error sending message to session:', sessionId, error)
            // Remove the broken session
            this.sessions.delete(sessionId)
          }
        } else {
          // Clean up closed connections
          this.sessions.delete(sessionId)
        }
      }
    }

    console.log(`Broadcasted message to ${sentCount} sessions in workspace ${workspaceId}`)
  }

  private async handleBroadcast(request: Request): Promise<Response> {
    try {
      const { workspaceId, message } = await request.json()
      
      if (!workspaceId || !message) {
        return new Response('Missing workspaceId or message', { status: 400 })
      }

      this.broadcastToWorkspace(workspaceId, message)
      
      return new Response('Message broadcast successfully')
    } catch (error) {
      console.error('Error handling broadcast:', error)
      return new Response('Error broadcasting message', { status: 500 })
    }
  }

  // Get active sessions for a workspace
  getWorkspaceSessions(workspaceId: string): WebSocketSession[] {
    return Array.from(this.sessions.values())
      .filter(session => session.workspaceId === workspaceId)
  }

  // Get total active connections
  getActiveConnectionCount(): number {
    return this.sessions.size
  }

  // Clean up inactive sessions
  private cleanupInactiveSessions() {
    for (const [sessionId, session] of this.sessions) {
      if (session.webSocket.readyState !== WebSocket.READY_STATE_OPEN) {
        this.sessions.delete(sessionId)
      }
    }
  }

  // Periodic cleanup (can be called from alarm)
  async alarm() {
    this.cleanupInactiveSessions()
    console.log(`Cleaned up inactive sessions. Active sessions: ${this.sessions.size}`)
  }
}