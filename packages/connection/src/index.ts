export { startPresence } from './presence.js'
export type Role = 'desktop' | 'mobile'
export type ConnectionState = 'disconnected' | 'signaling' | 'connecting' | 'connected' | 'failed'
type Signal = { type: 'offer' | 'answer' | 'candidate'; data: RTCSessionDescriptionInit | RTCIceCandidateInit }

const ICE_SERVERS: RTCIceServer[] = [{ urls: 'stun:stun.cloudflare.com:3478' }]
const CONNECTION_TIMEOUT_MS = 15_000
const DISCONNECTION_GRACE_PERIOD_MS = 5_000
const FAILURE_GRACE_PERIOD_MS = 1_000
const textEncoder = new TextEncoder()
const DATA_BUFFER_LOW_WATER_MARK = 256 * 1024

export class DevelopmentConnection {
  private socket: WebSocket | null = null
  private peer: RTCPeerConnection | null = null
  private channel: RTCDataChannel | null = null
  private pendingCandidates: RTCIceCandidateInit[] = []
  private listeners = new Set<(state: ConnectionState) => void>()
  private messageListeners = new Set<(message: unknown) => void>()
  private connectionTimeout: ReturnType<typeof setTimeout> | null = null
  private disconnectionTimeout: ReturnType<typeof setTimeout> | null = null
  state: ConnectionState = 'disconnected'
  error: string | null = null

  subscribe(listener: (state: ConnectionState) => void): () => void {
    this.listeners.add(listener)
    listener(this.state)
    return () => { this.listeners.delete(listener) }
  }

  subscribeMessages(listener: (message: unknown) => void): () => void {
    this.messageListeners.add(listener)
    return () => { this.messageListeners.delete(listener) }
  }

  private update(state: ConnectionState): void {
    this.state = state
    for (const listener of this.listeners) listener(state)
  }

  private clearConnectionTimeout(): void {
    if (this.connectionTimeout !== null) clearTimeout(this.connectionTimeout)
    this.connectionTimeout = null
  }

  private clearDisconnectionTimeout(): void {
    if (this.disconnectionTimeout !== null) clearTimeout(this.disconnectionTimeout)
    this.disconnectionTimeout = null
  }

  private closeResources(socketCode = 1000, socketReason = 'Connection closed'): void {
    this.clearConnectionTimeout()
    this.clearDisconnectionTimeout()
    const socket = this.socket
    const channel = this.channel
    const peer = this.peer
    this.socket = null
    this.channel = null
    this.peer = null
    this.pendingCandidates = []
    if (socket) {
      socket.onopen = null
      socket.onclose = null
      socket.onerror = null
      socket.onmessage = null
      socket.close(socketCode, socketReason)
    }
    if (channel) {
      channel.onopen = null
      channel.onclose = null
      channel.onerror = null
      channel.onmessage = null
      channel.close()
    }
    if (peer) {
      peer.onicecandidate = null
      peer.onconnectionstatechange = null
      peer.ondatachannel = null
      peer.close()
    }
  }

  private fail(message: string): void {
    this.closeResources()
    this.error = message
    this.update('failed')
  }

  private scheduleFailure(peer: RTCPeerConnection, message: string, delay: number): void {
    if (this.disconnectionTimeout !== null) return
    this.disconnectionTimeout = setTimeout(() => {
      this.disconnectionTimeout = null
      if (this.peer === peer) this.fail(message)
    }, delay)
  }

  private scheduleDisconnect(peer: RTCPeerConnection, delay: number): void {
    if (this.disconnectionTimeout !== null) return
    this.disconnectionTimeout = setTimeout(() => {
      this.disconnectionTimeout = null
      if (this.peer === peer) this.disconnect()
    }, delay)
  }

