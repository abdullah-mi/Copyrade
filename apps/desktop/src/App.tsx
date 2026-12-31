import { useCallback, useEffect, useEffectEvent, useRef, useState, type PointerEvent } from 'react'
import { DevelopmentConnection, type ConnectionState } from '@copyrade/connection'
import { BinaryTransferReceiver, handleIncomingTextTransfer } from '@copyrade/transfer'
import { AppearanceSetting } from '../../../ui/AppearanceSetting'
import { DeliveryTime } from '../../../ui/DeliveryTime'
import { RefreshDevicesButton } from '../../../ui/RefreshDevicesButton'
import { InterfaceIcon } from '../../../ui/InterfaceIcon'
import { useTheme, type Theme } from '../../../ui/useTheme'
import { Checkbox } from '../../../ui/Checkbox'
import { CopyradeWordmark } from '../../../ui/CopyradeWordmark'
import { useUpdates } from './useUpdates'
import { SaveLocation } from './SaveLocation'
import { FilePreference } from './FilePreference'
import { DesktopAccount } from './DesktopAccount'
import type { RegisteredPC } from './electron-api'
import { version } from '../package.json'
import './App.css'

const connection = new DevelopmentConnection()
const DEVICE_REVOKED_CLOSE_CODE = 4003

const pages = [
  { id: 'receive', label: 'Receive', icon: 'receive' },
  { id: 'account', label: 'Account', icon: 'account' },
  { id: 'settings', label: 'Settings', icon: 'settings' },
] as const

type Page = (typeof pages)[number]['id']
type DesktopLink = Parameters<Window['copyrade']['system']['openLink']>[0]

function updateWindowAppearance(appearance: Exclude<Theme, 'system'>) {
  void window.copyrade.system.setWindowAppearance(appearance === 'oled' ? 'dark' : appearance).catch(() => undefined)
}

