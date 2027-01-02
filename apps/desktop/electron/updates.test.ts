import { test } from 'node:test'
import assert from 'node:assert/strict'
import { windowsVersion } from './release-version.js'
import { checkWindowsRelease, newerRelease } from './updates.js'

test('compares stable versions numerically', () => {
  assert.ok(newerRelease('0.1.9', 'v0.1.10'))
  assert.equal(newerRelease('1.0.0', 'v0.9.9'), false)
  assert.equal(newerRelease('1.0.0', '1.0.0'), false)
  assert.throws(() => newerRelease('1.0.0', 'v2.0.0-beta'))
})

test('orders Windows candidate revisions before the final release', () => {
  assert.deepEqual(windowsVersion('1.0.0-rc.2'), [1, 0, 0, 2])
  assert.deepEqual(windowsVersion('1.0.0'), [1, 0, 0, 65535])
  for (const invalid of ['1.0.0-rc.0', '1.0.0-rc.65535', '65536.0.0', '1.0.0-rc.01']) {
    assert.throws(() => windowsVersion(invalid))
  }
})

test('updates a candidate to stable without offering downgrades or other candidates', async () => {
  assert.equal(newerRelease('1.0.0-rc.1', 'v0.3.1'), false)
  assert.throws(() => newerRelease('0.3.1', 'v1.0.0-rc.1'))
  const result = await checkWindowsRelease('1.0.0-rc.1', async () =>
    Response.json({ tag_name: 'v1.0.0', assets: [{ name: 'Copyrade-1.0.0.Setup.exe' }] }))
  assert.equal(typeof result === 'object' && result.path, '/releases/download/v1.0.0/Copyrade-1.0.0.Setup.exe')
})

test('confirms the installed version matches the latest release', async () => {
  assert.equal(await checkWindowsRelease('0.1.3', async () =>
    Response.json({ tag_name: 'v0.1.3', assets: [] })), 'Copyrade is up to date')
})

test('only offers updates with a Windows installer', async () => {
  const check = (name: string) => checkWindowsRelease('0.1.3', async () =>
    Response.json({ tag_name: 'v0.2.0', assets: [{ name }] }))
  assert.deepEqual(await check('Copyrade-0.2.0.Setup.exe'), {
    message: 'Copyrade v0.2.0 is available',
    path: '/releases/download/v0.2.0/Copyrade-0.2.0.Setup.exe',
  })
  assert.match(String(await check('Other.Setup.exe')), /not available/)
  assert.match(String(await check('source.zip')), /not available/)
  assert.match(String(await checkWindowsRelease('0.1.3', async () => new Response(null, { status: 404 }))), /No stable/)
  await assert.rejects(checkWindowsRelease('0.1.3', async () => new Response(null, { status: 403 })))
})
