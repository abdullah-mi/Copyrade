type PresenceOptions = {
  authorize(signal: AbortSignal): Promise<{ url: string; ticket: string }>
  heartbeat(): string
  sendOnOpen?: boolean
  onMessage(message: Record<string, unknown>, socket: WebSocket): void
  onDisconnect(code?: number): void
}

export function startPresence(options: PresenceOptions) {
  let retryDelay = 1000
  let retryTimer: ReturnType<typeof setTimeout> | undefined
  let wake: (() => void) | undefined
  let stopAttempt: (() => void) | undefined

  async function connect() {
    const controller = new AbortController()
    let socket: WebSocket | undefined
    let interval: ReturnType<typeof setInterval> | undefined
    let lastReply = Date.now()
    const deadline = setTimeout(() => retry(), 15_000)

    function stop() {
      controller.abort()
      clearTimeout(deadline)
      clearInterval(interval)
      socket?.close()
    }
    stopAttempt = stop
    wake = () => {
      if (Date.now() - lastReply < 25_000) return
      stop()
      options.onDisconnect()
      void connect()
    }

    function retry(code?: number) {
      if (controller.signal.aborted) return
      stop()
      options.onDisconnect(code)
      wake = undefined
      if (code === 4003) return
      wake = () => {
        clearTimeout(retryTimer)
        void connect()
      }
      retryTimer = setTimeout(connect, retryDelay)
      retryDelay = Math.min(retryDelay * 2, 30_000)
    }

    try {
      const { url, ticket } = await options.authorize(controller.signal)
      if (controller.signal.aborted) return
      const current = new WebSocket(url, ['copyrade-presence-v1', ticket])
      socket = current
      current.onclose = (event) => retry(event.code)
      current.onerror = () => current.close()
      current.onopen = () => {
        if (controller.signal.aborted) return
        function sendHeartbeat() {
          if (Date.now() - lastReply >= 25_000) {
            retry()
          } else if (current.readyState === WebSocket.OPEN) {
            current.send(options.heartbeat())
          }
        }
        lastReply = Date.now()
        if (options.sendOnOpen) sendHeartbeat()
        interval = setInterval(sendHeartbeat, 10_000)
      }
      current.onmessage = ({ data }) => {
        if (controller.signal.aborted || typeof data !== 'string' || data.length > 4096) return
        if (data === 'pong') {
          lastReply = Date.now()
          return
        }
        let message: unknown
        try {
          message = JSON.parse(data)
        } catch {
          retry()
          return
        }
        if (!message || typeof message !== 'object' || !('type' in message)) return
        if (message.type === 'ready' || message.type === 'presence') {
          clearTimeout(deadline)
          lastReply = Date.now()
          retryDelay = 1000
        }
        options.onMessage(message, current)
      }
    } catch {
      retry()
    }
  }

  function resume() {
    if (document.visibilityState === 'visible') wake?.()
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', resume)
    window.addEventListener('online', resume)
  }
  void connect()
  return () => {
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', resume)
      window.removeEventListener('online', resume)
    }
    clearTimeout(retryTimer)
    stopAttempt?.()
  }
}
