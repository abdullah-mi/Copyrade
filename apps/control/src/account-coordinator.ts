import { verifySignalingTicket } from './signaling-ticket.js'

type ConnectionRole = 'desktop' | 'mobile'

type AccountCoordinatorEnvironment = {
  SIGNALING_TICKET_SECRET: string
}

type SignalAttachment = {
  kind: 'signal'
  role: ConnectionRole
  deviceId: string
}

type PresenceAttachment = {
  kind: 'presence'
  deviceId: string
  connectedAt: number
  invited?: string
  expiresAt?: number
}

type ObserverAttachment = {
  kind: 'observer'
  senderId?: string
  lastSeen?: number
}

type ConnectionAttachment = SignalAttachment | PresenceAttachment | ObserverAttachment

const SIGNAL_TYPES = new Set(['offer', 'answer', 'candidate'])
const PRESENCE_MAX_AGE_MS = 25_000

export function isPresenceFresh(
  lastHeartbeat: Date | null,
  connectedAt: number,
  now = Date.now(),
): boolean {
  const lastSeen = lastHeartbeat?.getTime() ?? connectedAt
  return Number.isFinite(lastSeen) && lastSeen > now - PRESENCE_MAX_AGE_MS
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function browserPresence(message: unknown) {
  if (typeof message !== 'string' || message.length > 512) return null
  try {
    const value: unknown = JSON.parse(message)
    if (!isRecord(value) || value.type !== 'refresh' ||
        typeof value.senderId !== 'string' || !/^[a-f0-9-]{36}$/.test(value.senderId) ||
        typeof value.name !== 'string' || typeof value.computer !== 'boolean') return null
    return {
      type: 'browser',
      senderId: value.senderId,
      name: value.name.replace(/[\p{Cc}\p{Cf}]/gu, '').trim().slice(0, 64) || 'Web browser',
      computer: value.computer,
    }
  } catch {
    return null
  }
}

export function isValidSignal(value: unknown): boolean {
  if (
    !isRecord(value) ||
    typeof value.type !== 'string' ||
    !SIGNAL_TYPES.has(value.type) ||
    !isRecord(value.data) ||
    Object.keys(value).some((key) => key !== 'type' && key !== 'data')
  ) {
    return false
  }
  const data = value.data
  if (value.type === 'candidate') {
    return (
      typeof data.candidate === 'string' &&
      data.candidate.length <= 4096 &&
      (data.sdpMid === null || typeof data.sdpMid === 'string') &&
      (data.sdpMLineIndex === null ||
        (typeof data.sdpMLineIndex === 'number' && Number.isSafeInteger(data.sdpMLineIndex))) &&
      (data.usernameFragment == null || typeof data.usernameFragment === 'string') &&
      Object.keys(data).every((key) =>
        ['candidate', 'sdpMid', 'sdpMLineIndex', 'usernameFragment'].includes(key),
      )
    )
  }
  return (
    data.type === value.type &&
    typeof data.sdp === 'string' &&
    data.sdp.length > 0 &&
    data.sdp.length <= 12_000 &&
    Object.keys(data).every((key) => key === 'type' || key === 'sdp')
  )
}

export function shouldNotifyPeerOnClose(code: number): boolean {
  return code !== 4001
}

function attachment(socket: WebSocket): ConnectionAttachment | null {
  try {
    const value: unknown = socket.deserializeAttachment()
    if (!isRecord(value)) return null
    if (value.kind === 'observer') return {
      kind: 'observer',
      senderId: typeof value.senderId === 'string' ? value.senderId : undefined,
      lastSeen: typeof value.lastSeen === 'number' ? value.lastSeen : undefined,
    }
    if (typeof value.deviceId !== 'string') return null
    if (value.kind === 'presence' && typeof value.connectedAt === 'number') {
      return {
        kind: 'presence', deviceId: value.deviceId, connectedAt: value.connectedAt,
        invited: typeof value.invited === 'string' ? value.invited : undefined,
        expiresAt: typeof value.expiresAt === 'number' ? value.expiresAt : undefined,
      }
    }
    if (
      value.kind === 'signal' &&
      (value.role === 'desktop' || value.role === 'mobile')
    ) {
      return { kind: 'signal', role: value.role, deviceId: value.deviceId }
    }
    return null
  } catch {
    return null
  }
}

export class AccountCoordinator {
  constructor(
    private readonly state: DurableObjectState,
    private readonly env: AccountCoordinatorEnvironment,
  ) {
    this.state.setWebSocketAutoResponse(
      new WebSocketRequestResponsePair('ping', 'pong'),
    )
  }

  private sockets(): WebSocket[] {
    return this.state.getWebSockets()
  }

  private peerFor(socket: WebSocket): WebSocket | null {
    const own = attachment(socket)
    if (!own || own.kind !== 'signal') return null
    return this.sockets().find((candidate) => {
      if (candidate === socket) return false
      const peer = attachment(candidate)
      return peer?.kind === 'signal' && peer.deviceId === own.deviceId && peer.role !== own.role
    }) ?? null
  }

  private presenceFor(deviceId: string): WebSocket | null {
    return this.sockets().find((socket) => {
      const value = attachment(socket)
      return value?.kind === 'presence' &&
        value.deviceId === deviceId &&
        isPresenceFresh(
          this.state.getWebSocketAutoResponseTimestamp(socket),
          value.connectedAt,
        )
    }) ?? null
  }

  private onlineDeviceIds(): string[] {
    return [...new Set(
      this.sockets()
        .map((socket) => ({ socket, value: attachment(socket) }))
        .filter((entry): entry is { socket: WebSocket; value: PresenceAttachment } => {
          return entry.value?.kind === 'presence'
        })
        .filter(({ socket, value }) => isPresenceFresh(
          this.state.getWebSocketAutoResponseTimestamp(socket),
          value.connectedAt,
        ))
        .map(({ value }) => value.deviceId),
    )]
  }

  private notifyObservers(): void {
    const message = JSON.stringify({ type: 'presence', deviceIds: this.onlineDeviceIds() })
    for (const socket of this.sockets()) {
      if (attachment(socket)?.kind === 'observer') this.safelySend(socket, message)
    }
  }

  private safelySend(socket: WebSocket, message: string): void {
    try {
      socket.send(message)
    } catch {
      socket.close(1011, 'Signaling delivery failed')
    }
  }

  private notifyReady(socket: WebSocket): void {
    const peer = this.peerFor(socket)
    if (!peer) return
    this.safelySend(socket, JSON.stringify({ type: 'ready' }))
    this.safelySend(peer, JSON.stringify({ type: 'ready' }))
  }

  private consumeTicket(nonce: string, expiresAt: number): boolean {
    try {
      this.state.storage.sql.exec(
        'CREATE TABLE IF NOT EXISTS usedTicket (nonce TEXT PRIMARY KEY, expiresAt INTEGER NOT NULL)',
      )
      this.state.storage.sql.exec('DELETE FROM usedTicket WHERE expiresAt <= ?', Date.now())
      this.state.storage.sql.exec(
        'INSERT INTO usedTicket (nonce, expiresAt) VALUES (?, ?)',
        nonce,
        expiresAt,
      )
      return true
    } catch {
      return false
    }
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url)
    if (url.pathname === '/revoke' && request.method === 'POST') {
      const deviceId = request.headers.get('x-copyrade-device-id')
      if (!deviceId) return new Response(null, { status: 400 })
      for (const socket of this.sockets()) {
        const value = attachment(socket)
        if (value && value.kind !== 'observer' && value.deviceId === deviceId) {
          socket.close(4003, 'Device revoked')
        }
      }
      return new Response(null, { status: 204 })
    }

    if (url.pathname === '/online-devices' && request.method === 'GET') {
      return Response.json({ deviceIds: this.onlineDeviceIds() })
    }

    if (url.pathname === '/connection-request' && request.method === 'POST') {
      const deviceId = request.headers.get('x-copyrade-device-id')
      if (!deviceId) return new Response(null, { status: 400 })
      const presence = this.presenceFor(deviceId)
      if (!presence) return new Response(null, { status: 409 })
      const sender = request.body ? await request.json<{ senderName: string; computer: boolean; senderId?: string }>() : null
      this.safelySend(presence, JSON.stringify({
        type: 'connect', senderId: sender?.senderId, senderName: sender?.senderName, computer: sender?.computer,
      }))
      return new Response(null, { status: 202 })
    }

    if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket') {
      return new Response('WebSocket upgrade required.', { status: 426 })
    }
    if (!this.env.SIGNALING_TICKET_SECRET || this.env.SIGNALING_TICKET_SECRET.length < 32) {
      return new Response('Signaling is unavailable.', { status: 503 })
    }
    const protocols = (request.headers.get('sec-websocket-protocol') ?? '')
      .split(',')
      .map((value) => value.trim())
    const expectedProtocol = url.pathname === '/api/presence'
      ? 'copyrade-presence-v1'
      : 'copyrade-v1'
    if (!protocols.includes(expectedProtocol)) {
      return new Response('Unsupported protocol.', { status: 400 })
    }
    const ticket = protocols.find((value) => value.startsWith('cpy.signal.'))
    const claims = ticket
      ? await verifySignalingTicket(ticket, this.env.SIGNALING_TICKET_SECRET)
      : null
    if (
      !claims ||
      !this.consumeTicket(claims.nonce, claims.expiresAt)
    ) {
      return new Response('Invalid signaling authorization.', { status: 401 })
    }
    const { role, deviceId } = claims

    if (url.pathname === '/api/presence') {
      if ((role !== 'presence' && role !== 'observer') || !protocols.includes('copyrade-presence-v1')) {
        return new Response('Invalid presence authorization.', { status: 401 })
      }
      if (role === 'observer') {
        const pair = new WebSocketPair()
        const [client, server] = Object.values(pair)
        server.serializeAttachment({ kind: 'observer' } satisfies ObserverAttachment)
        this.state.acceptWebSocket(server)
        this.safelySend(server, JSON.stringify({ type: 'presence', browserPresence: true, deviceIds: this.onlineDeviceIds() }))
        return new Response(null, {
          status: 101,
          webSocket: client,
          headers: { 'sec-websocket-protocol': 'copyrade-presence-v1' },
        })
      }
      if (!deviceId) return new Response('Invalid presence authorization.', { status: 401 })
      for (const socket of this.sockets()) {
        const existing = attachment(socket)
        if (existing?.kind === 'presence' && existing.deviceId === deviceId) {
          socket.close(4001, 'Presence replaced')
        }
      }
      const pair = new WebSocketPair()
      const [client, server] = Object.values(pair)
      server.serializeAttachment({
        kind: 'presence',
        deviceId,
        connectedAt: Date.now(),
      } satisfies PresenceAttachment)
      this.state.acceptWebSocket(server)
      this.safelySend(server, JSON.stringify({ type: 'ready', invitations: true }))
      this.notifyObservers()
      return new Response(null, {
        status: 101,
        webSocket: client,
        headers: { 'sec-websocket-protocol': 'copyrade-presence-v1' },
      })
    }

    if (role === 'presence' || role === 'observer' || !deviceId) {
      return new Response('Invalid signaling authorization.', { status: 401 })
    }

    for (const socket of this.sockets()) {
      const existing = attachment(socket)
      if (existing?.kind === 'signal' && existing.role === role && existing.deviceId === deviceId) {
        socket.close(4001, 'Connection replaced')
      }
    }

    const pair = new WebSocketPair()
    const [client, server] = Object.values(pair)
    server.serializeAttachment({ kind: 'signal', role, deviceId } satisfies SignalAttachment)
    this.state.acceptWebSocket(server)
    this.safelySend(server, JSON.stringify({ type: 'joined', role }))
    this.notifyReady(server)

    return new Response(null, {
      status: 101,
      webSocket: client,
      headers: { 'sec-websocket-protocol': 'copyrade-v1' },
    })
  }

  webSocketMessage(socket: WebSocket, message: string | ArrayBuffer): void {
    const own = attachment(socket)
    if (own?.kind === 'presence') {
      if (typeof message !== 'string' || !/^invite:[a-f0-9-]{36}$/.test(message) ||
          this.presenceFor(own.deviceId) !== socket) {
        socket.close(1008, 'Invalid invitation')
        return
      }
      const targetId = message.slice(7)
      const target = this.sockets().find((candidate) => {
        const browser = attachment(candidate)
        return browser?.kind === 'observer' && browser.senderId === targetId &&
          browser.lastSeen !== undefined && isPresenceFresh(null, browser.lastSeen)
      })
      if (target) {
        const expiresAt = Date.now() + 30_000
        socket.serializeAttachment({ ...own, invited: targetId, expiresAt })
        this.safelySend(target, JSON.stringify({ type: 'invite', deviceId: own.deviceId, expiresAt }))
      } else {
        this.safelySend(socket, JSON.stringify({ type: 'unavailable' }))
      }
      return
    }
    if (own?.kind === 'observer') {
      if (own.senderId && typeof message === 'string' && message.startsWith('decline:') && message.length <= 128) {
        const pc = this.presenceFor(message.slice(8))
        const pending = pc && attachment(pc)
        if (pc && pending?.kind === 'presence' && pending.invited === own.senderId &&
            pending.expiresAt && pending.expiresAt > Date.now()) {
          pc.serializeAttachment({ ...pending, invited: undefined, expiresAt: undefined })
          this.safelySend(pc, JSON.stringify({ type: 'declined', senderId: own.senderId }))
        }
        return
      }
      const browser = browserPresence(message)
      if (browser) {
        socket.serializeAttachment({
          kind: 'observer', senderId: browser.senderId, lastSeen: Date.now(),
        } satisfies ObserverAttachment)
        const update = JSON.stringify(browser)
        for (const desktop of this.sockets()) {
          if (attachment(desktop)?.kind === 'presence') this.safelySend(desktop, update)
        }
      }
      if (message === 'refresh' || browser) {
        this.safelySend(
          socket,
          JSON.stringify({ type: 'presence', deviceIds: this.onlineDeviceIds() }),
        )
      } else {
        socket.close(1008, 'Invalid presence message')
      }
      return
    }
    if (typeof message !== 'string' || message.length > 16_384) {
      socket.close(1008, 'Invalid signaling message')
      return
    }
    let value: unknown
    try {
      value = JSON.parse(message)
    } catch {
      socket.close(1008, 'Invalid signaling message')
      return
    }
    if (!isValidSignal(value)) {
      socket.close(1008, 'Invalid signaling message')
      return
    }
    const peer = this.peerFor(socket)
    if (!peer) {
      socket.close(1008, 'No authorized peer')
      return
    }
    this.safelySend(peer, message)
  }

  webSocketClose(socket: WebSocket, code: number): void {
    const own = attachment(socket)
    if (!shouldNotifyPeerOnClose(code)) return
    const peer = this.peerFor(socket)
    if (peer) this.safelySend(peer, JSON.stringify({ type: 'left' }))
    if (own?.kind === 'presence') this.notifyObservers()
  }

  webSocketError(socket: WebSocket): void {
    socket.close(1011, 'Signaling connection failed')
  }
}
