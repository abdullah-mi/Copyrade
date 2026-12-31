import { useEffect, useRef, useState } from 'react'
import { InterfaceIcon } from '../../../ui/InterfaceIcon'

type SignOut = Window['copyrade']['device']['signOut']
type Account = Extract<Awaited<ReturnType<Window['copyrade']['device']['getAccount']>>, { ok: true }>['account']

const providerLabels = new Map([
  ['github', 'GitHub'],
  ['google', 'Google'],
  ['credential', 'Email and password'],
])

export function DesktopAccount({ onManage, onSignOut }: { onManage(link: 'edit-name' | 'account' | 'unlink-google' | 'unlink-github'): void; onSignOut: SignOut }) {
  const [account, setAccount] = useState<Account | null>(null)
  const [profileError, setProfileError] = useState('')
  const [signOutError, setSignOutError] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const [signingOut, setSigningOut] = useState(false)

  useEffect(() => {
    let current = true
    let latest = 0
    function refresh() {
      const request = ++latest
      void window.copyrade.device.getAccount().then((result) => {
        if (!current || request !== latest) return
        if (result.ok) {
          setAccount(result.account)
          setProfileError('')
        } else {
          setAccount(null)
          setProfileError(result.error)
        }
      }).catch(() => {
        if (current && request === latest) {
          setAccount(null)
          setProfileError('Could not load account details')
        }
      })
    }
    refresh()
    window.addEventListener('focus', refresh)
    return () => {
      current = false
      window.removeEventListener('focus', refresh)
    }
  }, [])

  async function signOut() {
    setSigningOut(true)
    setSignOutError('')
    const result = await onSignOut().catch(() => ({ ok: false, error: 'Could not sign out of this PC' } as const))
    if (!result.ok) {
      setSignOutError(result.error)
      setSigningOut(false)
    }
  }

  return (
    <>
      {account ? (
        <>
          <div className="account-device">
            <span className="account-avatar"><InterfaceIcon name="account" /></span>
            <div className="identity-copy">
              <div className="device-name">
                <h3>{account.name || 'Copyrade account'}</h3>
                <button type="button" className="icon-button rename-button" aria-label="Edit name in browser"
                  title="Edit name in browser" onClick={() => onManage('edit-name')}>
                  <InterfaceIcon name="edit" />
                </button>
              </div>
              <p className="muted">{account.email}</p>
            </div>
          </div>
          <section className="account-methods" aria-labelledby="methods-title">
            <h3 id="methods-title">Sign in methods</h3>
            {account.providers.length ? (
              <ul>
                {account.providers.map((provider) => (
                  <li key={provider}>
                    {provider === 'github' || provider === 'google'
                      ? <span className={'provider-mark provider-mark--' + provider} aria-hidden="true" />
                      : <InterfaceIcon name="account" />}
                    <div>
                      <strong>{providerLabels.get(provider) ?? provider}</strong>
                      <span className="muted">
                        {provider === 'github' && account.githubLogin ? '@' + account.githubLogin
                          : provider === 'google' && account.googleName ? account.googleName : account.email}
                      </span>
                    </div>
                    {(provider === 'github' || provider === 'google') && account.providers.length > 1 && (
                      <button type="button" className="secondary-button"
                        title="Confirm removal in your browser"
                        aria-label={'Unlink ' + providerLabels.get(provider) + ' in browser'}
                        onClick={() => onManage(provider === 'github' ? 'unlink-github' : 'unlink-google')}>
                        Unlink <InterfaceIcon name="external" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            ) : <p className="status">No sign in methods found</p>}
          </section>
        </>
      ) : <p role="status" className="status">{profileError || 'Loading account…'}</p>}
      <div className="action-row account-actions">
        <button type="button" className="secondary-button" onClick={() => onManage('account')}>
          <InterfaceIcon name="external" />
          Manage account
        </button>
        <button type="button" className="secondary-button danger-button" onClick={() => dialog.current?.showModal()}>
          <InterfaceIcon name="signOut" />
          Sign out
        </button>
      </div>
      <dialog ref={dialog} className="desktop-dialog" aria-labelledby="sign-out-title"
        aria-describedby="sign-out-body" onClose={() => setSignOutError('')}
        onCancel={(event) => { if (signingOut) event.preventDefault() }}>
          <h3 id="sign-out-title">Sign out of this PC?</h3>
          <p className="status" id="sign-out-body">This PC will be removed from your account and will stop receiving transfers</p>
          {signOutError && <p className="status status--error" role="alert">{signOutError}</p>}
          <div className="action-row">
            <button type="button" className="secondary-button" disabled={signingOut}
              onClick={() => dialog.current?.close()}>Cancel</button>
            <button type="button" className="secondary-button danger-button" disabled={signingOut}
              onClick={() => void signOut()}>{signingOut ? 'Signing out…' : 'Sign out'}</button>
          </div>
      </dialog>
    </>
  )
}
