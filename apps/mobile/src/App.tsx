import { Checkbox } from '../../../ui/Checkbox'
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type ChangeEvent as ReactChangeEvent,
  type ClipboardEvent as ReactClipboardEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react'
import { DevelopmentConnection, type ConnectionState } from '@copyrade/connection'
import {
  BinaryTransferSender,
  MAX_FILE_BYTES,
  TextTransferSender,
  type OutgoingTransferResult,
} from '@copyrade/transfer'
import type { ImageMimeType } from '@copyrade/protocol'
import { authClient } from './auth-client'
import { AccountDetails } from './AccountDetails'
import { DeliveryTime } from '../../../ui/DeliveryTime'
import { DeviceTile } from './DeviceTile'
import { AppearanceSetting } from '../../../ui/AppearanceSetting'
import { CopyradeWordmark } from '../../../ui/CopyradeWordmark'
import { InterfaceIcon } from '../../../ui/InterfaceIcon'
import { useTheme } from '../../../ui/useTheme'
import { RemovalConfirmation } from './RemovalConfirmation'
import './App.css'

const connection = new DevelopmentConnection()

type ClipboardStatus = 'idle' | 'reading' | 'success' | 'error'
type TransferStatus = 'idle' | 'sending' | 'success' | 'error'
type AuthStatus = 'idle' | 'signing-in' | 'signing-out'
type SocialProvider = 'github' | 'google'
type TextSource = 'clipboard' | 'manual'

const MANUAL_SEND_DELAY_MS = 1_000
const MAX_DIAGNOSTIC_IMAGE_BYTES = 16 * 1024 * 1024
const AUTO_CONNECT_STORAGE_KEY = 'copyrade:auto-connect'
const DISCONNECT_CONFIRMATION_STORAGE_KEY = 'copyrade:confirm-disconnect-all'
type Panel = { kind: 'invite'; deviceId: string; expiresAt: number; pending: boolean; decline(): void } | { kind: 'settings' | 'account' | 'disconnect-all' } | { kind: 'device' | 'remove' | 'rename'; deviceId: string }

const AUTHORIZATION_HOSTS: Record<SocialProvider, string> = {
  github: 'github.com',
  google: 'accounts.google.com',
}

type AuthSession = {
  user: {
    name: string
    email: string
  }
}
type RegisteredDevice = {
  id: string
  name: string
  platform: 'windows'
  createdAt: number
  lastSeenAt: number | null
  online: boolean
}
type EnrollmentReview = {
  userCode: string
  deviceName: string
  platform: 'windows'
  expiresAt: number
  approved: boolean
}

function getAuthCallbackMessage(): string {
  const error = new URL(location.href).searchParams.get('error')

  switch (error) {
    case 'account_not_linked':
      return 'That identity is not linked to this Copyrade account. Sign in with the original method, then link it from account settings.'
    case 'email_not_found':
    case 'email_is_missing':
      return 'The provider did not supply an email address. Check its email-sharing permission and try again.'
    case 'email_not_verified':
      return 'Copyrade requires a verified email address from the provider you use to sign in.'
    case null:
      return ''
    default:
      return 'Couldn’t sign in. Try again.'
  }
}

function formatImageSize(bytes: number): string {
  if (bytes < 1_000_000) return `${Math.ceil(bytes / 1_000)} KB`
  return `${(bytes / 1_000_000).toFixed(1)} MB`
}

function statusCopy(message: string): string {
  return message.endsWith('.') && !message.endsWith('..') ? message.slice(0, -1) : message
}

function getImageDimensions(blob: Blob): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(blob)
    const image = new Image()

    image.onload = () => {
      URL.revokeObjectURL(objectUrl)
      resolve({ width: image.naturalWidth, height: image.naturalHeight })
    }
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      reject(new Error('Image decoding failed'))
    }
    image.src = objectUrl
  })
}

