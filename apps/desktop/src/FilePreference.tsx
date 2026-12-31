import { useRef } from 'react'
import { InterfaceIcon } from '../../../ui/InterfaceIcon'

const choices = [
  ['clipboard', 'Copy to clipboard'],
  ['ask', 'Ask where to save'],
  ['download', 'Save automatically'],
] as const

type FileMode = typeof choices[number][0]

export function FilePreference({ mode, onChange }: { mode: FileMode; onChange(mode: FileMode): void }) {
  const menu = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  return (
    <div className="setting-row file-choice">
      <span id="file-label">Received files</span>
      <button ref={trigger} className="secondary-button file-trigger" type="button"
        popoverTarget="file-options" aria-labelledby="file-label file-value">
        <span id="file-value">{choices.find(([value]) => value === mode)?.[1]}</span>
        <InterfaceIcon name="chevron" />
      </button>
      <div className="file-options" id="file-options" ref={menu} popover="auto"
        role="group" aria-labelledby="file-label"
        onToggle={(event) => {
          if (event.newState === 'open') menu.current?.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.focus()
        }}
        onKeyDown={(event) => {
          const buttons = Array.from(event.currentTarget.querySelectorAll('button'))
          const index = buttons.indexOf(event.target as HTMLButtonElement)
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault()
            buttons[(index + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length].focus()
          }
          if (event.key === 'Tab') menu.current?.hidePopover()
        }}>
        {choices.map(([value, label]) => (
          <button type="button" key={value} aria-pressed={mode === value} onClick={() => {
            onChange(value)
            menu.current?.hidePopover()
            trigger.current?.focus()
          }}>
            {label}
            {mode === value && <InterfaceIcon name="check" />}
          </button>
        ))}
      </div>
    </div>
  )
}
