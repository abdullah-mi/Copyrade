import { useEffect, useRef, useState } from 'react'

const preference = 'copyrade:check-updates'
const day = 24 * 60 * 60 * 1000
type Result = Awaited<ReturnType<Window['copyrade']['system']['checkUpdates']>>

export function useUpdates() {
  const [automatic, setAutomatic] = useState(() => localStorage.getItem(preference) === 'true')
  const [status, setStatus] = useState<Result>({ message: '', available: false })
  const [checking, setChecking] = useState(false)
  const [installing, setInstalling] = useState(false)
  const [visible, setVisible] = useState(false)
  const lastCheck = useRef(0)
  const pending = useRef(false)

  async function check() {
    if (pending.current) return
    pending.current = true
    lastCheck.current = Date.now()
    setChecking(true)
    try {
      setStatus(await window.copyrade.system.checkUpdates())
    } catch {
      setStatus({ message: 'Could not check for updates', available: false })
    } finally {
      pending.current = false
      setChecking(false)
    }
  }

  useEffect(() => {
    if (!automatic || visible) return
    function checkIfDue() {
      if (Date.now() - lastCheck.current >= day && navigator.onLine) void check()
    }
    const timer = window.setTimeout(() => {
      checkIfDue()
      window.addEventListener('focus', checkIfDue)
      window.addEventListener('online', checkIfDue)
    }, 5000)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('focus', checkIfDue)
      window.removeEventListener('online', checkIfDue)
    }
  }, [automatic, visible])

  function open() {
    setVisible(true)
    if (!status.available || Date.now() - lastCheck.current >= day) void check()
  }

  async function install() {
    setInstalling(true)
    const result = await window.copyrade.system.installUpdate().catch(() => 'failed')
    if (result === 'failed') setStatus({ message: 'Could not install the update', available: true })
    if (result !== 'started') setInstalling(false)
  }

  function setEnabled(enabled: boolean) {
    localStorage.setItem(preference, String(enabled))
    setAutomatic(enabled)
  }

  return { automatic, setEnabled, open, close: () => setVisible(false), visible, checking, install, installing, ...status }
}
