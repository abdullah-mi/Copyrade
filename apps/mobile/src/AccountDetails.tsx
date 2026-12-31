import { useEffect, useRef, useState } from 'react'
import { authClient } from './auth-client'
import { InterfaceIcon } from '../../../ui/InterfaceIcon'
import { RemovalConfirmation } from './RemovalConfirmation'

type SignInMethod = { id: string; providerId: string }

const providerNames = new Map([
  ['github', 'GitHub'],
  ['google', 'Google'],
  ['credential', 'Email and password'],
])

function ProviderIdentity({ method, email }: { method: SignInMethod; email: string }) {
  const [identity, setIdentity] = useState('')
  const viewport = useRef<HTMLSpanElement>(null)
  const text = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    if (method.providerId !== 'github' && method.providerId !== 'google') return
    const request = new AbortController()
    void authClient.accountInfo({
      query: { accountId: method.id },
      fetchOptions: { signal: request.signal },
    }).then(({ data }) => {
      if (request.signal.aborted || data?.account.id !== method.id) return
      const profile = data.data
      if (method.providerId === 'github' && 'login' in profile && typeof profile.login === 'string' && profile.login) {
        setIdentity(`@${profile.login}`)
      } else if (method.providerId === 'google') {
        setIdentity(data.user.name?.trim() || (data.user.emailVerified ? data.user.email : '') || '')
      }
    }).catch(() => undefined)
    return () => request.abort()
  }, [method.id, method.providerId])

  const displayName = identity || email
  useEffect(() => {
    const box = viewport.current
    const content = text.current
    if (!box || !content) return

    function measure() {
      if (!box || !content) return
      const overflow = Math.ceil(content.getBoundingClientRect().width - box.clientWidth)
      box.dataset.scrolling = String(overflow > 0)
      box.style.setProperty('--label-overflow', `${-overflow}px`)
    }

    const observer = new ResizeObserver(measure)
    observer.observe(box)
    observer.observe(content)
    measure()
    return () => observer.disconnect()
  }, [displayName])

  return displayName ? (
    <span className="provider-identity" ref={viewport} title={displayName}>
      <span className="provider-identity-text" ref={text}>{displayName}</span>
      <span className="provider-ellipsis" aria-hidden="true">…</span>
    </span>
  ) : null
}

export function AccountDetails({ name, email, onRename }: { name: string; email: string; onRename(name: string): void }) {
  const [draft, setDraft] = useState<string | null>(() =>
    new URLSearchParams(location.search).get('edit') === 'name' ? name : null)
  const [saving, setSaving] = useState(false)
  const [methods, setMethods] = useState<SignInMethod[] | 'unavailable' | null>(null)
  const [confirmation, setConfirmation] = useState<SignInMethod | null>(null)
  const [removing, setRemoving] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    const accountUrl = new URL(location.href)
    if (accountUrl.searchParams.has('edit')) {
      accountUrl.searchParams.delete('edit')
      history.replaceState(history.state, '', accountUrl)
    }
    const request = new AbortController()
    void authClient.listAccounts({ fetchOptions: { signal: request.signal } }).then(({ data, error }) => {
      if (request.signal.aborted) return
      const url = new URL(location.href)
      const unlink = url.searchParams.get('unlink')
      if (!error && data && data.length > 1 && (unlink === 'google' || unlink === 'github')) {
        const matches = data.filter((account) => account.providerId === unlink)
        if (matches.length === 1) setConfirmation({ id: matches[0].id, providerId: unlink })
      }
      if (unlink) {
        url.searchParams.delete('unlink')
        history.replaceState(history.state, '', url)
      }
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
      setMessage('Removed from your account')
    } catch {
      setMessage('Couldn’t remove this method. Try signing in again')
    } finally {
      setRemoving(false)
    }
  }

  return (
    <div className="account-details">
      <h2 id="account-title">Account</h2>
      <div className="account-profile">
        <span className="profile-icon"><InterfaceIcon name="account" /></span>
        <div>
          {draft === null ? (
            <button type="button" className="profile-rename" aria-label="Edit Copyrade name" title="Edit name" onClick={() => setDraft(name)}>
              <strong>{name || 'Copyrade account'}</strong> <InterfaceIcon name="edit" />
            </button>
          ) : (
            <form className="profile-edit" onSubmit={async (event) => {
              event.preventDefault()
              const value = draft.trim()
              if (!value || saving) return
              setSaving(true)
              setMessage('')
              try {
                const result = await authClient.updateUser({ name: value })
                if (result.error) throw new Error()
                onRename(value)
                setDraft(null)
              } catch {
                setMessage('Could not save your name')
              } finally {
                setSaving(false)
              }
            }}>
              <input autoFocus aria-label="Copyrade name" maxLength={64} value={draft}
                onChange={(event) => setDraft(event.target.value)} disabled={saving} />
              <button type="submit" className="secondary-button compact-button" disabled={saving || !draft.trim()}>Save</button>
              <button type="button" className="secondary-button compact-button" disabled={saving} onClick={() => setDraft(null)}>Cancel</button>
            </form>
          )}
          <span className="profile-email">{email}</span>
        </div>
      </div>
      {confirmation ? (
        <RemovalConfirmation
          title={`Remove ${providerNames.get(confirmation.providerId) ?? confirmation.providerId}?`}
          explanation={`Remove this method from ${email}? You’ll need to link it again before using it to sign in`}
          removing={removing}
          onCancel={() => { setConfirmation(null); setMessage('') }}
          onRemove={() => void removeMethod()}
        />
      ) : (
        <>
          <h3>Sign in methods</h3>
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
                    <div className="method-details">
                      <span>{label}</span>
                      <ProviderIdentity method={method} email={email} />
                    </div>
                    {methods.length > 1 && (
                      <button type="button" className="secondary-button compact-button method-remove"
                        aria-label={`Remove ${label} from your account`}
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
              {methods === null ? 'Loading…' : methods === 'unavailable' ? 'Couldn’t load linked accounts' : 'No linked accounts listed'}
            </p>
          )}
          {Array.isArray(methods) && methods.length === 1 && (
            <p className="account-note">Keep at least one way to sign in</p>
          )}
        </>
      )}
      {message && <p className="account-note" role="status">{message}</p>}
    </div>
  )
}
