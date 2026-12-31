import { useState } from 'react'
import { InterfaceIcon } from './InterfaceIcon'

type Props = {
  className: string
  onRefresh(): Promise<void>
}

export function RefreshDevicesButton({ className, onRefresh }: Props) {
  const [busy, setBusy] = useState(false)

  async function refresh(button: HTMLButtonElement) {
    setBusy(true)
    let complete = false
    const request = Promise.resolve().then(onRefresh).finally(() => { complete = true })
    const icon = button.querySelector('svg')
    try {
      if (icon && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        do {
          const turn = icon.animate(
            [{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }],
            { duration: 650, easing: 'cubic-bezier(0.24, 0.22, 0.32, 1)' },
          )
          await turn.finished.catch(() => undefined)
        } while (!complete && icon.isConnected)
      }
      await request
    } finally {
      setBusy(false)
    }
  }

  return (
    <button className={'icon-button ' + className} type="button" title="Refresh devices"
      aria-label="Refresh devices" aria-busy={busy} disabled={busy}
      onClick={(event) => void refresh(event.currentTarget)}>
      <InterfaceIcon name="refresh" />
    </button>
  )
}
