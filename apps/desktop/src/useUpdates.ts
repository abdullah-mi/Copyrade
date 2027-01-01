import { useEffect, useState } from 'react'

const preference = 'copyrade:check-updates'

export function useUpdates() {
  const [automatic, setAutomatic] = useState(() => localStorage.getItem(preference) === 'true')
  const [status, setStatus] = useState({ message: '', available: false })
  const [checking, setChecking] = useState(false)

  async function check() {
    setChecking(true)
    const result = await window.copyrade.system.checkUpdates().catch(() => ({
      message: 'Could not check for updates', available: false,
    }))
    setStatus(result)
    setChecking(false)
  }

  useEffect(() => {
    if (!automatic) return
    const timer = window.setTimeout(() => void check(), 500)
    const daily = window.setInterval(() => void check(), 86_400_000)
    return () => {
      clearTimeout(timer)
      clearInterval(daily)
    }
  }, [automatic])

  function setEnabled(enabled: boolean) {
    localStorage.setItem(preference, String(enabled))
    setAutomatic(enabled)
  }
  return { automatic, setEnabled, check, checking, ...status }
}
