import { useEffect, useRef, useState } from 'react'

const preference = 'copyrade:check-updates'
type Result = Awaited<ReturnType<Window['copyrade']['system']['checkUpdates']>>

export function useUpdates() {
  const [automatic, setAutomatic] = useState(() => localStorage.getItem(preference) === 'true')
  const [status, setStatus] = useState<Result>({ message: '', available: false })
  const [checking, setChecking] = useState(false)
  const [installing, setInstalling] = useState(false)
  const [visible, setVisible] = useState(false)
  const startupTimer = useRef<number | undefined>(undefined)
  const pending = useRef(false)

  async function check(manual = false) {
    if (pending.current) return
    pending.current = true
    window.clearTimeout(startupTimer.current)
    setChecking(true)
    try {
      const result = await window.copyrade.system.checkUpdates()
      setStatus(result)
      if (manual && result.available) setVisible(true)
    } catch {
      setStatus({ message: 'Could not check for updates', available: false })
    } finally {
      pending.current = false
      setChecking(false)
    }
  }

  useEffect(() => {
    if (localStorage.getItem(preference) !== 'true') return
    startupTimer.current = window.setTimeout(() => {
      if (navigator.onLine) void check()
    }, 5000)
    return () => window.clearTimeout(startupTimer.current)
  }, [])

  function open() {
    if (status.available) setVisible(true)
    else void check(true)
  }

  async function install() {
    setInstalling(true)
    const result = await window.copyrade.system.installUpdate().catch(() => 'failed')
    if (result === 'failed') setStatus({ message: 'Could not install the update', available: true })
    if (result !== 'started') setInstalling(false)
  }

  function setEnabled(enabled: boolean) {
    localStorage.setItem(preference, String(enabled))
    if (!enabled) window.clearTimeout(startupTimer.current)
    setAutomatic(enabled)
  }

  return { automatic, setEnabled, open, close: () => setVisible(false), visible, checking, install, installing, ...status }
}
