import { useRef, useState, type ChangeEvent } from 'react'

const MAX_CHECK_BYTES = 32 * 1024 * 1024

type PhotoFileCheckResult = {
  name: string
  type: string
  size: number
  sha256: string
}

export function PhotoFileCheck() {
  const selection = useRef(0)
  const [result, setResult] = useState<PhotoFileCheckResult | null>(null)
  const [message, setMessage] = useState('')

  async function checkFile(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget
    const file = input.files?.[0]
    input.value = ''
    if (!file) return

    const current = ++selection.current
    setResult(null)
    if (file.size === 0 || file.size > MAX_CHECK_BYTES) {
      setMessage('Choose a non-empty photo file that is 32 MiB or smaller.')
      return
    }

    setMessage('Checking the selected file…')
    try {
      const bytes = await file.arrayBuffer()
      const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
      if (current !== selection.current) return

      setResult({
        name: file.name,
        type: file.type,
        size: bytes.byteLength,
        sha256: Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join(''),
      })
      setMessage('')
    } catch {
      if (current === selection.current) setMessage('Copyrade could not read the selected file.')
    }
  }

  return (
    <main className="app-shell">
      <section className="clipboard-card" aria-labelledby="photo-check-title">
        <header>
          <h1 id="photo-check-title">Photo file check</h1>
        </header>
        <p>See the file your browser provides. The photo stays on this device.</p>
        <label className="file-picker secondary-button">
          Choose photo file
          <input type="file" accept="image/*" onChange={(event) => void checkFile(event)} />
        </label>
        {message && <p role="status">{message}</p>}
        {result && (
          <dl className="photo-check-result" aria-live="polite">
            <dt>Filename</dt>
            <dd><bdi>{result.name}</bdi></dd>
            <dt>Reported type</dt>
            <dd>{result.type || 'No type reported'}</dd>
            <dt>File size</dt>
            <dd>{result.size.toLocaleString()} bytes</dd>
            <dt>SHA-256</dt>
            <dd><code>{result.sha256}</code></dd>
          </dl>
        )}
        <p><a href="/">Back to Copyrade</a></p>
      </section>
    </main>
  )
}
