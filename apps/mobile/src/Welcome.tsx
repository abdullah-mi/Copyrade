import { useRef } from 'react'
import { InterfaceIcon } from '../../../ui/InterfaceIcon'
import { useTheme } from '../../../ui/useTheme'
import './Welcome.css'

const repo = 'https://github.com/abdullah-mi/Copyrade'
const docs = repo + '/blob/main/docs'

function TransferDemo() {
  const dialog = useRef<HTMLDialogElement>(null)
  const player = useRef<HTMLVideoElement>(null)

  function playDemo() {
    dialog.current?.showModal()
    // Start playback within the tap gesture, including on iOS.
    void player.current?.play().catch(() => {
      // Native controls remain available when the browser requires a second tap.
    })
  }

  return (
    <>
      <button className="demo-trigger" type="button" aria-haspopup="dialog" onClick={playDemo}>
        <img src="/transfer-preview.png" width="1440" height="634" alt="" />
        <span>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M6 3.5v17l14-8.5z" /></svg>
          Watch the demo
        </span>
      </button>
      <dialog className="demo-dialog" ref={dialog} aria-label="Send text from a phone to Windows"
        onClick={event => { if (event.target === event.currentTarget) dialog.current?.close() }}
        onClose={() => {
          const video = player.current
          if (video) {
            video.pause()
            video.currentTime = 0
          }
        }}>
        <button type="button" aria-label="Close demo" onClick={() => dialog.current?.close()}>
          <InterfaceIcon name="close" />
        </button>
        <video ref={player} src="/transfer-demo.mp4" playsInline controls preload="none"
          aria-label="Tap Paste on the phone, then paste the same text into a Windows note with Ctrl+V" />
        <a href="/transfer-demo.mp4">Open video</a>
      </dialog>
    </>
  )
}

export function PublicWelcome() {
  useTheme()
  return <Welcome />
}

export function Welcome() {
  return (
    <div className="welcome">
      <div className="welcome-top">
        <header>
          <a href="/" aria-label="Copyrade home" className="transfer-wordmark" />
          <nav aria-label="Main">
            <a href="#setup">How it works</a>
            <a href={repo}>GitHub <InterfaceIcon name="external" /></a>
          </nav>
        </header>
        <section className="welcome-hero" aria-labelledby="welcome-title">
          <div>
            <h1 id="welcome-title">Copy on your phone.<br /><span>Paste on Windows.</span></h1>
            <p>Send text, links and photos to your PC’s clipboard without messaging yourself.</p>
            <div className="welcome-actions">
              <a className="welcome-app" href="/app"><InterfaceIcon name="phone" />Open web app</a>
              <a href={repo + '/releases/latest'}><InterfaceIcon name="receive" />Get for Windows</a>
            </div>
          </div>
          <TransferDemo />
        </section>
      </div>
      <main>
        <section id="setup" aria-labelledby="setup-title">
          <h2 id="setup-title">How it works</h2>
          <ol>
            <li>
              <InterfaceIcon name="computer" />
              <h3>Register your PC</h3>
              <p>Open Copyrade on Windows and select <strong>Register this PC</strong>. Sign in with Google or GitHub in your browser, then select <strong>Approve device</strong>.</p>
            </li>
            <li>
              <InterfaceIcon name="phone" />
              <h3>Connect your phone</h3>
              <p>Open the <a href="/app">web app</a> on your phone, sign in to the same account and tap your PC under <strong>Devices</strong>.</p>
            </li>
            <li>
              <InterfaceIcon name="clipboard" />
              <h3>Send and paste</h3>
              <p>Copy a link and tap <strong>Paste</strong> in Copyrade on your phone. Once it’s sent, choose <strong>Paste</strong> in your Windows app or press <kbd>Ctrl</kbd> + <kbd>V</kbd>.</p>
            </li>
          </ol>
        </section>
        <section className="welcome-help" aria-labelledby="help-title">
          <h2 id="help-title">Common questions</h2>
          <div>
            <details>
              <summary>Can I send an original iPhone photo?</summary>
              <p>Export the original to Files. In Copyrade, tap the folder next to <strong>Paste</strong>, choose <strong>Browse</strong> and pick the file. Paste it into File Explorer on Windows.</p>
            </details>
            <details>
              <summary>Does Copyrade store my clipboard?</summary>
              <p>Copyrade keeps no cloud clipboard history. Your devices exchange content directly over encrypted WebRTC. Windows stores photo files temporarily so you can paste them. <a href={docs + '/security.md'}>Privacy and local storage</a></p>
            </details>
            <details>
              <summary>Do both devices need the same Wi-Fi?</summary>
              <p>No. Some networks block direct connections, though. Try the same Wi-Fi if your PC appears online but won’t connect. <a href={docs + '/compatibility.md'}>Troubleshooting</a></p>
            </details>
          </div>
        </section>
      </main>
      <footer>
        <span>Your clipboard comrade.</span>
        <a href={docs + '/getting-started.md'}>Setup guide</a>
        <a href={repo + '/releases'}>Releases</a>
      </footer>
    </div>
  )
}
