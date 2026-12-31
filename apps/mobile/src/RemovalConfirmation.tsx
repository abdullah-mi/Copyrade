import { InterfaceIcon } from '../../../ui/InterfaceIcon'

export function RemovalConfirmation({ title, explanation, removing = false, onCancel, onRemove }: {
  title: string
  explanation: string
  removing?: boolean
  onCancel(): void
  onRemove(): void
}) {
  return (
    <div className="removal-confirmation">
      <h3>{title}</h3>
      <details className="confirmation-help">
        <summary aria-label="What happens if I remove this?">
          <InterfaceIcon name="info" />
          <span>What happens?</span>
        </summary>
        <p>{explanation}</p>
      </details>
      <div className="panel-actions">
        <button type="button" className="secondary-button compact-button"
          disabled={removing} onClick={onCancel}>Cancel</button>
        <button type="button" className="secondary-button compact-button disconnect-button"
          disabled={removing} onClick={onRemove}>{removing ? 'Removing…' : 'Remove'}</button>
      </div>
    </div>
  )
}
