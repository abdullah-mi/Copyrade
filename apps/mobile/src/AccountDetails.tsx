import { useEffect, useState } from 'react'
import { authClient } from './auth-client'

const providerNames = new Map([
  ['github', 'GitHub'],
  ['google', 'Google'],
  ['credential', 'Email and password'],
])

export function AccountDetails({ name, email }: { name: string; email: string }) {
  const [methods, setMethods] = useState<string[] | 'unavailable' | null>(null)

  useEffect(() => {
    const request = new AbortController()
    void authClient.listAccounts({ fetchOptions: { signal: request.signal } }).then(({ data, error }) => {
      if (request.signal.aborted) return
      setMethods(error || !data ? 'unavailable'
        : Array.from(new Set(data.map(({ providerId }) => providerNames.get(providerId) ?? providerId))))
    }).catch(() => {
      if (!request.signal.aborted) setMethods('unavailable')
    })

    return () => request.abort()
  }, [])

  return (
    <div className="account-details">
      {name && <strong>{name}</strong>}
      <span>{email}</span>
      <dl>
        <dt>Sign-in methods</dt>
        <dd role="status">
          {methods === null ? 'Loading…' : methods === 'unavailable' ? 'Unavailable' : methods.join(', ') || 'None listed'}
        </dd>
      </dl>
    </div>
  )
}
