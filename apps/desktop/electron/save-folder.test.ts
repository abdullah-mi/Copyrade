import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { SaveFolder } from './save-folder.js'

test('save folder defaults to Downloads and keeps the selected path across restarts', async () => {
  const root = await mkdtemp(join(tmpdir(), 'copyrade-folder-'))
  try {
    const downloads = join(root, 'Downloads')
    const setting = new SaveFolder(root, downloads)
    assert.equal(await setting.get(), downloads)
    const chosen = join(root, 'My photos')
    await setting.set(chosen)
    await assert.rejects(setting.set('../invalid'))
    assert.equal(await new SaveFolder(root, downloads).get(), chosen)
    await setting.set(downloads)
    assert.equal(await setting.get(), downloads)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
