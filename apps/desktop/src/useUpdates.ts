import { useEffect, useState } from 'react'

const preference = 'copyrade:check-updates'

export function useUpdates() {
  const [automatic, setAutomatic] = useState(() => localStorage.getItem(preference) === 'true')
  const [message, setMessage] = useState('')
  const [checking, setChecking] = useState(false)

  async function check() {
    setChecking(true)
    const result = await window.copyrade.system.checkUpdates().catch(() => 'Could not check for updates')
    setMessage(result)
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
  return { automatic, setEnabled, check, checking, message }
}
