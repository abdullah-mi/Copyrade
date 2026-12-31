import { useEffect, useState } from 'react'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })

export function DeliveryTime({ deliveredAt, label }: { deliveredAt: number; label: string }) {
  const [elapsed, setElapsed] = useState(() => Math.max(0, Date.now() - deliveredAt))

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined

    function update() {
      const age = Math.max(0, Date.now() - deliveredAt)
      setElapsed(age)
      if (age >= HOUR) return
      const interval = age < MINUTE ? 5_000 : MINUTE
      timer = setTimeout(update, interval - (age % interval))
    }

    function resume() {
      if (document.visibilityState !== 'visible') return
      clearTimeout(timer)
      update()
    }

    update()
    document.addEventListener('visibilitychange', resume)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', resume)
    }
  }, [deliveredAt])

  let description = 'just now'
  if (elapsed >= HOUR) {
    description = `at ${timeFormat.format(deliveredAt)}`
  } else if (elapsed >= MINUTE) {
    const minutes = Math.floor(elapsed / MINUTE)
    description = `${minutes} ${minutes === 1 ? 'minute' : 'minutes'} ago`
  } else if (elapsed >= 5_000) {
    description = `${Math.floor(elapsed / 5_000) * 5} seconds ago`
  }

  const date = new Date(deliveredAt)
  return <time dateTime={date.toISOString()} title={date.toLocaleString()}>{label ? label + ' ' : ''}{!label && elapsed >= HOUR ? timeFormat.format(deliveredAt) : description}</time>
}