function animateNavigationPress(event: PointerEvent<HTMLButtonElement>) {
  if (event.button !== 0 || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const button = event.currentTarget
  const highlight = button.querySelector<HTMLElement>('.navigation-press')
  if (!highlight) return

  const bounds = button.getBoundingClientRect()
  highlight.style.left = (event.clientX - bounds.left) + 'px'
  highlight.style.top = (event.clientY - bounds.top) + 'px'
  highlight.getAnimations().forEach((animation) => animation.cancel())
  highlight.animate([
    { transform: 'translate(-50%, -50%) scale(0.25)', opacity: 0.24 },
    { transform: 'translate(-50%, -50%) scale(2.5)', opacity: 0 },
  ], { duration: 260, easing: 'ease-out' })
}

type WriteStatus = 'idle' | 'writing' | 'success' | 'error'
type EnrollmentState = 'loading' | 'unenrolled' | 'starting' | 'waiting' | 'cancelling' | 'enrolled' | 'error'
type BrowserDevice = { id: string; name: string; computer: boolean; lastSeen: number }
type PresenceState = 'offline' | 'connecting' | 'online'
type FileMode = 'clipboard' | 'ask' | 'download'
type Receipt = {
  at: number
  kind: 'text' | 'image' | 'file'
  text?: string
  file?: { filename: string; bytes: Uint8Array }
}

function ImagePreview({ file }: { file: NonNullable<Receipt['file']> }) {
  const [failed, setFailed] = useState(false)
  const ref = useRef<HTMLImageElement>(null)
  useEffect(() => {
    const type = /\.png$/i.test(file.filename) ? 'image/png' : /\.jpe?g$/i.test(file.filename) ? 'image/jpeg' : 'image/heic'
    const url = URL.createObjectURL(new Blob([Uint8Array.from(file.bytes)], { type }))
    if (ref.current) ref.current.src = url
    return () => URL.revokeObjectURL(url)
  }, [file])
  if (failed) return <span>Preview unavailable for this format</span>
  return <img onError={() => setFailed(true)} className="received-image" ref={ref} alt="Received image" />
}

function openRenameDialog(dialog: HTMLDialogElement | null) {
  if (!dialog) return
  dialog.showModal()
  dialog.querySelector('input')?.select()
}

function App() {
  const { theme, changeTheme } = useTheme(updateWindowAppearance, true)
  const updates = useUpdates()
  const [page, setPage] = useState<Page>('receive')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [linkError, setLinkError] = useState('')
  const [connectionState, setConnectionState] = useState<ConnectionState>('disconnected')
  const presenceSocket = useRef<WebSocket | null>(null)
  const [canInvite, setCanInvite] = useState(false)
  const [invited, setInvited] = useState<string | null>(null)
  const [browsers, setBrowsers] = useState<BrowserDevice[]>([])
  const [sender, setSender] = useState({ id: '', name: 'Web browser', computer: false })
  const [connectionError, setConnectionError] = useState('')
  const [receipt, setReceipt] = useState<Receipt | null>(null)
  const [fileMode, setFileMode] = useState<FileMode>(() => {
    const mode = localStorage.getItem('copyrade:file-mode')
    return mode === 'download' || mode === 'ask' ? mode : 'clipboard'
  })
  const [preview, setPreview] = useState(() => localStorage.getItem('copyrade:preview') === 'true')
  const [savingCopy, setSavingCopy] = useState(false)
  const [status, setStatus] = useState<WriteStatus>('idle')
  const [statusMessage, setStatusMessage] = useState('')
  const [enrollmentState, setEnrollmentState] = useState<EnrollmentState>('loading')
  const [enrollmentMessage, setEnrollmentMessage] = useState('Checking registration…')
  const [deviceName, setDeviceName] = useState('')
  const [registeredPCs, setRegisteredPCs] = useState<RegisteredPC[] | undefined>()
  const [nameDraft, setNameDraft] = useState<string | null>(null)
  const [renameError, setRenameError] = useState('')
  const [renaming, setRenaming] = useState(false)
  const [presenceState, setPresenceState] = useState<PresenceState>('offline')
  const [recoveryGeneration, setRecoveryGeneration] = useState(0)
  const [launchAtLogin, setLaunchAtLogin] = useState<boolean | null>(null)
  const [savingStartup, setSavingStartup] = useState(false)
  const [startupMessage, setStartupMessage] = useState('')
  const recoveryGenerationRef = useRef(0)
  const deviceStatusRequest = useRef(0)
  const enrollmentTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const enrollmentAttempt = useRef(0)

  function navigate(page: Page) {
    setLinkError('')
    setNameDraft(null)
    setPage(page)
    if (page === 'receive' && enrollmentState === 'enrolled') void refreshDeviceStatus(true)
  }

  async function openLink(link: DesktopLink) {
    setLinkError('')
    if (!(await window.copyrade.system.openLink(link).catch(() => false))) {
      setLinkError('Could not open your browser')
    }
  }

  const showRegisteredDevice = useCallback((name: string, warning = '') => {
    setDeviceName((current) => warning && current ? current : name)
    setEnrollmentState('enrolled')
    setEnrollmentMessage(warning)
  }, [])

  const resetReceiverConnections = useCallback(() => {
    recoveryGenerationRef.current += 1
    connection.disconnect()
    setInvited(null)
    setCanInvite(false)
    setPresenceState('offline')
    setBrowsers([])
    setRecoveryGeneration(recoveryGenerationRef.current)
  }, [])

  function inviteBrowser(id: string) {
    const socket = presenceSocket.current
    if (!canInvite || socket?.readyState !== WebSocket.OPEN || invited) return
    setConnectionError('')
    setInvited(id)
    socket.send('invite:' + id)
  }

  useEffect(() => {
    if (!invited) return
    const timeout = setTimeout(() => {
      setInvited(null)
      setConnectionError('No response. Open Copyrade on the other device and try again')
    }, 30_000)
    return () => clearTimeout(timeout)
  }, [invited])

  const refreshDeviceStatus = useCallback(async (includeDevices = false) => {
    const request = ++deviceStatusRequest.current
    try {
      const result = await window.copyrade.device.getStatus(includeDevices)
      if (request !== deviceStatusRequest.current) return
      if (result.enrolled) {
        showRegisteredDevice(result.device.name, result.warning)
        if (includeDevices) setRegisteredPCs(result.devices)
      } else if (result.error) {
        setEnrollmentState('error')
        setEnrollmentMessage(result.error)
      } else {
        setEnrollmentState('unenrolled')
        setDeviceName('')
        setInvited(null)
        setBrowsers([])
        setRegisteredPCs(undefined)
        setReceipt(null)
        setStatusMessage('')
        setEnrollmentMessage(
          result.message ?? 'Register this PC to receive from your phone',
        )
      }
    } catch {
      if (request !== deviceStatusRequest.current) return
      setEnrollmentState('error')
      setEnrollmentMessage('The protected desktop bridge did not respond.')
    }
  }, [showRegisteredDevice])

  async function renamePC(name: string) {
    setRenaming(true)
    setRenameError('')
    const result = await window.copyrade.device.rename(name)
      .catch(() => ({ ok: false, error: 'Could not rename this PC' } as const))
    setRenaming(false)
    if (result.ok) {
      deviceStatusRequest.current += 1
      setDeviceName(result.name)
      setNameDraft(null)
    } else {
      setRenameError(result.error)
    }
  }

  async function signOutPC() {
    const result = await window.copyrade.device.signOut()
    if (result.ok) {
      deviceStatusRequest.current += 1
      resetReceiverConnections()
      setDeviceName('')
      setRegisteredPCs(undefined)
      setEnrollmentState('unenrolled')
      setEnrollmentMessage('')
      setReceipt(null)
      setStatus('idle')
      setStatusMessage('')
    }
    return result
  }

  useEffect(() => {
    const initialStatusTimer = setTimeout(() => {
      void refreshDeviceStatus(true)
    }, 0)

    return () => {
      clearTimeout(initialStatusTimer)
      if (enrollmentTimer.current) clearTimeout(enrollmentTimer.current)
    }
  }, [refreshDeviceStatus])

  useEffect(() => {
    void window.copyrade.system.getLoginItemStatus().then((result) => {
      setLaunchAtLogin(result.supported ? result.enabled : null)
      if (result.error) setStartupMessage(result.error)
    }).catch(() => {
      setStartupMessage('The Windows startup setting could not be read.')
    })
  }, [])

  useEffect(() => {
    if (enrollmentState !== 'enrolled') return
    function refresh() {
      void refreshDeviceStatus(page === 'receive' && document.visibilityState === 'visible')
    }
    const interval = setInterval(refresh, 15_000)
    function refreshOnReturn() {
      if (document.visibilityState === 'visible') refresh()
    }
    document.addEventListener('visibilitychange', refreshOnReturn)
    return () => {
      clearInterval(interval)
      document.removeEventListener('visibilitychange', refreshOnReturn)
    }
  }, [enrollmentState, page, refreshDeviceStatus])

  useEffect(() => {
    if (enrollmentState !== 'enrolled' && connection.state !== 'disconnected') {
      connection.disconnect()
    }
  }, [enrollmentState])

  useEffect(() => {
    const removePowerListener = window.copyrade.system.onPowerEvent(() => {
      resetReceiverConnections()
    })
    const handleOffline = () => resetReceiverConnections()
    const handleOnline = () => resetReceiverConnections()
    window.addEventListener('offline', handleOffline)
    window.addEventListener('online', handleOnline)

    return () => {
      removePowerListener()
      window.removeEventListener('offline', handleOffline)
      window.removeEventListener('online', handleOnline)
    }
  }, [resetReceiverConnections])

  async function copyText(text: string) {
    const result = await window.copyrade.clipboard.writeText(text).catch(() => null)
    setStatus(result?.ok ? 'success' : 'error')
    setStatusMessage(result?.ok ? 'Copied to clipboard' : 'Could not copy text')
  }

  async function saveCopy(file: NonNullable<Receipt['file']>) {
    setSavingCopy(true)
    try {
      const result = await window.copyrade.files.savePhoto(file.filename, file.bytes, 'ask')
      setStatus(result.ok ? 'success' : 'error')
      setStatusMessage(result.ok ? 'File saved' : result.error.message)
    } catch {
      setStatus('error')
      setStatusMessage('Could not save the file')
    } finally {
      setSavingCopy(false)
    }
  }

  const recordReceipt = useEffectEvent((item: Omit<Receipt, 'at'>) => {
    if (enrollmentState !== 'enrolled') return
    setReceipt({ ...item, at: Date.now(), text: preview ? item.text : undefined })
    setStatus('success')
    setStatusMessage('')
  })

  const receiveFile = useEffectEvent(async (filename: string, bytes: Uint8Array, signal: AbortSignal) => {
    setStatus('writing')
    setStatusMessage(fileMode === 'clipboard' ? 'Copying file…' : 'Saving file…')
    const result = await window.copyrade.files.savePhoto(filename, bytes, fileMode).catch(() => ({
      ok: false, error: { code: 'WRITE_FAILED', message: 'Could not receive the file' },
    } as const))
    if (signal.aborted) {
      setStatus('idle')
      setStatusMessage('')
    } else if (result.ok) {
      recordReceipt({
        kind: 'file',
        file: { filename, bytes },
      })
    } else {
      setStatus('error')
      setStatusMessage(result.error.message)
    }
    return result
  })

  useEffect(() => {
    const imageReceiver = new BinaryTransferReceiver({
      writeImage: async (mimeType, bytes) => {
        const result = await window.copyrade.clipboard.writeImage(mimeType, bytes)
        if (result.ok) {
          recordReceipt({
            kind: 'image',
            file: { filename: mimeType === 'image/png' ? 'Image.png' : 'Image.jpg', bytes },
          })
        } else {
          setStatus('error')
          setStatusMessage(result.error.message)
        }
        return result
      },
      saveFile: (filename, bytes, signal) => receiveFile(filename, bytes, signal),
      send: (message) => connection.sendData(message),
      onWriteStart: () => {
        setStatus('writing')
        setStatusMessage('Copying image…')
      },
    })
    const unsubscribeState = connection.subscribe((state) => {
      setConnectionState(state)
      setConnectionError(connection.error ?? '')
      if (state !== 'connected') imageReceiver.connectionClosed()
    })
    const unsubscribeMessages = connection.subscribeMessages((raw) => {
      void (async () => {
        if (await imageReceiver.handleMessage(raw)) {
          return
        }
        let previewText = ''
        const result = await handleIncomingTextTransfer(raw, {
          writeText: (text) => {
            previewText = text
            return window.copyrade.clipboard.writeText(text)
          },
          send: (message) => connection.sendData(message),
          onWriteStart: () => {
            setStatus('writing')
            setStatusMessage('Copying text…')
          },
        })

        if (result.ok) {
          recordReceipt({ kind: 'text', text: previewText })
        } else {
          setStatus('error')
          setStatusMessage(result.message)
        }
      })()
    })

    return () => {
      unsubscribeState()
      unsubscribeMessages()
      imageReceiver.dispose()
    }
  }, [])

  const handleConnect = useCallback(async () => {
    const generation = recoveryGenerationRef.current
    setConnectionError('')
    try {
      const authorization = await window.copyrade.device.getSignalingTicket()
      if (generation !== recoveryGenerationRef.current) return
      if (!authorization.ok) throw new Error(authorization.error)
      await connection.connectAuthenticated(
        'desktop',
        authorization.ticket,
        authorization.signalingUrl,
      )
    } catch (error) {
      setConnectionError(error instanceof Error ? error.message : 'Connection failed.')
    }
  }, [])

  useEffect(() => {
    if (enrollmentState !== 'enrolled') return

    let disposed = false
    let socket: WebSocket | null = null
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null
    let heartbeatTimer: ReturnType<typeof setInterval> | null = null
    let retryDelay = 1_000

    const expiryTimer = setInterval(() => {
      const cutoff = Date.now() - 25_000
      setBrowsers((list) => list.some((item) => item.lastSeen < cutoff)
        ? list.filter((item) => item.lastSeen >= cutoff) : list)
    }, 5000)

    const connectPresence = async () => {
      setPresenceState('connecting')
      const authorization = await window.copyrade.device.getPresenceTicket()
      if (disposed) return
      if (!authorization.ok) {
        setPresenceState('offline')
        reconnectTimer = setTimeout(() => void connectPresence(), retryDelay)
        retryDelay = Math.min(retryDelay * 2, 30_000)
        return
      }

      socket = new WebSocket(authorization.presenceUrl, [
        'copyrade-presence-v1',
        authorization.ticket,
      ])
      socket.onopen = () => {
        socket?.send('ping')
        heartbeatTimer = setInterval(() => socket?.send('ping'), 10_000)
      }
      socket.onmessage = (event) => {
        if (disposed || typeof event.data !== 'string' || event.data.length > 1024) return
        try {
          const message: unknown = JSON.parse(event.data)
          if (!message || typeof message !== 'object' || !('type' in message)) return
          if (message.type === 'ready') {
            retryDelay = 1_000
            setPresenceState('online')
            presenceSocket.current = socket
            setCanInvite('invitations' in message && message.invitations === true)
          } else if (message.type === 'declined') {
            setInvited(null)
            setConnectionError('Connection request declined')
          } else if (message.type === 'unavailable') {
            setInvited(null)
            setConnectionError('Open Copyrade on the other device and try again')
          } else if (message.type === 'browser' && 'senderId' in message && typeof message.senderId === 'string'
            && 'name' in message && typeof message.name === 'string' && 'computer' in message) {
            const browser = {
              id: message.senderId, name: message.name, computer: message.computer === true, lastSeen: Date.now(),
            }
            setBrowsers((list) => list.some((item) => item.id === browser.id)
              ? list.map((item) => item.id === browser.id ? browser : item)
              : [...list.slice(-15), browser])
          } else if (message.type === 'connect') {
            setInvited(null)
            const name = 'senderName' in message && typeof message.senderName === 'string'
              ? message.senderName.trim().slice(0, 64) : ''
            const id = 'senderId' in message && typeof message.senderId === 'string' ? message.senderId : ''
            setSender({ id, name: name || 'Web browser', computer: 'computer' in message && message.computer === true })
            void handleConnect()
          }
        } catch {
          socket?.close(1008, 'Invalid presence message')
        }
      }
      socket.onclose = (event) => {
        if (disposed) return
        if (heartbeatTimer) clearInterval(heartbeatTimer)
        heartbeatTimer = null
        socket = null
        presenceSocket.current = null
        setCanInvite(false)
        setInvited(null)
        setBrowsers([])
        setPresenceState('offline')
        if (event.code === DEVICE_REVOKED_CLOSE_CODE) {
          recoveryGenerationRef.current += 1
          connection.disconnect()
          void refreshDeviceStatus()
          return
        }
        reconnectTimer = setTimeout(() => void connectPresence(), retryDelay)
        retryDelay = Math.min(retryDelay * 2, 30_000)
      }
      socket.onerror = () => socket?.close()
    }

    void connectPresence()
    return () => {
      disposed = true
      if (reconnectTimer) clearTimeout(reconnectTimer)
      if (heartbeatTimer) clearInterval(heartbeatTimer)
      presenceSocket.current = null
      clearInterval(expiryTimer)
      socket?.close(1000, 'Presence stopped')
    }
  }, [enrollmentState, handleConnect, recoveryGeneration, refreshDeviceStatus])

  async function handleLaunchAtLogin(enabled: boolean) {
    setSavingStartup(true)
    setStartupMessage('')
    try {
      const result = await window.copyrade.system.setLoginItem(enabled)
      if (result.error) {
        setStartupMessage(result.error)
        return
      }
      setLaunchAtLogin(result.enabled)
    } catch {
      setStartupMessage('The Windows startup setting could not be changed.')
    } finally {
      setSavingStartup(false)
    }
  }

  function scheduleEnrollmentPoll(intervalSeconds: number, attempt: number) {
    if (enrollmentTimer.current) clearTimeout(enrollmentTimer.current)
    enrollmentTimer.current = setTimeout(() => {
      void pollEnrollment(attempt)
    }, intervalSeconds * 1000)
  }

  async function pollEnrollment(attempt: number) {
    const result = await window.copyrade.device.pollEnrollment().catch(() => null)
    if (attempt !== enrollmentAttempt.current) return
    if (!result) {
      setEnrollmentState('error')
      setEnrollmentMessage('Could not check registration. Try again.')
      return
    }
    if (!result.ok) {
      setEnrollmentState('error')
      setEnrollmentMessage(result.error)
      return
    }
    if (result.state === 'enrolled') {
      showRegisteredDevice(result.device.name)
      void refreshDeviceStatus(true)
      return
    }

    scheduleEnrollmentPoll(result.intervalSeconds, attempt)
  }

  async function handleStartEnrollment() {
    const attempt = ++enrollmentAttempt.current
    setEnrollmentState('starting')
    setEnrollmentMessage('Opening the Copyrade web app for approval...')
    const result = await window.copyrade.device.startEnrollment().catch(() => null)
    if (attempt !== enrollmentAttempt.current) return
    if (!result) {
      setEnrollmentState('error')
      setEnrollmentMessage('Could not start registration. Try again.')
      return
    }
    if (!result.ok) {
      setEnrollmentState('error')
      setEnrollmentMessage(result.error)
      return
    }
    if (result.state === 'enrolled') {
      showRegisteredDevice(result.device.name)
      void refreshDeviceStatus(true)
      return
    }

    setEnrollmentState('waiting')
    setEnrollmentMessage('Approve this PC in your browser.')
    scheduleEnrollmentPoll(result.intervalSeconds, attempt)
  }

  async function handleCancelEnrollment() {
    ++enrollmentAttempt.current
    if (enrollmentTimer.current) clearTimeout(enrollmentTimer.current)
    setEnrollmentState('cancelling')
    setEnrollmentMessage('Cancelling registration...')
    try {
      const result = await window.copyrade.device.cancelEnrollment()
      if (result.state === 'enrolled') {
        showRegisteredDevice(result.device.name)
        void refreshDeviceStatus(true)
      } else {
        setEnrollmentState('unenrolled')
        setEnrollmentMessage('Registration cancelled. You can start again.')
      }
    } catch {
      setEnrollmentState('error')
      setEnrollmentMessage('Could not cancel registration. Try again.')
    }
  }

  const isRegistered = enrollmentState === 'enrolled'
  const receiverState = isRegistered ? presenceState : 'offline'
  const mobileState = connectionState === 'connected' ? 'connected'
    : connectionState === 'signaling' || connectionState === 'connecting' ? 'connecting'
      : 'offline'
  const registrationPending = ['loading', 'starting', 'waiting', 'cancelling'].includes(enrollmentState)

  const pcName = isRegistered && deviceName ? deviceName : 'Windows PC'
  const receiverLabel = !isRegistered ? 'Not registered' : receiverState === 'online' ? 'Online'
    : receiverState === 'connecting' ? 'Starting…' : 'Offline'
  const mobileLabel = mobileState === 'connected' ? 'Connected'
    : mobileState === 'connecting' ? 'Connecting…' : 'Not connected'

  const registration = (
    <>
      {enrollmentMessage && (
        <p role={enrollmentState === 'error' ? 'alert' : 'status'}
          className={enrollmentState === 'error' ? 'status status--error' : 'status'}>{enrollmentMessage}</p>
      )}
      {!isRegistered && (
        <div className="action-row">
          <button type="button" className="primary-button" onClick={() => void handleStartEnrollment()}
            disabled={registrationPending}>
            {enrollmentState === 'starting' ? 'Opening browser…'
              : enrollmentState === 'waiting' ? 'Waiting for approval…' : 'Register this PC'}
          </button>
          {(enrollmentState === 'waiting' || enrollmentState === 'cancelling') && (
            <button type="button" className="secondary-button" onClick={() => void handleCancelEnrollment()}
              disabled={enrollmentState === 'cancelling'}>
              Cancel registration
            </button>
          )}
        </div>
      )}
    </>
  )

  return (
    <div className="desktop-shell" data-sidebar-open={sidebarOpen}>
      <header className="desktop-header">
        <button type="button" className="icon-button menu-button"
          aria-label={sidebarOpen ? 'Collapse navigation' : 'Expand navigation'}
          aria-expanded={sidebarOpen} aria-controls="desktop-navigation"
          title={sidebarOpen ? 'Collapse navigation' : 'Expand navigation'}
          onClick={() => setSidebarOpen((open) => !open)}>
          <InterfaceIcon name="menu" />
        </button>
        {sidebarOpen && <CopyradeWordmark />}
      </header>

      <div className="desktop-workspace">
        <nav className="desktop-navigation" id="desktop-navigation" aria-label="Copyrade navigation">
          <div className="navigation-main">
            <div className="navigation-pages">
              {pages.map(({ id, label, icon }) => (
                <button type="button" key={id} className="navigation-button" aria-label={label}
                  title={sidebarOpen ? undefined : label} aria-current={id === page ? 'page' : undefined}
                  onPointerDown={animateNavigationPress} onClick={() => navigate(id)}>
                  <InterfaceIcon name={icon} />
                  {id === 'settings' && updates.message.startsWith('Update available') &&
                    <span className="update-dot" title={updates.message} />}
                  <span className="navigation-label">{label}</span>
                  <span className="navigation-press" aria-hidden="true" />
                </button>
              ))}
            </div>
          </div>

        </nav>

        <main key={page} className="desktop-content">
          {page === 'receive' && (
            <section className="desktop-page" aria-labelledby="receive-title">
              <h2 id="receive-title">Receive</h2>
              <section className="local-device" aria-labelledby="local-device-title">
                <h3 id="local-device-title">This PC</h3>
                <div className="receiver-identity">
                  <span className="receiver-icon" data-state={receiverState}>
                    <InterfaceIcon name="computer" />
                  </span>
                  <div className="identity-copy">
                    <div className="device-name">
                      <strong>{pcName}</strong>
                      {isRegistered && (
                        <button type="button" className="icon-button rename-button" aria-label="Rename this PC"
                          title="Rename this PC" aria-haspopup="dialog"
                          onClick={() => { setRenameError(''); setNameDraft(deviceName) }}>
                          <InterfaceIcon name="edit" />
                        </button>
                      )}
                    </div>
                    <p className="connection-label" data-state={receiverState} role="status">{receiverLabel}</p>
                  </div>
                </div>
                {nameDraft !== null && isRegistered && (
                  <dialog ref={openRenameDialog} className="desktop-dialog" aria-labelledby="rename-title"
                    onCancel={(event) => {
                      event.preventDefault()
                      if (!renaming) setNameDraft(null)
                    }}>
                    <form className="rename-form" onSubmit={(event) => {
                      event.preventDefault()
                      if (!renaming && nameDraft.trim()) void renamePC(nameDraft.trim())
                    }}>
                      <h3 id="rename-title">Rename this PC</h3>
                      <input aria-label="Device name" maxLength={64} value={nameDraft} required
                        disabled={renaming} onChange={(event) => setNameDraft(event.target.value)} />
                      {renameError && <p className="status status--error" role="alert">{renameError}</p>}
                      <div className="action-row">
                        <button type="button" className="secondary-button" disabled={renaming}
                          onClick={() => setNameDraft(null)}>Cancel</button>
                        <button type="submit" className="primary-button"
                          disabled={renaming || !nameDraft.trim() || nameDraft.trim() === deviceName}>
                          {renaming ? 'Saving…' : 'Save'}
                        </button>
                      </div>
                    </form>
                  </dialog>
                )}
                {registration}
              </section>

              {isRegistered && (
                <section className="devices" aria-labelledby="devices-title">
                  <div className="section-heading">
                    <h3 id="devices-title">Devices</h3>
                    <RefreshDevicesButton className="device-refresh" onRefresh={() => refreshDeviceStatus(true)} />
                  </div>
                  <ul className="device-list">
                    {mobileState !== 'offline' && (
                      <li className="device-list-row" data-state={mobileState}>
                        <span className="device-badge"><InterfaceIcon name={sender.computer ? "computer" : "phone"} /></span>
                        <div className="identity-copy">
                          <strong>{sender.name}</strong>
                          <p className="connection-label" data-state={mobileState} role="status">{mobileLabel}</p>
                        </div>
                        <button type="button" className="icon-button disconnect-button"
                          aria-label="Disconnect web app" title="Disconnect web app" onClick={() => connection.disconnect()}>
                          <InterfaceIcon name="disconnect" />
                        </button>
                      </li>
                    )}
                    {browsers.filter((browser) => mobileState === 'offline' || browser.id !== sender.id).map((browser) => (
                      <li className="device-list-row" key={browser.id} data-state="online">
                        <span className="device-badge"><InterfaceIcon name={browser.computer ? 'computer' : 'phone'} /></span>
                        <div className="identity-copy">
                          <strong>{browser.name}</strong>
                          <p className="connection-label" data-state="online">
                            {invited === browser.id ? 'Waiting for approval…' : 'Online'}
                          </p>
                        </div>
                        {canInvite && mobileState === 'offline' && (
                          <button className="icon-button invite-button" type="button"
                            disabled={invited !== null} title="Request connection"
                            aria-label={'Request connection to ' + browser.name} onClick={() => inviteBrowser(browser.id)}>
                            <InterfaceIcon name="connect" />
                          </button>
                        )}
                      </li>
                    ))}
                    {registeredPCs?.map((device) => (
                      <li className="device-list-row" key={device.id} data-state={device.online ? 'online' : 'offline'}>
                        <span className="device-badge"><InterfaceIcon name="computer" /></span>
                        <div className="identity-copy">
                          <strong>{device.name}</strong>
                          <p className="connection-label" data-state={device.online ? 'online' : 'offline'}>
                            {device.online ? 'Online' : 'Offline'}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                  {registeredPCs === undefined ? <p className="status">Couldn’t load other PCs</p>
                    : registeredPCs.length === 0 && browsers.length === 0 && mobileState === 'offline'
                      ? <p className="status">No other devices</p> : null}
                </section>
              )}
              {connectionError && <p role="alert" className="status status--error">{connectionError}</p>}

              <section className="received" aria-labelledby="received-title">
                <h3 id="received-title">Received</h3>
                {receipt && (
                  <div className="last-receipt">
                    <DeliveryTime key={receipt.at} deliveredAt={receipt.at} label="" />
                    <div className="receipt-summary">
                      <InterfaceIcon name={receipt.kind === 'text' ? 'text' : 'picture'} />
                      <div>
                        <strong>{receipt.file?.filename ?? 'Text'}</strong>
                      </div>
                      {receipt.file && (
                        <button type="button" className="icon-button" disabled={savingCopy || status === 'writing'}
                          aria-label="Save as" title="Save as" onClick={() => receipt.file && void saveCopy(receipt.file)}>
                          <InterfaceIcon name="receive" />
                        </button>
                      )}
                      {receipt.text && (
                        <button type="button" className="icon-button" disabled={status === 'writing'}
                          aria-label="Copy text" title="Copy text" onClick={() => receipt.text && void copyText(receipt.text)}>
                          <InterfaceIcon name="copy" />
                        </button>
                      )}
                    </div>
                    {preview && (receipt.text || receipt.file) && (
                      <section className="receipt-preview" aria-labelledby="preview-title">
                        <h4 id="preview-title">Preview</h4>
                        {receipt.text && <pre>{receipt.text.length > 2048 ? receipt.text.slice(0, 2048) + '…' : receipt.text}</pre>}
                        {receipt.file && <ImagePreview key={receipt.at} file={receipt.file} />}
                      </section>
                    )}
                  </div>
                )}
                <p className={'status status--' + status} role="status">
                  {statusMessage || (!receipt && 'No transfers yet')}
                </p>
              </section>
            </section>
          )}

          {page === 'account' && (
            <section className="desktop-page" aria-labelledby="account-title">
              <h2 id="account-title">Account</h2>
              {isRegistered
                ? <DesktopAccount onSignOut={signOutPC} onManage={(link) => void openLink(link)} />
                : registration}
            </section>
          )}

          {page === 'settings' && (
            <section className="desktop-page" aria-labelledby="settings-title">
              <h2 id="settings-title">Settings</h2>
              <div className="desktop-settings settings-list">
                <section className="desktop-settings-group" aria-labelledby="general-title">
                  <h3 id="general-title">General</h3>
                  <button className="setting-row account-shortcut" type="button" onClick={() => navigate('account')}>
                    Manage account <InterfaceIcon name="chevron" />
                  </button>
                  <AppearanceSetting theme={theme} onChange={changeTheme} oled />
                  <label className="setting-row">
                    Start with Windows
                    <Checkbox checked={launchAtLogin ?? false} disabled={launchAtLogin === null || savingStartup}
                      onChange={(event) => void handleLaunchAtLogin(event.target.checked)} />
                  </label>
                  {startupMessage && <p role="status" className="status status--error">{startupMessage}</p>}
                </section>

                <section className="desktop-settings-group" aria-labelledby="transfers-title">
                  <h3 id="transfers-title">Transfers</h3>
                  <FilePreference mode={fileMode} onChange={(value) => {
                    setFileMode(value)
                    localStorage.setItem('copyrade:file-mode', value)
                  }} />
                  <SaveLocation />
                  <label className="setting-row">
                    Show received text and images
                    <Checkbox checked={preview} onChange={(event) => {
                      const enabled = event.target.checked
                      setPreview(enabled)
                      if (!enabled) setReceipt((last) => last && { ...last, text: undefined })
                      localStorage.setItem('copyrade:preview', String(enabled))
                    }} />
                  </label>
                </section>

                <section className="desktop-settings-group" aria-labelledby="updates-title">
                  <h3 id="updates-title">Updates</h3>
                  <label className="setting-row">
                    Automatically check for updates
                    <Checkbox checked={updates.automatic} onChange={(event) => updates.setEnabled(event.target.checked)} />
                  </label>
                  <div className="action-row">
                    <button type="button" className="secondary-button" disabled={updates.checking}
                      onClick={() => void updates.check()}>
                      <InterfaceIcon name="refresh" /> {updates.checking ? 'Checking…' : 'Check for updates'}
                    </button>
                    <button type="button" className="secondary-button" onClick={() => void openLink('releases')}>
                      <InterfaceIcon name="external" /> View releases
                    </button>
                  </div>
                  <p role="status" className="status" data-current={updates.message === 'Copyrade is up to date'}>{updates.message}</p>
                </section>
              </div>
              <section className="settings-group about-copyrade" aria-labelledby="about-title">
                <h3 id="about-title">About</h3>
                <div className="about-product">
                  <span className="copyrade-mark" aria-hidden="true" />
                  <div>
                    <strong>Copyrade</strong>
                    <p className="muted">Version {version}</p>
                  </div>
                </div>
                <p className="muted copyright">Copyright © 2026 Abdullah Ijaz</p>
                <div className="action-row">
                  <button type="button" className="secondary-button" onClick={() => void openLink('privacy')}>
                    <InterfaceIcon name="info" />
                    Security and privacy
                  </button>
                  <button type="button" className="secondary-button" onClick={() => void openLink('github')}>
                    <span className="provider-mark provider-mark--github" aria-hidden="true" />
                    GitHub
                  </button>
                </div>
              </section>
            </section>
          )}
          {linkError && <p role="alert" className="status status--error">{linkError}</p>}
        </main>
      </div>
    </div>
  )
}

export default App
