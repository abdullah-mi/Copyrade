import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkWindowsRelease, newerRelease } from './updates.js'

test('compares stable versions numerically', () => {
  assert.ok(newerRelease('0.1.9', 'v0.1.10'))
  assert.equal(newerRelease('1.0.0', 'v0.9.9'), false)
  assert.equal(newerRelease('1.0.0', '1.0.0'), false)
  assert.throws(() => newerRelease('1.0.0', 'v2.0.0-beta'))
})

test('confirms the installed version matches the latest release', async () => {
  assert.equal(await checkWindowsRelease('0.1.3', async () =>
    Response.json({ tag_name: 'v0.1.3', assets: [] })), 'Copyrade is up to date')
})

test('only offers updates with a Windows installer', async () => {
  const check = (name: string) => checkWindowsRelease('0.1.3', async () =>
    Response.json({ tag_name: 'v0.2.0', assets: [{ name }] }))
  assert.match(await check('Copyrade-0.2.0.Setup.exe'), /Update available/)
  assert.match(await check('source.zip'), /not available/)
  assert.match(await checkWindowsRelease('0.1.3', async () => new Response(null, { status: 404 })), /No stable/)
  await assert.rejects(checkWindowsRelease('0.1.3', async () => new Response(null, { status: 403 })))
})
