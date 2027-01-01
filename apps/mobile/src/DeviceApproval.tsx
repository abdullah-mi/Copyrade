import { useEffect, useState } from 'react'
import { CopyradeWordmark } from '../../../ui/CopyradeWordmark'

type Review = { deviceName: string; approved: boolean; deviceId: string | null }
type PC = { name: string; id: string; createdAt: number; lastSeenAt: number | null; online: boolean }

async function inspect(code: string, signal?: AbortSignal): Promise<Review> {
  const response = await fetch('/api/device-enrollments?code=' + encodeURIComponent(code), {
    signal, cache: 'no-store',
  })
  if (!response.ok) throw Error('Invalid registration')
  return (await response.json()).enrollment
}

async function listPCs(): Promise<PC[]> {
  const response = await fetch('/api/devices', { cache: 'no-store' })
  if (!response.ok) throw Error('Device list unavailable')
  return (await response.json()).devices
}

export function DeviceApproval({ code, email }: { code: string | null; email: string }) {
  const [review, setReview] = useState<Review>()
  const [matches, setMatches] = useState<PC[]>([])
  const [otherOffline, setOtherOffline] = useState<PC[]>([])
  const [selected, setSelected] = useState<PC>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [removed, setRemoved] = useState(false)
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    let timer: number
    async function load(attempt: number) {
      try {
        if (!code) {
          setError('Start registration from Copyrade on your PC')
          return
        }
        const current = await inspect(code, signal)
        if (signal.aborted) return
        if (current.approved && !current.deviceId) {
          setReview(current)
          if (attempt < 15) timer = window.setTimeout(() => void load(attempt + 1), 2000)
          else setError('Return to Copyrade to check the connection')
          return
        }
        const devices = await listPCs()
        if (signal.aborted) return
        const sameName = devices.filter(pc => pc.id !== current.deviceId &&
          pc.name.trim().toLowerCase() === current.deviceName.trim().toLowerCase())
        setOtherOffline(current.deviceId ? devices.filter(pc =>
          !pc.online && pc.id !== current.deviceId && !sameName.includes(pc)) : [])
        setMatches(sameName)
        setReview(current)
        if (current.deviceId) history.replaceState(null, '', '/register')
      } catch {
        if (!signal.aborted) setError('Could not verify this request. Try again or start a new request from Copyrade.')
      }
    }
    void load(0)
    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [code, retry])

  function reload() {
    setError('')
    setRetry(value => value + 1)
  }

  async function approve() {
    if (!code || busy) return
    setBusy(true)
    try {
      const response = await fetch('/api/device-enrollments/approve', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userCode: code }),
      })
      if (!response.ok) throw Error()
      setReview(undefined)
      setMatches([])
      reload()
    } catch {
      setError('Could not approve this request. Check that it is still open in Copyrade.')
    } finally {
      setBusy(false)
    }
  }

  async function removeOld(pc: PC) {
    if (!review?.deviceId || busy || pc.id === review.deviceId) return
    setBusy(true)
    setError('')
    try {
      const devices = await listPCs()
      const old = devices.find(device => device.id === pc.id)
      if (!old || old.online || old.name !== pc.name ||
        !devices.some(device => device.id === review.deviceId && device.online)) {
        setError('Check that the new PC is online and the old one is offline before removing it.')
        return
      }
      const result = await fetch('/api/devices/' + encodeURIComponent(pc.id), { method: 'DELETE' })
      if (!result.ok) throw Error()
      setRemoved(true)
      setOtherOffline(otherOffline.filter(device => device.id !== pc.id))
      setMatches(matches.filter(device => device.id !== pc.id))
    } catch {
      setError('Could not remove the old registration')
    } finally {
      setSelected(undefined)
      setBusy(false)
    }
  }

  return (
    <main className="sign-in-shell">
      <section className="sign-in-content registration" aria-live="polite">
        <CopyradeWordmark />
        {!review && !error && <p>Checking registration…</p>}
        {review?.deviceId ? (
          <>
            <h1>PC registered</h1>
            <p><strong>{review.deviceName}</strong> was added to {email}</p>
            <p>You can close this tab and return to Copyrade</p>
            {removed && <p>Old registration removed</p>}
            {otherOffline.length > 0 && (
              <button className="secondary-button" onClick={() => {
                setMatches([...matches, ...otherOffline])
                setOtherOffline([])
              }}>Review other offline PCs</button>
            )}
            {matches.map(pc => (
              <div className="previous-pc" key={pc.id}>
                <strong>{pc.name}</strong>
                <p>Also registered {new Date(pc.createdAt).toLocaleString()}</p>
                {!pc.online && pc.lastSeenAt != null && <p>Last seen around {new Date(pc.lastSeenAt).toLocaleString()}</p>}
                {pc.online ? <p>This PC is online</p> : selected?.id === pc.id ? (
                  <>
                    <p>Remove this older registration? It will lose access to your account.</p>
                    <button className="secondary-button" disabled={busy} onClick={() => setSelected(undefined)}>Keep both</button>
                    <button className="secondary-button" disabled={busy} onClick={() => void removeOld(pc)}>Remove</button>
                  </>
                ) : (
                  <button className="secondary-button" disabled={busy} onClick={() => setSelected(pc)}>Review offline PC</button>
                )}
              </div>
            ))}
          </>
        ) : review?.approved ? (
          <><h1>PC approved</h1><p>Waiting for Copyrade to finish registration…</p></>
        ) : review && !error && (
          <>
            <h1>Register this PC?</h1>
            <p>Add <strong>{review.deviceName}</strong> to {email}</p>
            {matches.length > 0 && <p>A PC with this name is already registered. You can review it after approval.</p>}
            <button className="primary-button" disabled={busy} onClick={() => void approve()}>
              {busy ? 'Approving…' : 'Approve device'}
            </button>
          </>
        )}
        {error && <p role="alert">{error}</p>}
        {error && code && <button className="secondary-button" onClick={reload}>Try again</button>}
      </section>
    </main>
  )
}
