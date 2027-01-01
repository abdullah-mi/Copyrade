import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { isAuthApiRequest, protectAuthResponse, routeApiRequest } from './router.js'

describe('control-plane routing', () => {
  it('returns a non-cacheable health response', async () => {
    const response = routeApiRequest(
      new Request('https://copyrade.example/api/health'),
    )

    assert.ok(response)
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('cache-control'), 'no-store')
    assert.deepEqual(await response.json(), { status: 'ok' })
  })

  it('rejects unsupported methods and unknown API routes', async () => {
    const methodResponse = routeApiRequest(
      new Request('https://copyrade.example/api/health', { method: 'POST' }),
    )
    const missingResponse = routeApiRequest(
      new Request('https://copyrade.example/api/missing'),
    )

    assert.equal(methodResponse?.status, 405)
    assert.equal(missingResponse?.status, 404)
  })

  it('leaves static routes to the asset binding', () => {
    assert.equal(
      routeApiRequest(new Request('https://copyrade.example/dashboard')),
      null,
    )
  })

  it('prevents caching session responses without losing cookies or content', async () => {
    const session = Response.json({ user: null })
    session.headers.append('set-cookie', 'session=example; HttpOnly')
    session.headers.append('set-cookie', 'state=; Max-Age=0')
    const result = protectAuthResponse(session)
    assert.equal(result.headers.get('cache-control'), 'no-store')
    assert.deepEqual(result.headers.getSetCookie(), session.headers.getSetCookie())
    assert.deepEqual(await result.json(), { user: null })
  })

  it('keeps OAuth redirects intact without forwarding the callback URL', () => {
    const destination = 'https://copyrade.example/app'
    const result = protectAuthResponse(Response.redirect(destination, 302))
    assert.equal(result.status, 302)
    assert.equal(result.headers.get('location'), destination)
    assert.equal(result.headers.get('referrer-policy'), 'no-referrer')
    assert.equal(result.headers.get('cache-control'), 'no-store')
  })

  it('recognizes only the Better Auth route namespace', () => {
    assert.equal(
      isAuthApiRequest(new Request('https://copyrade.example/api/auth/session')),
      true,
    )
    assert.equal(
      isAuthApiRequest(new Request('https://copyrade.example/api/auth')),
      true,
    )
    assert.equal(
      isAuthApiRequest(
        new Request('https://copyrade.example/api/authentication'),
      ),
      false,
    )
  })
})