function senderPlatform() {
  const agent = navigator.userAgent
  if (/iPhone/.test(agent)) return 'iPhone'
  if (/iPad/.test(agent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'iPad'
  if (/Android/.test(agent)) return 'Android'
  if (/Windows/.test(agent)) return 'Windows'
  if (/Macintosh/.test(agent)) return 'Mac'
  if (/Linux/.test(agent)) return 'Linux'
  return 'Web browser'
}

const senderNameKey = 'copyrade:sender-name'

function App() {
  const [senderId] = useState(() => crypto.randomUUID?.())
  const [senderName, setSenderName] = useState(() => {
    try {
      return localStorage.getItem(senderNameKey) ?? ''
    } catch {
      return ''
    }
  })
  const [panel, setPanel] = useState<Panel | null>(() =>
    new URLSearchParams(location.search).get('panel') === 'account' ? { kind: 'account' } : null)
  const [deviceNameDraft, setDeviceNameDraft] = useState('')
  const [renameError, setRenameError] = useState('')
  const [isRenamingDevice, setIsRenamingDevice] = useState(false)
  const [showAutoConnectHelp, setShowAutoConnectHelp] = useState(false)
  const dialogRef = useRef<HTMLDialogElement>(null)
  const dialogHeading = useRef<HTMLHeadingElement>(null)
  const settingsButton = useRef<HTMLButtonElement>(null)
  const accountButton = useRef<HTMLButtonElement>(null)
  const textField = useRef<HTMLTextAreaElement>(null)
  const headerPanel = panel?.kind === 'settings' || panel?.kind === 'account' ? panel.kind : null
  const dialogOpen = Boolean(panel) && headerPanel === null
  const { theme, changeTheme } = useTheme()
  const [session, setSession] = useState<AuthSession | null>(null)
  const [sessionCheck, setSessionCheck] = useState<'pending' | 'ready' | 'failed'>('pending')
  const [sessionCheckAttempt, setSessionCheckAttempt] = useState(0)
  const [authStatus, setAuthStatus] = useState<AuthStatus>('idle')
  const [authMessage, setAuthMessage] = useState(getAuthCallbackMessage)
  const [devices, setDevices] = useState<RegisteredDevice[]>([])
  const deviceRefreshEpoch = useRef(0)
  const [deviceMessage, setDeviceMessage] = useState('')
  const [isRefreshingDevices, setIsRefreshingDevices] = useState(false)
  const [enrollmentReview, setEnrollmentReview] = useState<EnrollmentReview | null>(null)
  const [enrollmentMessage, setEnrollmentMessage] = useState('')
  const [activeDeviceId, setActiveDeviceId] = useState<string | null>(null)
  const [isRequestingConnection, setIsRequestingConnection] = useState(false)
  const [autoConnect, setAutoConnect] = useState(() => {
    try {
      return localStorage.getItem(AUTO_CONNECT_STORAGE_KEY) === 'true'
    } catch {
      return false
    }
  })
  const [confirmDisconnectAll, setConfirmDisconnectAll] = useState(() => {
    try {
      return localStorage.getItem(DISCONNECT_CONFIRMATION_STORAGE_KEY) !== 'false'
    } catch {
      return true
    }
  })
  const [connectionState, setConnectionState] = useState<ConnectionState>('disconnected')
  const [connectionError, setConnectionError] = useState('')
  const [clipboardText, setClipboardText] = useState('')
  const [status, setStatus] = useState<ClipboardStatus>('idle')
  const [statusMessage, setStatusMessage] = useState(
    'Type text below or paste from the clipboard.',
  )
  const [showImagePicker, setShowImagePicker] = useState(false)
  const [transferStatus, setTransferStatus] = useState<TransferStatus>('idle')
  const [transferMessage, setTransferMessage] = useState('')
  const [delivery, setDelivery] = useState<{ at: number; label: string } | null>(null)
  const transferSender = useRef<TextTransferSender | null>(null)
  const imageTransferSender = useRef<BinaryTransferSender | null>(null)
  const fileTransferSender = useRef<BinaryTransferSender | null>(null)
  const fileConnectionGeneration = useRef(0)
  const textSource = useRef<TextSource>('manual')
  const transferInFlight = useRef(false)
  const activeTransferText = useRef('')
  const queuedTransferText = useRef('')
  const lastSentText = useRef('')
  const clipboardImage = useRef<Blob | null>(null)
  const pendingImage = useRef<Blob | null>(null)
  const connectionRequest = useRef<AbortController | null>(null)
  const attemptedConnectionThisVisit = useRef(false)
  const autoConnectPaused = useRef(false)
  const pasteRequestTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (dialogOpen && !dialog.open) {
      dialog.showModal()
      dialogHeading.current?.focus({ preventScroll: true })
    }
    if (!dialogOpen && dialog.open) dialog.close()
  }, [dialogOpen])

  useLayoutEffect(() => {
    const field = textField.current
    if (!field) return
    const viewport = window.visualViewport

    function fitText() {
      if (!field) return
      const scrollTop = field.scrollTop
      field.style.height = 'auto'
      const viewportBottom = viewport ? viewport.height + viewport.offsetTop : window.innerHeight
      const available = viewportBottom - Math.max(0, field.getBoundingClientRect().top) - 20
      const limit = Math.min(420, Math.max(128, available))
      const contentHeight = field.scrollHeight + field.offsetHeight - field.clientHeight
      field.style.height = `${Math.ceil(Math.min(contentHeight, limit))}px`
      field.scrollTop = scrollTop
    }

    fitText()
    window.addEventListener('resize', fitText)
    viewport?.addEventListener('resize', fitText)
    return () => {
      window.removeEventListener('resize', fitText)
      viewport?.removeEventListener('resize', fitText)
    }
  }, [clipboardText, session])

  function dismissHeaderPanel() {
    const trigger = headerPanel === 'settings' ? settingsButton : accountButton
    setPanel(null)
    trigger.current?.focus()
  }

  function clearPasteRequestTimer() {
    if (pasteRequestTimer.current) clearTimeout(pasteRequestTimer.current)
    pasteRequestTimer.current = null
  }

  const refreshDevices = useCallback(async () => {
    const epoch = deviceRefreshEpoch.current
    const response = await fetch('/api/devices')
    if (!response.ok) throw new Error('Device list failed')
    const body = (await response.json()) as { devices: RegisteredDevice[] }
    if (epoch !== deviceRefreshEpoch.current) return
    setDevices(body.devices)
    setDeviceMessage('')
  }, [])

  async function handleRefreshDevices(button: HTMLButtonElement) {
    setIsRefreshingDevices(true)
    let complete = false
    const refresh = refreshDevices().catch(() => {
      setDeviceMessage('Could not refresh devices.')
    }).finally(() => { complete = true })

    const icon = button.querySelector('svg')
    if (icon && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      do {
        const turn = icon.animate([{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }], {
          duration: 650,
          easing: 'cubic-bezier(0.42, 0, 0.25, 1)',
        })
        try {
          await turn.finished
        } catch {
          break
        }
      } while (!complete && icon.isConnected)
    }
    await refresh
    setIsRefreshingDevices(false)
  }

  const sendText = useCallback((text: string, force = false) => {
    if (text.length === 0 || (!force && text === lastSentText.current)) return false
    if (connection.state !== 'connected') return false
    if (transferInFlight.current) {
      queuedTransferText.current = text
      setTransferMessage('Waiting to send the latest changes...')
      return false
    }
    if (!transferSender.current) return false

    transferInFlight.current = true
    activeTransferText.current = text
    queuedTransferText.current = ''
    setTransferStatus('sending')
    setTransferMessage('Sending...')
    try {
      transferSender.current.sendText(text)
      return true
    } catch (error) {
      transferInFlight.current = false
      activeTransferText.current = ''
      setTransferStatus('error')
      setTransferMessage(error instanceof Error ? error.message : 'The transfer could not be sent.')
      return false
    }
  }, [])

  const sendImage = useCallback(async (blob: Blob) => {
    if (connection.state !== 'connected' || !imageTransferSender.current) {
      setTransferStatus('idle')
      setTransferMessage('Connect to a device before sending.')
      return false
    }
    if (transferInFlight.current) {
      setTransferStatus('error')
      setTransferMessage('Wait for the current transfer to finish.')
      return false
    }
    if (blob.type !== 'image/png' && blob.type !== 'image/jpeg') {
      setTransferStatus('error')
      setTransferMessage('Copyrade currently supports PNG and JPEG images.')
      return false
    }
    transferInFlight.current = true
    setTransferStatus('sending')
    setTransferMessage('Sending image...')
    try {
      const bytes = new Uint8Array(await blob.arrayBuffer())
      await imageTransferSender.current.sendImage(blob.type as ImageMimeType, bytes)
      return true
    } catch (error) {
      transferInFlight.current = false
      setTransferStatus('error')
      setTransferMessage(error instanceof Error ? error.message : 'The image could not be sent.')
      return false
    }
  }, [])

  useEffect(() => {
    if (connectionState !== 'connected' || !pendingImage.current) return
    const image = pendingImage.current
    pendingImage.current = null
    void sendImage(image).then((started) => {
      if (!started) pendingImage.current = image
    })
  }, [connectionState, sendImage])

  useEffect(() => {
    let disposed = false

    void authClient
      .getSession()
      .then((result) => {
        if (disposed) return
        if (result.error) {
          setSessionCheck('failed')
          return
        }

        setSession(result.data)
        setSessionCheck('ready')
      })
      .catch(() => {
        if (!disposed) setSessionCheck('failed')
      })

    return () => {
      disposed = true
    }
  }, [sessionCheckAttempt])

  useEffect(() => {
    const url = new URL(location.href)
    if (!url.searchParams.has('error')) return

    url.searchParams.delete('error')
    url.searchParams.delete('error_description')
    history.replaceState(history.state, '', url)
  }, [])

  useEffect(() => {
    if (sessionCheck !== 'ready') return

    const destination = session ? '/app' : '/login'
    if (location.pathname !== destination) {
      const url = new URL(location.href)
      url.pathname = destination
      history.replaceState(history.state, '', url)
    }
  }, [sessionCheck, session])

  useEffect(() => {
    if (!session) return
    let disposed = false

    const initialDeviceRefresh = setTimeout(() => {
      void refreshDevices().catch(() => {
        if (!disposed) setDeviceMessage('Registered devices could not be loaded.')
      })
    }, 0)

    const enrollmentCode = new URL(location.href).searchParams.get('enroll')
    if (enrollmentCode) {
      void fetch(`/api/device-enrollments?code=${encodeURIComponent(enrollmentCode)}`)
        .then(async (response) => {
          if (!response.ok) throw new Error('Enrollment lookup failed')
          const body = (await response.json()) as { enrollment: EnrollmentReview }
          if (!disposed) setEnrollmentReview(body.enrollment)
        })
        .catch(() => {
          if (!disposed) {
            setEnrollmentMessage('This device enrollment code is invalid or expired.')
          }
        })
    }

    return () => {
      disposed = true
      clearTimeout(initialDeviceRefresh)
    }
  }, [session, refreshDevices])

  const isEnrollmentPage = Boolean(enrollmentReview) || new URLSearchParams(location.search).has('enroll')
  const receiveInvitation = useEffectEvent((deviceId: string, expiresAt: number, decline: () => void) => {
    if (panel || !session || authStatus !== 'idle' || isEnrollmentPage || connectionRequest.current ||
        document.visibilityState !== 'visible' || expiresAt <= Date.now() ||
        (connection.state !== 'disconnected' && connection.state !== 'failed') ||
        !devices.some((device) => device.id === deviceId && device.online)) return
    autoConnectPaused.current = true
    const pending = Boolean(pendingImage.current || (clipboardText && clipboardText !== lastSentText.current))
    setPanel({ kind: 'invite', deviceId, expiresAt, pending, decline })
  })

  useEffect(() => {
    if (panel?.kind !== 'invite') return
    const timer = setTimeout(() => setPanel(null), Math.max(0, panel.expiresAt - Date.now()))
    return () => clearTimeout(timer)
  }, [panel])

  const describeBrowser = useEffectEvent(() => {
    const platform = senderPlatform()
    return JSON.stringify({
      type: 'refresh', senderId, name: senderName.trim() || platform,
      computer: ['Windows', 'Mac', 'Linux'].includes(platform),
    })
  })

  useEffect(() => {
    if (!session) return
    let disposed = false
    let socket: WebSocket | null = null
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null
    let refreshTimer: ReturnType<typeof setInterval> | null = null
    let retryDelay = 1_000

    const connectPresence = async () => {
      try {
        const response = await fetch('/api/presence-ticket', { method: 'POST' })
        const authorization = (await response.json()) as { ticket?: string }
        if (!response.ok || !authorization.ticket) throw new Error('Presence unavailable')
        if (disposed) return
        const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
        socket = new WebSocket(`${protocol}//${location.host}/api/presence`, [
          'copyrade-presence-v1',
          authorization.ticket,
        ])
        let sharePresence = false
        function refresh() {
          if (socket?.readyState === WebSocket.OPEN) socket.send(sharePresence && senderId ? describeBrowser() : 'refresh')
        }
        socket.onopen = () => {
          refreshTimer = setInterval(refresh, 10_000)
        }
        socket.onmessage = (event) => {
          if (typeof event.data !== 'string' || event.data.length > 4096) return
          try {
            const message: unknown = JSON.parse(event.data)
            if (message && typeof message === 'object' && 'type' in message && message.type === 'invite' &&
                'deviceId' in message && typeof message.deviceId === 'string' &&
                'expiresAt' in message && typeof message.expiresAt === 'number') {
              receiveInvitation(message.deviceId, message.expiresAt, () => {
                if (socket?.readyState === WebSocket.OPEN) socket.send('decline:' + message.deviceId)
              })
              return
            }
            if (
              message &&
              typeof message === 'object' &&
              'type' in message &&
              message.type === 'presence'
            ) {
              retryDelay = 1_000
              if ('browserPresence' in message && message.browserPresence === true && !sharePresence) {
                sharePresence = true
                refresh()
              }
              void refreshDevices()
            }
          } catch {
            socket?.close(1008, 'Invalid presence message')
          }
        }
        socket.onclose = () => {
          if (disposed) return
          if (refreshTimer) clearInterval(refreshTimer)
          refreshTimer = null
          socket = null
          reconnectTimer = setTimeout(() => void connectPresence(), retryDelay)
          retryDelay = Math.min(retryDelay * 2, 30_000)
        }
        socket.onerror = () => socket?.close()
      } catch {
        if (disposed) return
        reconnectTimer = setTimeout(() => void connectPresence(), retryDelay)
        retryDelay = Math.min(retryDelay * 2, 30_000)
      }
    }

    void connectPresence()
    return () => {
      disposed = true
      if (reconnectTimer) clearTimeout(reconnectTimer)
      if (refreshTimer) clearInterval(refreshTimer)
      socket?.close(1000, 'Presence stopped')
    }
  }, [session, refreshDevices, senderId])

  useEffect(() => {
    function recordDelivery(label = 'Sent') {
      setDelivery({ at: Date.now(), label })
      setTransferStatus('success')
      setTransferMessage('')
    }

    function handleTransferResult(result: OutgoingTransferResult) {
      const completedText = activeTransferText.current
      activeTransferText.current = ''
      transferInFlight.current = false
      if (result.ok) {
        lastSentText.current = completedText
        recordDelivery()
      } else {
        setTransferStatus('error')
        switch (result.reason) {
          case 'acknowledgement_size_mismatch':
            setTransferMessage('Windows returned an acknowledgement with the wrong size.')
            break
          case 'connection_closed':
            setTransferMessage('The connection closed before Windows acknowledged the transfer.')
            break
          case 'invalid_response':
            setTransferMessage('Windows returned an invalid response.')
            break
          case 'remote_error':
            setTransferMessage(result.remoteMessage ?? 'Windows rejected the transfer.')
            break
          case 'timeout':
            setTransferMessage('Windows did not acknowledge the clipboard write in time.')
            break
        }
      }

      const queuedText = queuedTransferText.current
      queuedTransferText.current = ''
      if (queuedText && queuedText !== completedText && connection.state === 'connected') {
        queueMicrotask(() => sendText(queuedText))
      } else if (pendingImage.current && connection.state === 'connected') {
        const image = pendingImage.current
        pendingImage.current = null
        queueMicrotask(() => {
          void sendImage(image).then((started) => {
            if (!started) pendingImage.current = image
          })
        })
      }
    }

    const sender = new TextTransferSender(
      (message) => connection.sendData(message),
      handleTransferResult,
    )
    const imageSender = new BinaryTransferSender(
      (message) => connection.sendDataWithBackpressure(message),
      (result) => {
        transferInFlight.current = false
        if (result.ok) {
          recordDelivery()
        } else {
          setTransferStatus('error')
          setTransferMessage(
            result.remoteMessage ?? (
              result.reason === 'timeout'
                ? 'Windows did not acknowledge the image in time.'
                : 'The image transfer did not complete.'
            ),
          )
        }
      },
    )
    const fileSender = new BinaryTransferSender(
      (message) => connection.sendDataWithBackpressure(message),
      (result) => {
        transferInFlight.current = false
        if (result.ok) {
          recordDelivery('Received on Windows')
        } else {
          setTransferStatus('error')
          setTransferMessage(result.remoteMessage ?? 'The file transfer did not complete.')
        }
      },
    )
    transferSender.current = sender
    imageTransferSender.current = imageSender
    fileTransferSender.current = fileSender
    const unsubscribeState = connection.subscribe((state) => {
      setConnectionState(state)
      setConnectionError(connection.error ?? '')
      if (state === 'disconnected' || state === 'failed') setActiveDeviceId(null)
      if (state !== 'connected') {
        fileConnectionGeneration.current += 1
        sender.connectionClosed()
        imageSender.connectionClosed()
        fileSender.connectionClosed()
      }
    })
    const unsubscribeMessages = connection.subscribeMessages((raw) => {
      if (!sender.handleMessage(raw) && !imageSender.handleMessage(raw)) fileSender.handleMessage(raw)
    })

    return () => {
      unsubscribeState()
      unsubscribeMessages()
      sender.dispose()
      imageSender.dispose()
      fileSender.dispose()
      if (transferSender.current === sender) transferSender.current = null
      if (imageTransferSender.current === imageSender) imageTransferSender.current = null
      if (fileTransferSender.current === fileSender) fileTransferSender.current = null
    }
  }, [sendImage, sendText])

  useEffect(() => {
    if (
      textSource.current !== 'manual' ||
      connectionState !== 'connected' ||
      transferStatus === 'sending' ||
      clipboardText.length === 0 ||
      clipboardText === lastSentText.current
    ) {
      return
    }
    const timer = setTimeout(() => sendText(clipboardText), MANUAL_SEND_DELAY_MS)
    return () => clearTimeout(timer)
  }, [clipboardText, connectionState, sendText, transferStatus])

  const handleConnect = useCallback(async (deviceId: string) => {
    if (connectionRequest.current) return
    if (connection.state !== 'disconnected' && connection.state !== 'failed') return

    const request = new AbortController()
    connectionRequest.current = request
    autoConnectPaused.current = false
    attemptedConnectionThisVisit.current = true
    setIsRequestingConnection(true)
    setConnectionError('')
    setActiveDeviceId(deviceId)
    try {
      const ticketResponse = await fetch('/api/connection-requests', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ deviceId, senderId, senderName: senderName.trim(), platform: senderPlatform() }),
        signal: request.signal,
      })
      const authorization = (await ticketResponse.json()) as {
        ticket?: string
        error?: string
      }
      if (request.signal.aborted) return
      if (!ticketResponse.ok || !authorization.ticket) {
        throw new Error(
          authorization.error === 'DEVICE_NOT_FOUND'
            ? 'That Windows device is no longer registered.'
            : authorization.error === 'DEVICE_OFFLINE'
              ? 'That Windows device is offline.'
            : 'Signaling authorization could not be created.',
        )
      }
      const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
      await connection.connectAuthenticated(
        'mobile',
        authorization.ticket,
        `${protocol}//${location.host}/api/signal`,
      )
    } catch (error) {
      if (request.signal.aborted) return
      setActiveDeviceId(null)
      setConnectionError(error instanceof Error ? error.message : 'Connection failed.')
    } finally {
      if (connectionRequest.current === request) {
        connectionRequest.current = null
        setIsRequestingConnection(false)
      }
    }
  }, [senderName, senderId])

  useEffect(() => {
    if (!session || authStatus !== 'idle' || isEnrollmentPage) return

    function refreshOnReturn() {
      if (document.visibilityState !== 'visible') return
      attemptedConnectionThisVisit.current = false
      void refreshDevices().catch(() => undefined)
    }

    document.addEventListener('visibilitychange', refreshOnReturn)
    return () => document.removeEventListener('visibilitychange', refreshOnReturn)
  }, [session, authStatus, isEnrollmentPage, refreshDevices])

  useEffect(() => {
    if (!session || authStatus !== 'idle' || !autoConnect || isEnrollmentPage || panel?.kind === 'invite' ||
        (connectionState !== 'disconnected' && connectionState !== 'failed') ||
        isRequestingConnection) return

    const online = devices.filter((device) => device.online)
    if (online.length !== 1) return
    const deviceId = online[0].id
    const timer = setTimeout(() => {
      if (document.visibilityState !== 'visible' || attemptedConnectionThisVisit.current ||
          autoConnectPaused.current || transferInFlight.current || pendingImage.current ||
          (clipboardText && clipboardText !== lastSentText.current)) return
      void handleConnect(deviceId)
    }, 0)
    return () => clearTimeout(timer)
  }, [session, authStatus, autoConnect, devices, isEnrollmentPage, panel?.kind, connectionState,
    isRequestingConnection, clipboardText, handleConnect])

  function handleAutoConnectChange(enabled: boolean) {
    if (enabled) {
      autoConnectPaused.current = false
      attemptedConnectionThisVisit.current = false
    }
    setAutoConnect(enabled)
    try {
      localStorage.setItem(AUTO_CONNECT_STORAGE_KEY, String(enabled))
    } catch {
      // The toggle still works for this page if storage is unavailable.
    }
  }

  function disconnectFromDevice() {
    autoConnectPaused.current = true
    connectionRequest.current?.abort()
    connectionRequest.current = null
    setIsRequestingConnection(false)
    connection.disconnect()
    setActiveDeviceId(null)
  }

  function changeDisconnectConfirmation(enabled: boolean) {
    setConfirmDisconnectAll(enabled)
    try {
      localStorage.setItem(DISCONNECT_CONFIRMATION_STORAGE_KEY, String(enabled))
    } catch {
      // The setting still applies until the page reloads.
    }
  }

  function requestDisconnectAll() {
    if (confirmDisconnectAll) setPanel({ kind: 'disconnect-all' })
    else disconnectFromDevice()
  }

  async function inspectImage(blob: Blob) {
    if (!blob.type.startsWith('image/') || blob.size === 0) {
      throw new Error('Invalid image data')
    }
    if (blob.size > MAX_DIAGNOSTIC_IMAGE_BYTES) {
      clipboardImage.current = null
      setStatus('error')
      setStatusMessage('The image is larger than 16 MB.')
      return
    }

    const dimensions = await getImageDimensions(blob)
    clipboardImage.current = blob
    pendingImage.current = blob
    textSource.current = 'manual'
    setClipboardText('')
    setShowImagePicker(false)
    setStatus('success')
    setStatusMessage(
      `${blob.type} · ${dimensions.width.toLocaleString()} × ${dimensions.height.toLocaleString()} · ${formatImageSize(blob.size)}`,
    )
    setTransferStatus('idle')
    setTransferMessage(
      connection.state === 'connected'
        ? 'Image is ready to send.'
        : 'Connect to a device before sending.',
    )
    if (connection.state === 'connected') {
      pendingImage.current = null
      if (!await sendImage(blob)) pendingImage.current = blob
    }
  }

  function acceptPastedText(text: string) {
    clipboardImage.current = null
    pendingImage.current = null
    textSource.current = 'clipboard'
    setClipboardText(text)
    setShowImagePicker(false)
    setStatus('success')
    setStatusMessage('Clipboard text read successfully.')
    if (connection.state === 'connected') {
      sendText(text, true)
    } else {
      setTransferStatus('idle')
      setTransferMessage('Connect to a device before sending.')
    }
  }

  async function handlePaste(event: ReactClipboardEvent<HTMLDivElement>) {
    event.preventDefault()
    clearPasteRequestTimer()
    const data = event.clipboardData
    const image = [...data.files].find((candidate) => candidate.type.startsWith('image/'))
      ?? [...data.items]
        .find((item) => item.kind === 'file' && item.type.startsWith('image/'))
        ?.getAsFile()

    if (image) {
      setStatus('reading')
      setStatusMessage('Reading image...')
      try {
        await inspectImage(image)
      } catch {
        clipboardImage.current = null
        setShowImagePicker(true)
        setStatus('error')
        setStatusMessage('Could not read the clipboard image.')
      }
      return
    }

    const text = data.getData('text/plain').trim()
      || data.getData('text/uri-list').trim()
    if (text) {
      acceptPastedText(text)
      return
    }

    const containsFile = data.files.length > 0 || [...data.items].some((item) => item.kind === 'file')
    const advertisesImage = [...data.types, ...Array.from(data.items, (item) => item.type)]
      .some((type) => type.startsWith('image/'))
    setShowImagePicker(advertisesImage)
    setStatus('error')
    setStatusMessage(
      advertisesImage ? 'Could not read the clipboard image'
        : containsFile ? 'This clipboard file type is not supported'
          : 'No text or image found on the clipboard',
    )
  }

  async function handleImageSelection(event: ReactChangeEvent<HTMLInputElement>) {
    clearPasteRequestTimer()
    const input = event.currentTarget
    const image = input.files?.[0]
    input.value = ''
    if (!image) return

    setStatus('reading')
    setStatusMessage('Reading image...')
    try {
      await inspectImage(image)
    } catch {
      clipboardImage.current = null
      setStatus('error')
      setStatusMessage('Could not read the selected image.')
    }
  }

  async function handleFileSelection(event: ReactChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget
    const file = input.files?.[0]
    input.value = ''
    const sender = fileTransferSender.current
    if (!file || !sender || transferInFlight.current) return

    if (!/\.(?:png|jpe?g|heic|heif)$/i.test(file.name) || file.size === 0 || file.size > MAX_FILE_BYTES) {
      setTransferStatus('error')
      setTransferMessage('Choose a JPEG, PNG, HEIC, or HEIF file up to 16 MiB.')
      return
    }
    if (connection.state !== 'connected') return

    transferInFlight.current = true
    setTransferStatus('sending')
    setTransferMessage('Sending file…')
    const generation = fileConnectionGeneration.current
    try {
      const bytes = new Uint8Array(await file.arrayBuffer())
      if (generation !== fileConnectionGeneration.current) throw new Error('The connection changed.')
      await sender.sendFile(file.name, bytes)
      setTransferMessage((current) => current === 'Sending file…' ? 'Waiting for Windows' : current)
    } catch {
      transferInFlight.current = false
      setTransferStatus('error')
      setTransferMessage('Could not send the selected file.')
    }
  }

  function handlePasteRequest() {
    if (!window.isSecureContext) {
      setStatus('error')
      setStatusMessage('Clipboard access requires HTTPS or localhost.')
      return
    }

    clearPasteRequestTimer()
    setShowImagePicker(false)
    setStatus('reading')
    setStatusMessage('Choose Paste to read the clipboard.')
    pasteRequestTimer.current = setTimeout(() => {
      pasteRequestTimer.current = null
      setStatus('error')
      setStatusMessage('Paste was cancelled')
    }, 8_000)
    document.execCommand('paste')
  }

  function handlePasteKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key !== 'Enter' && event.key !== ' ') return
    event.preventDefault()
    handlePasteRequest()
  }

  function handleClearPreview() {
    clearPasteRequestTimer()
    clipboardImage.current = null
    pendingImage.current = null
    textSource.current = 'manual'
    setClipboardText('')
    setShowImagePicker(false)
    setStatus('idle')
    setStatusMessage('Type text below or paste from the clipboard.')
    setTransferStatus('idle')
    setTransferMessage('')
  }

  function handleTextChange(value: string) {
    clearPasteRequestTimer()
    clipboardImage.current = null
    pendingImage.current = null
    textSource.current = 'manual'
    setClipboardText(value)
    setShowImagePicker(false)
    setStatus(value.length > 0 ? 'success' : 'idle')
    setStatusMessage(value.length > 0 ? 'Text is ready to send.' : 'Enter or paste text.')
    setTransferStatus('idle')
    setTransferMessage(
      connection.state === 'connected'
        ? 'Waiting for you to finish typing...'
        : 'Connect to a device before sending.',
    )
  }

  function handleTextBlur() {
    if (textSource.current === 'manual') sendText(clipboardText)
  }

  async function handleSignIn(provider: SocialProvider) {
    setAuthStatus('signing-in')
    setAuthMessage('')

    try {
      const enrollmentCode = new URL(location.href).searchParams.get('enroll')
      const unlink = new URL(location.href).searchParams.get('unlink')
      const accountPath = '/app?panel=account' + (unlink === 'google' || unlink === 'github' ? '&unlink=' + unlink : '')
      const callbackURL = enrollmentCode
        ? `/app?enroll=${encodeURIComponent(enrollmentCode)}`
        : panel?.kind === 'account' ? accountPath : '/app'
      const result = await authClient.signIn.social({
        provider,
        callbackURL,
        disableRedirect: true,
      })

      if (result.error) {
        setAuthStatus('idle')
        setAuthMessage('Couldn’t start signing in. Try again.')
        return
      }

      const authorizationUrl = result.data?.url
      if (!authorizationUrl) throw new Error('Missing authorization URL')
      const destination = new URL(authorizationUrl)
      if (
        destination.protocol !== 'https:' ||
        destination.hostname !== AUTHORIZATION_HOSTS[provider]
      ) {
        throw new Error('Unexpected authorization URL')
      }
      location.assign(destination.href)
    } catch {
      setAuthStatus('idle')
      setAuthMessage('Couldn’t start signing in. Try again.')
    }
  }

  async function handleSignOut() {
    setAuthStatus('signing-out')
    setAuthMessage('')

    try {
      const result = await authClient.signOut()
      if (result.error) {
        setAuthStatus('idle')
        setAuthMessage('Sign-out did not complete. Try again.')
        return
      }

      disconnectFromDevice()
      location.assign('/login')
    } catch {
      setAuthStatus('idle')
      setAuthMessage('Sign-out did not complete. Try again.')
    }
  }

  async function handleApproveEnrollment() {
    if (!enrollmentReview) return
    setEnrollmentMessage('Approving this device...')
    try {
      const response = await fetch('/api/device-enrollments/approve', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ userCode: enrollmentReview.userCode }),
      })
      if (!response.ok) throw new Error('Approval failed')
      setEnrollmentReview({ ...enrollmentReview, approved: true })
      setEnrollmentMessage(
        `${enrollmentReview.deviceName} is approved. Return to the Windows app to finish.`,
      )
      const url = new URL(location.href)
      url.searchParams.delete('enroll')
      history.replaceState(history.state, '', url)
    } catch {
      setEnrollmentMessage('This device could not be approved. The code may have expired.')
    }
  }

  function openDeviceRename(device: RegisteredDevice) {
    setDeviceNameDraft(device.name)
    setRenameError('')
    setPanel({ kind: 'rename', deviceId: device.id })
  }

  async function handleRenameDevice(deviceId: string) {
    if (isRenamingDevice || !deviceNameDraft.trim()) return
    setIsRenamingDevice(true)
    setRenameError('')
    try {
      const response = await fetch(`/api/devices/${encodeURIComponent(deviceId)}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: deviceNameDraft }),
        signal: AbortSignal.timeout(10_000),
      })
      if (response.status === 404) {
        setRenameError('This PC is no longer registered')
        void refreshDevices().catch(() => undefined)
        return
      }
      if (response.status === 400) {
        setRenameError('Enter a name between 1 and 64 characters')
        return
      }
      if (!response.ok) throw new Error('Rename failed')
      const { name } = await response.json() as { name?: unknown }
      if (typeof name !== 'string') throw new Error('Missing device name')
      deviceRefreshEpoch.current += 1
      setDevices((current) => current.map((device) => device.id === deviceId ? { ...device, name } : device))
      setPanel({ kind: 'device', deviceId })
    } catch {
      setRenameError('Couldn’t rename this PC. Try again')
    } finally {
      setIsRenamingDevice(false)
    }
  }

  async function handleRevokeDevice(deviceId: string) {
    setDeviceMessage('Removing device...')
    try {
      const response = await fetch(`/api/devices/${encodeURIComponent(deviceId)}`, {
        method: 'DELETE',
      })
      if (!response.ok) throw new Error('Revocation failed')
      if (activeDeviceId === deviceId) {
        disconnectFromDevice()
      }
      setDevices((current) => current.filter((device) => device.id !== deviceId))
      setDeviceMessage('Device removed.')
    } catch {
      setDeviceMessage('The device could not be removed.')
    }
  }

  if (sessionCheck !== 'ready') {
    return (
      <main className="sign-in-shell" aria-labelledby="page-title">
        <section className="sign-in-content" aria-busy={sessionCheck === 'pending'}>
          <CopyradeWordmark />
          {sessionCheck === 'pending' ? (
            <span className="sr-only" role="status">Checking whether you’re signed in</span>
          ) : (
            <>
              <p role="alert">Copyrade could not check whether you’re signed in</p>
              <button
                type="button"
                className="primary-button"
                onClick={() => {
                  setSessionCheck('pending')
                  setSessionCheckAttempt((attempt) => attempt + 1)
                }}
              >
                Try again
              </button>
            </>
          )}
        </section>
      </main>
    )
  }

  if (!session) {
    return (
      <main className="sign-in-shell" aria-labelledby="page-title">
        <section className="sign-in-content">
          <CopyradeWordmark />
          <div className="sign-in-actions">
            <button
              type="button"
              className="provider-button"
              onClick={() => void handleSignIn('google')}
              disabled={authStatus !== 'idle'}
            >
              <img src="/google-sign-in.png" alt="" />
              <span>Continue with Google</span>
            </button>
            <button
              type="button"
              className="provider-button provider-github"
              onClick={() => void handleSignIn('github')}
              disabled={authStatus !== 'idle'}
            >
              <img src="/github-sign-in.svg" alt="" />
              <span>Continue with GitHub</span>
            </button>
          </div>
          {authStatus === 'signing-in' && (
            <p role="status">Signing in…</p>
          )}
          {authMessage && <p role="alert">{statusCopy(authMessage)}</p>}
        </section>
      </main>
    )
  }

  const isConnecting = isRequestingConnection ||
    connectionState === 'signaling' || connectionState === 'connecting'
  const canDisconnect = isConnecting || connectionState === 'connected'
  const completedDelivery = transferStatus === 'success' ? delivery : null
  const managedDevice = panel && 'deviceId' in panel
    ? devices.find((device) => device.id === panel.deviceId)
    : undefined
  const canDisconnectManaged = canDisconnect && managedDevice?.id === activeDeviceId

  return (
    <main className="transfer-shell">
      <section className="transfer-page" aria-labelledby="page-title">
        {headerPanel && <div className="header-backdrop" aria-hidden="true" onClick={dismissHeaderPanel} />}
        <header className="transfer-header" data-panel-open={Boolean(headerPanel)} onKeyDown={(event) => {
          if (event.key === 'Escape' && headerPanel) dismissHeaderPanel()
        }}>
          <button type="button" className="icon-button" aria-label="Settings"
            ref={settingsButton} aria-expanded={headerPanel === 'settings'}
            aria-controls={headerPanel === 'settings' ? 'settings-panel' : undefined}
            onClick={() => {
              setShowAutoConnectHelp(false)
              if (headerPanel === 'settings') dismissHeaderPanel()
              else setPanel({ kind: 'settings' })
            }}>
            <InterfaceIcon name="settings" />
          </button>
          <CopyradeWordmark />
          <button type="button" className="icon-button" aria-label="Account"
            ref={accountButton} aria-expanded={headerPanel === 'account'}
            aria-controls={headerPanel === 'account' ? 'account-panel' : undefined}
            onClick={() => headerPanel === 'account' ? dismissHeaderPanel() : setPanel({ kind: 'account' })}>
            <InterfaceIcon name="account" />
          </button>
          {headerPanel === 'settings' && (
            <section className="header-panel header-panel--settings settings-list" id="settings-panel" aria-label="Settings">
              <button type="button" className="setting-row account-shortcut"
                onClick={() => setPanel({ kind: 'account' })}>
                Manage account <InterfaceIcon name="chevron" />
              </button>
              <AppearanceSetting theme={theme} onChange={changeTheme} />
              <label className="setting-row sender-setting">
                Device name
                <input value={senderName} placeholder={senderPlatform()} maxLength={64}
                  onChange={(event) => {
                    const value = event.target.value
                    setSenderName(value)
                    try {
                      localStorage.setItem(senderNameKey, value)
                    } catch {
                      // The current tab can still use the name.
                    }
                  }} />
              </label>
              <div className="setting-row auto-connect-setting">
                <label htmlFor="auto-connect">Auto connect</label>
                <div className="setting-help" data-open={showAutoConnectHelp}>
                  <button type="button" className="icon-button" aria-label="About auto connect"
                    aria-expanded={showAutoConnectHelp} aria-describedby="auto-connect-help"
                    onClick={() => setShowAutoConnectHelp((open) => !open)}>
                    <InterfaceIcon name="info" />
                  </button>
                  <p className="setting-tooltip" id="auto-connect-help">
                    Connects automatically when exactly one PC is online. Disconnect pauses it until you connect again
                  </p>
                </div>
                <Checkbox id="auto-connect" checked={autoConnect}
                    onChange={(event) => handleAutoConnectChange(event.target.checked)} />
              </div>
              <label className="setting-row auto-connect-setting">
                Confirm disconnect all
                <Checkbox checked={confirmDisconnectAll}
                    onChange={(event) => changeDisconnectConfirmation(event.target.checked)} />
              </label>
            </section>
          )}
          {headerPanel === 'account' && (
            <section className="header-panel header-panel--account" id="account-panel" aria-labelledby="account-title">
              <AccountDetails name={session.user.name} email={session.user.email}
                onRename={(name) => setSession({ ...session, user: { ...session.user, name } })} />
              <button type="button" className="secondary-button compact-button"
                onClick={() => void handleSignOut()} disabled={authStatus !== 'idle'}>
                {authStatus === 'signing-out' ? 'Signing out…' : 'Sign out'}
              </button>
              {authMessage && <p role="alert">{statusCopy(authMessage)}</p>}
            </section>
          )}
        </header>

        <dialog className="transfer-dialog" id="transfer-panel" aria-labelledby="panel-title"
          aria-describedby={panel?.kind === 'disconnect-all' ? 'disconnect-all-description' : undefined}
          ref={dialogRef}
          onCancel={(event) => { event.preventDefault(); if (!isRenamingDevice) setPanel(null) }}
          onPointerDown={(event) => {
            if (event.target === event.currentTarget && !isRenamingDevice) setPanel(null)
          }}>
          <div className="transfer-panel">
            <div className="panel-heading">
              <div className="panel-device">
                <span className="panel-device-icon">
                  <InterfaceIcon name={panel?.kind === 'disconnect-all' ? 'disconnect' : 'computer'} />
                </span>
                <h2 id="panel-title" ref={dialogHeading} tabIndex={-1}>
                  {panel?.kind === 'disconnect-all' ? 'Disconnect all devices?'
                    : panel?.kind === 'invite' ? 'Connect to ' + (managedDevice?.name ?? 'PC') + '?'
                    : panel?.kind === 'rename' ? 'Rename PC' : managedDevice?.name ?? 'Device'}
                </h2>
                {panel?.kind === 'device' && managedDevice && (
                  <button type="button" className="icon-button rename-device"
                    aria-label="Rename PC" title="Rename PC" onClick={() => openDeviceRename(managedDevice)}>
                    <InterfaceIcon name="edit" />
                  </button>
                )}
              </div>
              <button type="button" className="icon-button close-device-menu"
                aria-label="Close" disabled={isRenamingDevice} onClick={() => setPanel(null)}>
                <InterfaceIcon name="close" />
              </button>
            </div>
            {panel?.kind === 'invite' && (
              <>
                <p>{panel.pending
                  ? 'Connecting will send your pending transfer to this PC'
                  : 'This PC wants to receive transfers from this device'}</p>
                <div className="panel-actions">
                  <button type="button" className="secondary-button compact-button"
                    onClick={() => { panel.decline(); setPanel(null) }}>Decline</button>
                  <button type="button" className="secondary-button compact-button"
                    disabled={!managedDevice?.online || canDisconnect}
                    onClick={() => {
                      setPanel(null)
                      if (panel.expiresAt > Date.now()) void handleConnect(panel.deviceId)
                    }}>Connect</button>
                </div>
              </>
            )}
            {panel?.kind === 'disconnect-all' && (
              <>
                <p id="disconnect-all-description">Active transfers will stop and Auto connect will pause until you connect again</p>
                <div className="panel-actions disconnect-actions">
                  <button type="button" className="secondary-button compact-button" onClick={() => setPanel(null)}>Cancel</button>
                  <button type="button" className="secondary-button compact-button disconnect-button"
                    onClick={() => { disconnectFromDevice(); setPanel(null) }}>Disconnect all</button>
                </div>
              </>
            )}
            {panel?.kind === 'device' && managedDevice && (
              <div className="device-menu-actions">
                {canDisconnectManaged ? (
                  <button type="button" className="secondary-button device-menu-action disconnect-button" onClick={() => {
                    disconnectFromDevice()
                    setPanel(null)
                  }}>
                    <InterfaceIcon name="disconnect" />
                    {isConnecting ? 'Cancel connection' : 'Disconnect'}
                  </button>
                ) : (
                  <button type="button" className="secondary-button device-menu-action"
                    disabled={!managedDevice.online || canDisconnect}
                    onClick={() => { setPanel(null); void handleConnect(managedDevice.id) }}>
                    <InterfaceIcon name="connect" />
                    Connect
                  </button>
                )}
                <button type="button" className="secondary-button device-menu-action disconnect-button"
                  onClick={() => setPanel({ kind: 'remove', deviceId: managedDevice.id })}>
                  <InterfaceIcon name="trash" />
                  Remove device
                </button>
              </div>
            )}
            {panel?.kind === 'rename' && (
              <form className="rename-device-form" onSubmit={(event) => {
                event.preventDefault()
                void handleRenameDevice(panel.deviceId)
              }}>
                <label htmlFor="device-name">Device name</label>
                <input id="device-name" autoFocus required maxLength={64} value={deviceNameDraft}
                  disabled={isRenamingDevice} onChange={(event) => setDeviceNameDraft(event.target.value)} />
                {renameError && <p className="rename-error" role="alert">{renameError}</p>}
                <div className="panel-actions">
                  <button type="button" className="secondary-button compact-button" disabled={isRenamingDevice}
                    onClick={() => setPanel({ kind: 'device', deviceId: panel.deviceId })}>Cancel</button>
                  <button type="submit" className="primary-button compact-button"
                    disabled={isRenamingDevice || !deviceNameDraft.trim() || deviceNameDraft === managedDevice?.name}>
                    {isRenamingDevice ? 'Saving…' : 'Save name'}
                  </button>
                </div>
              </form>
            )}
            {panel?.kind === 'remove' && managedDevice && (
              <RemovalConfirmation
                title="Remove this PC?"
                explanation="This PC will lose access to your Copyrade account until you sign in on it again"
                onCancel={() => setPanel({ kind: 'device', deviceId: managedDevice.id })}
                onRemove={() => { setPanel(null); void handleRevokeDevice(managedDevice.id) }}
              />
            )}
          </div>
        </dialog>

        <div className="transfer-body" inert={Boolean(headerPanel)}>
          {enrollmentReview && (
            <section className="account" aria-labelledby="enrollment-title">
              <h2 id="enrollment-title">Register Windows device</h2>
              {!enrollmentReview.approved && (
                <p>
                  Add <strong>{enrollmentReview.deviceName}</strong> to your account?
                </p>
              )}
              <button
                type="button"
                className="primary-button"
                onClick={() => void handleApproveEnrollment()}
                disabled={enrollmentReview.approved}
              >
                {enrollmentReview.approved ? 'Device approved' : 'Approve device'}
              </button>
            </section>
          )}
          {enrollmentMessage && <p role="status">{statusCopy(enrollmentMessage)}</p>}

          <section className="devices" aria-labelledby="devices-title">
            <div className="devices-heading">
              <div className="device-heading-label">
                <h2 id="devices-title">Devices</h2>
                <button type="button" className="icon-button refresh-devices"
                  aria-label="Refresh devices" aria-busy={isRefreshingDevices} disabled={isRefreshingDevices}
                  onClick={(event) => void handleRefreshDevices(event.currentTarget)}>
                  <InterfaceIcon name="refresh" />
                </button>
              </div>
              <div className="disconnect-control">
                <button type="button" className="icon-button disconnect-button" onClick={requestDisconnectAll}
                  disabled={!canDisconnect} aria-label="Disconnect from all devices"
                  aria-haspopup={confirmDisconnectAll ? 'dialog' : undefined}>
                  <InterfaceIcon name="disconnect" />
                </button>
                <span className="setting-tooltip" aria-hidden="true">Disconnect from all devices</span>
              </div>
            </div>
            {devices.length === 0 ? (
              <p>No Windows devices registered</p>
            ) : (
              <ul className="device-rail">
                {devices.map((device) => {
                  const connected = activeDeviceId === device.id && connectionState === 'connected'
                  const connecting = activeDeviceId === device.id && isConnecting
                  const status = connected ? 'Connected'
                    : connecting ? 'Connecting'
                      : device.online ? 'Online' : 'Offline'
                  const action = connected ? 'Disconnect'
                    : connecting ? 'Cancel connection'
                      : device.online && !canDisconnect ? 'Connect' : null
                  return (
                    <li key={device.id}>
                      <DeviceTile name={device.name} status={status} action={action}
                        onTap={() => {
                          if (connected || connecting) disconnectFromDevice()
                          else if (action === 'Connect') void handleConnect(device.id)
                        }}
                        onManage={() => setPanel({ kind: 'device', deviceId: device.id })} />
                    </li>
                  )
                })}
              </ul>
            )}
            <p className="sr-only" role="status">
              {canDisconnect ? (isConnecting ? 'Connecting to PC' : 'Connected to PC') : 'No active connection'}
            </p>
            {deviceMessage && <p role="status">{statusCopy(deviceMessage)}</p>}
            {connectionError && <p role="alert">{statusCopy(connectionError)}</p>}
          </section>

          <div className="actions">
            <div
              className="paste-target"
              contentEditable
              role="button"
              tabIndex={0}
              inputMode="none"
              aria-label="Paste from the clipboard"
              aria-readonly="true"
              suppressContentEditableWarning
              onBeforeInput={(event) => event.preventDefault()}
              onClick={handlePasteRequest}
              onKeyDown={handlePasteKeyDown}
              onPaste={(event) => void handlePaste(event)}
            >
              <InterfaceIcon name="clipboard" />
              <span>Paste</span>
            </div>

            <label className="file-picker file-shortcut" title="Send photo file">
              <InterfaceIcon name="folder" />
              <input
                type="file"
                aria-label="Send photo file"
                disabled={connectionState !== 'connected' || transferStatus === 'sending'}
                onChange={(event) => void handleFileSelection(event)}
              />
            </label>
          </div>

          {(status === 'error' || status === 'reading') && (
            <p className={`status status--${status}`} role="status">{statusCopy(statusMessage)}</p>
          )}

          {showImagePicker && (
            <label className="file-picker secondary-button">
              Choose image
              <input
                type="file"
                accept="image/*"
                onChange={(event) => void handleImageSelection(event)}
              />
            </label>
          )}

          <section className="preview" aria-labelledby="text-to-send-label">
            <p className="transfer-alternative" aria-hidden="true">or</p>
            <label id="text-to-send-label" className="sr-only" htmlFor="text-to-send">Type text to send</label>
            <div className="text-field">
              <textarea
                id="text-to-send"
                ref={textField}
                value={clipboardText}
                onChange={(event) => handleTextChange(event.target.value)}
                onBlur={(event) => {
                  if (event.relatedTarget?.id !== 'erase-text') handleTextBlur()
                }}
                placeholder="Type here"
                rows={3}
                maxLength={1024 * 1024}
              />
              <div className="erase-control">
                <button
                  id="erase-text"
                  type="button"
                  className="icon-button"
                  aria-label="Erase all"
                  onPointerDown={(event) => event.preventDefault()}
                  onClick={handleClearPreview}
                  disabled={transferStatus === 'sending' || (clipboardText.length === 0 && status === 'idle')}
                >
                  <InterfaceIcon name="erase" />
                </button>
                <span className="setting-tooltip" aria-hidden="true">Erase all</span>
              </div>
            </div>
          </section>

          <p
            className={completedDelivery ? 'sr-only' : `transfer-feedback status status--${transferStatus}`}
            role="status"
            aria-live="polite"
          >
            {completedDelivery?.label ?? statusCopy(transferMessage)}
          </p>
          {completedDelivery && (
            <p className="transfer-feedback status status--success">
              <DeliveryTime key={completedDelivery.at} deliveredAt={completedDelivery.at} label={completedDelivery.label} />
            </p>
          )}
        </div>

      </section>
    </main>
  )
}

export default App
