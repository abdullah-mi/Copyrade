import { useEffect, useState } from 'react'
import { authClient } from './auth-client'
import { InterfaceIcon } from './InterfaceIcon'

type SignInMethod = { id: string; providerId: string }

const providerNames = new Map([
  ['github', 'GitHub'],
  ['google', 'Google'],
  ['credential', 'Email and password'],
])

export function AccountDetails({ name, email }: { name: string; email: string }) {
  const [methods, setMethods] = useState<SignInMethod[] | 'unavailable' | null>(null)
  const [confirmation, setConfirmation] = useState<SignInMethod | null>(null)
  const [removing, setRemoving] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    const request = new AbortController()
    void authClient.listAccounts({ fetchOptions: { signal: request.signal } }).then(({ data, error }) => {
      if (request.signal.aborted) return
      setMethods(error || !data ? 'unavailable'
        : data.map(({ id, providerId }) => ({ id, providerId })))
    }).catch(() => {
      if (!request.signal.aborted) setMethods('unavailable')
    })

    return () => request.abort()
  }, [])

  async function removeMethod() {
    if (!confirmation || removing || !Array.isArray(methods) || methods.length < 2) return
    setRemoving(true)
    setMessage('')
    try {
      const { data, error } = await authClient.unlinkAccount({ accountId: confirmation.id })
      if (error || !data?.status) throw new Error('Unlink failed')
      setMethods(methods.filter(({ id }) => id !== confirmation.id))
      setConfirmation(null)
      setMessage('Sign-in method removed')
    } catch {
      setMessage('Couldn’t remove this method. Try signing in again')
    } finally {
      setRemoving(false)
    }
  }

  return (
    <div className="account-details">
      <div className="account-profile">
        <span className="profile-icon"><InterfaceIcon name="account" /></span>
        <div>
          <h2 id="account-title">Account</h2>
          {name && <strong>{name}</strong>}
          <span className="profile-email">{email}</span>
        </div>
      </div>
      <h3>Sign-in methods</h3>
      {Array.isArray(methods) && methods.length > 0 ? (
        <ul className="sign-in-methods">
          {methods.map((method) => {
            const label = providerNames.get(method.providerId) ?? method.providerId
            return (
              <li key={method.id}>
                <span className="method-icon">
                  {method.providerId === 'google' && <img src="/google-sign-in.png" alt="" />}
                  {method.providerId === 'github' && <img className="github-logo" src="/github-sign-in.svg" alt="" />}
                  {method.providerId !== 'google' && method.providerId !== 'github' && <InterfaceIcon name="account" />}
                </span>
                <span>{label}</span>
                {methods.length > 1 && (
                  <button type="button" className="secondary-button compact-button"
                    aria-label={`Remove ${label} sign-in`} disabled={Boolean(confirmation)}
                    onClick={() => { setMessage(''); setConfirmation(method) }}>
                    Remove
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="account-note" role="status">
          {methods === null ? 'Loading…' : methods === 'unavailable' ? 'Couldn’t load sign-in methods' : 'No sign-in methods listed'}
        </p>
      )}
      {Array.isArray(methods) && methods.length === 1 && (
        <p className="account-note">Keep at least one sign-in method</p>
      )}
      {confirmation && (
        <div className="remove-method">
          <p>Remove {providerNames.get(confirmation.providerId) ?? confirmation.providerId} sign-in?</p>
          <div className="panel-actions">
            <button type="button" className="secondary-button compact-button"
              disabled={removing} onClick={() => { setConfirmation(null); setMessage('') }}>Cancel</button>
            <button type="button" className="secondary-button compact-button disconnect-button"
              disabled={removing} onClick={() => void removeMethod()}>{removing ? 'Removing…' : 'Remove'}</button>
          </div>
        </div>
      )}
      {message && <p className="account-note" role="status">{message}</p>}
    </div>
  )
}
