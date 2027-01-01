import { useRef, useEffect, useState } from 'react'
import type { useUpdates } from './useUpdates'
import { version } from '../package.json'

export function UpdateDialog({ updates }: { updates: ReturnType<typeof useUpdates> }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [downloadError, setDownloadError] = useState(false)
  const busy = updates.checking || updates.installing

  useEffect(() => {
    const element = dialog.current!
    element.showModal()
    return () => element.close()
  }, [])

  async function download() {
    const opened = await window.copyrade.system.openLink('installer').catch(() => false)
    if (opened) updates.close()
    else setDownloadError(true)
  }

  return (
    <dialog className="desktop-dialog update-dialog" ref={dialog} aria-labelledby="update-title"
      aria-describedby="update-detail" onCancel={event => {
        event.preventDefault()
        if (!updates.installing) updates.close()
      }}>
      <span className="copyrade-mark" aria-hidden="true" />
      <div role="status">
        <h3 id="update-title">
          {updates.checking ? 'Checking for updates…' : updates.installing ? 'Updating Copyrade…' : updates.message}
        </h3>
        <p id="update-detail" className="muted">
          {updates.installing ? 'Copyrade will restart after the installer is verified.'
            : !updates.checking && updates.available && !updates.canInstall
              ? 'Download the installer, quit Copyrade from the tray, then run setup.'
              : 'Installed version ' + version}
        </p>
      </div>
      {busy && <progress aria-label={updates.checking ? 'Checking for updates' : 'Installing update'} />}
      {downloadError && <p role="alert">Could not open the browser. Try View releases in Settings.</p>}
      <div className="action-row">
        <button type="button" className="secondary-button" disabled={updates.installing} onClick={updates.close}>
          {!busy && updates.available ? 'Later' : 'Close'}
        </button>
        {!busy && updates.available && (
          <button type="button" className="primary-button"
            onClick={() => updates.canInstall ? void updates.install() : void download()}>
            {updates.canInstall ? 'Update and restart' : 'Download update'}
          </button>
        )}
      </div>
    </dialog>
  )
}
