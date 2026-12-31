import { useEffect, useRef, type PointerEvent } from 'react'
import { InterfaceIcon } from '../../../ui/InterfaceIcon'

const HOLD_MS = 500
const MOVE_TOLERANCE = 10

export function DeviceTile({ name, status, action, onTap, onManage }: {
  name: string
  status: 'Connected' | 'Connecting' | 'Online' | 'Offline'
  action: 'Connect' | 'Disconnect' | 'Cancel connection' | null
  onTap(): void
  onManage(): void
}) {
  const labelRef = useRef<HTMLSpanElement>(null)
  const textRef = useRef<HTMLSpanElement>(null)
  const press = useRef<{ x: number; y: number; timer: ReturnType<typeof setTimeout> } | null>(null)
  const longPressed = useRef(false)

  useEffect(() => {
    const label = labelRef.current
    const text = textRef.current
    if (!label || !text) return
    function measure() {
      if (!label || !text) return
      const overflow = Math.ceil(text.getBoundingClientRect().width - label.clientWidth)
      label.dataset.scrolling = String(overflow > 0)
      label.style.setProperty('--label-overflow', `${-overflow}px`)
    }
    const observer = new ResizeObserver(measure)
    observer.observe(label)
    observer.observe(text)
    measure()
    return () => observer.disconnect()
  }, [name])

  useEffect(() => () => clearTimeout(press.current?.timer), [])

  function stopHold() {
    clearTimeout(press.current?.timer)
    press.current = null
  }

  function startHold(event: PointerEvent<HTMLButtonElement>) {
    if (!event.isPrimary || event.button !== 0) return
    stopHold()
    longPressed.current = false
    press.current = {
      x: event.clientX,
      y: event.clientY,
      timer: setTimeout(() => {
        press.current = null
        longPressed.current = true
        onManage()
      }, HOLD_MS),
    }
  }

  return (
    <button type="button" className="device-tile" data-state={status.toLowerCase()}
      title={name}
      aria-label={`${name}, ${status}. ${action ?? 'Hold for device actions'}`}
      aria-keyshortcuts="Shift+F10"
      onPointerDown={startHold}
      onPointerMove={(event) => {
        const start = press.current
        if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > MOVE_TOLERANCE) stopHold()
      }}
      onPointerUp={stopHold}
      onPointerCancel={stopHold}
      onPointerLeave={stopHold}
      onContextMenu={(event) => {
        event.preventDefault()
        stopHold()
        if (!longPressed.current) onManage()
      }}
      onKeyDown={(event) => {
        if (event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10')) return
        event.preventDefault()
        onManage()
      }}
      onClick={(event) => {
        if (longPressed.current && event.detail > 0) return
        if (!action && event.detail === 0) onManage()
        else onTap()
      }}>
      <span className="device-icon"><InterfaceIcon name="computer" /></span>
      <span className="device-label" ref={labelRef}>
        <span ref={textRef}>{name}</span>
      </span>
      <span className="device-status">{status}</span>
    </button>
  )
}