  private send(signal: Signal): void {
    if (this.socket?.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify(signal))
    }
  }

  private attachChannel(channel: RTCDataChannel, peer: RTCPeerConnection): void {
    if (this.peer !== peer) {
      channel.close()
      return
    }
    this.channel = channel
    channel.onopen = () => {
      if (this.channel === channel && this.peer === peer) {
        this.clearConnectionTimeout()
        this.clearDisconnectionTimeout()
        this.update('connected')
      }
    }
    channel.onclose = () => {
      if (this.channel === channel && this.peer === peer && this.state !== 'failed') {
        this.disconnect()
      }
    }
    channel.onerror = () => {
      if (this.channel === channel && this.peer === peer) {
        this.scheduleFailure(peer, 'The peer connection failed.', FAILURE_GRACE_PERIOD_MS)
      }
    }
    channel.onmessage = (event) => {
      if (this.channel !== channel || this.peer !== peer) return
      for (const listener of this.messageListeners) listener(event.data)
    }
  }

  sendData(message: string): void {
    if (this.channel?.readyState !== 'open') {
      throw new Error('The peer connection is not ready.')
    }
    const maximum = this.peer?.sctp?.maxMessageSize
    if (maximum && Number.isFinite(maximum) && textEncoder.encode(message).byteLength > maximum) {
      throw new RangeError('The message exceeds this connection\'s negotiated size limit.')
    }
    this.channel.send(message)
  }

  async sendDataWithBackpressure(message: string): Promise<void> {
    const channel = this.channel
    if (channel?.readyState !== 'open') throw new Error('The peer connection is not ready.')
    if (channel.bufferedAmount > DATA_BUFFER_LOW_WATER_MARK) {
      channel.bufferedAmountLowThreshold = DATA_BUFFER_LOW_WATER_MARK
      await new Promise<void>((resolve, reject) => {
        const onLow = () => {
          cleanup()
          resolve()
        }
        const onClose = () => {
          cleanup()
          reject(new Error('The peer connection closed during transfer.'))
        }
        const cleanup = () => {
          channel.removeEventListener('bufferedamountlow', onLow)
          channel.removeEventListener('close', onClose)
        }
        channel.addEventListener('bufferedamountlow', onLow, { once: true })
        channel.addEventListener('close', onClose, { once: true })
        if (channel.bufferedAmount <= DATA_BUFFER_LOW_WATER_MARK) onLow()
      })
    }
    if (this.channel !== channel) throw new Error('The peer connection changed during transfer.')
    this.sendData(message)
  }

  async connect(role: Role, code: string, url: string): Promise<void> {
    if (!/^[0-9a-f]{32}$/.test(code)) throw new Error('Enter a 32-character session code.')
    return this.connectWithSocket(role, url, () => new WebSocket(url), (socket) => {
      socket.send(JSON.stringify({ type: 'join', code, role }))
    })
  }

  async connectAuthenticated(role: Role, ticket: string, url: string): Promise<void> {
    if (!/^cpy\.signal\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(ticket) || ticket.length > 2048) {
      throw new Error('The signaling authorization is invalid.')
    }
    return this.connectWithSocket(
      role,
      url,
      () => new WebSocket(url, ['copyrade-v1', ticket]),
      () => {},
      true,
    )
  }

  private async connectWithSocket(
    role: Role,
    url: string,
    createSocket: () => WebSocket,
    onOpen: (socket: WebSocket) => void,
    authenticated = false,
  ): Promise<void> {
    if (!url.startsWith('wss://') && !url.startsWith('ws://127.0.0.1:')) {
      throw new Error('Signaling requires WSS or local loopback.')
    }
    this.closeResources(4001, 'Connection replaced')
    this.error = null
    this.update('signaling')
    let socket: WebSocket
    let peer: RTCPeerConnection
    try {
      socket = createSocket()
      this.socket = socket
      peer = new RTCPeerConnection({ iceServers: ICE_SERVERS })
      this.peer = peer
    } catch {
      this.fail('Could not start the peer connection.')
      return
    }
    if (role === 'mobile' || authenticated) {
      this.connectionTimeout = setTimeout(() => {
        if (this.peer === peer && this.state !== 'connected') {
          this.fail(role === 'mobile'
            ? 'The selected desktop did not connect before the request timed out.'
            : 'The sending device did not connect in time.')
        }
      }, CONNECTION_TIMEOUT_MS)
    }
    peer.onicecandidate = ({ candidate }) => {
      if (this.peer === peer && candidate) {
        this.send({ type: 'candidate', data: candidate.toJSON() })
      }
    }
    peer.onconnectionstatechange = () => {
      if (this.peer !== peer) return
      if (peer.connectionState === 'connected') {
        this.clearDisconnectionTimeout()
      } else if (peer.connectionState === 'failed') {
        this.scheduleFailure(peer, 'The peer connection failed.', FAILURE_GRACE_PERIOD_MS)
      } else if (
        peer.connectionState === 'disconnected' &&
        this.state !== 'failed' &&
        this.disconnectionTimeout === null
      ) {
        this.scheduleDisconnect(peer, DISCONNECTION_GRACE_PERIOD_MS)
      }
    }
    peer.ondatachannel = ({ channel }) => this.attachChannel(channel, peer)
    socket.onopen = () => {
      if (this.socket === socket) {
        onOpen(socket)
      }
    }
    socket.onclose = (event) => {
      if (this.socket === socket) {
        if (event.code === 1000) this.disconnect()
        else this.fail('The signaling connection closed unexpectedly.')
      }
    }
    socket.onerror = () => {
      if (this.socket === socket) this.fail('The signaling connection failed.')
    }
    socket.onmessage = (event) => {
      void this.handleMessage(event.data, role, peer).catch(() => {
        if (this.peer === peer) this.fail('Connection negotiation failed.')
      })
    }
  }

  private async handleMessage(raw: unknown, role: Role, peer: RTCPeerConnection): Promise<void> {
    if (this.peer !== peer || typeof raw !== 'string' || raw.length > 16_384) return
    const message: unknown = JSON.parse(raw)
    if (typeof message !== 'object' || message === null || !('type' in message)) return
    if (message.type === 'left') {
      this.disconnect()
      return
    }
    if (message.type === 'ready') {
      this.update('connecting')
      if (role === 'mobile') {
        this.attachChannel(peer.createDataChannel('copyrade-diagnostic'), peer)
        await peer.setLocalDescription(await peer.createOffer())
        this.send({ type: 'offer', data: peer.localDescription!.toJSON() })
      }
      return
    }
    if (!('data' in message) || typeof message.data !== 'object' || message.data === null) return
    if (message.type === 'offer' && role === 'desktop') {
      await peer.setRemoteDescription(message.data as RTCSessionDescriptionInit)
      await peer.setLocalDescription(await peer.createAnswer())
      this.send({ type: 'answer', data: peer.localDescription!.toJSON() })
    } else if (message.type === 'answer' && role === 'mobile') {
      await peer.setRemoteDescription(message.data as RTCSessionDescriptionInit)
    } else if (message.type === 'candidate') {
      const candidate = message.data as RTCIceCandidateInit
      if (peer.remoteDescription) await peer.addIceCandidate(candidate)
      else this.pendingCandidates.push(candidate)
    }
    if (peer.remoteDescription) {
      for (const candidate of this.pendingCandidates.splice(0)) {
        await peer.addIceCandidate(candidate)
      }
    }
  }

  disconnect(): void {
    this.closeResources()
    this.error = null
    this.update('disconnected')
  }
}
