import { useEffect, useState } from 'react'
import { InterfaceIcon } from '../../../ui/InterfaceIcon'

export function SaveLocation() {
  const [folder, setFolder] = useState('')
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    void window.copyrade.files.getFolder().then(setFolder)
      .catch(() => setError('Could not load folder'))
      .finally(() => setBusy(false))
  }, [])

  async function choose() {
    setBusy(true)
    setError('')
    try {
      const path = await window.copyrade.files.chooseFolder()
      if (path) setFolder(path)
    } catch {
      setError('Could not change folder')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="setting-row save-location">
      <span>Default save location</span>
      <button className="secondary-button" type="button" onClick={choose} disabled={busy}
        title={folder} aria-label={'Choose save folder. Current folder ' + folder}>
        <InterfaceIcon name="folder" />
        <span dir="rtl"><bdi>{folder || 'Choose folder'}</bdi></span>
      </button>
      {error && <p className="status status--error" role="alert">{error}</p>}
    </div>
  )
}
