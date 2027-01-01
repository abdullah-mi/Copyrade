import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { downloadInstaller } from './installer.js'

const asset = {
  path: '/releases/download/v0.3.0/Copyrade-0.3.0.Setup.exe',
  digest: 'sha256:ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
  size: 3,
}

test('verifies the exact installer from the release before returning its path', async t => {
  const root = await mkdtemp(join(tmpdir(), 'copyrade-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const file = await downloadInstaller(root, asset, async url => {
    assert.equal(url, 'https://github.com/abdullah-mi/Copyrade' + asset.path)
    return new Response('abc')
  })
  assert.equal(await readFile(file, 'utf8'), 'abc')
})

test('rejects mismatched versions, failed requests and altered downloads', async t => {
  const root = await mkdtemp(join(tmpdir(), 'copyrade-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  await assert.rejects(downloadInstaller(root, { ...asset, path: asset.path.replace('v0.3', 'v0.4') }, async () => new Response('abc')))
  await assert.rejects(downloadInstaller(root, asset, async () => new Response(null, { status: 404 })))
  for (const bytes of ['ab', 'abd', 'abcd']) {
    await assert.rejects(downloadInstaller(root, asset, async () => new Response(bytes)))
  }
  assert.deepEqual(await readdir(root), [])
})
