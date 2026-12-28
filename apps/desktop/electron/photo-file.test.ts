import assert from 'node:assert/strict'
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { savePhotoFile, validatePhotoFile } from './photo-file.js'

test('validates a received photo filename before using it in Windows Save As', () => {
  const bytes = Uint8Array.of(1)
  assert.equal(validatePhotoFile('IMG_4429.HEIC', bytes).ok, true)
  for (const name of ['../photo.png', 'C:\\photo.png', 'AUX.png', 'COM1.test.jpg', 'photo.exe', 'photo.png.']) {
    assert.equal(validatePhotoFile(name, bytes).ok, false, name)
  }
  assert.equal(validatePhotoFile('photo.png', new Uint8Array()).ok, false)
})

test('saves the original bytes and removes the staging directory', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'copyrade-photo-test-'))
  try {
    const filename = 'IMG_4429.HEIC'
    const file = join(folder, filename)
    const bytes = Buffer.from([0, 255, 21, 42])
    await savePhotoFile(file, bytes)
    assert.deepEqual(await readFile(file), bytes)
    assert.deepEqual(await readdir(folder), [filename])
  } finally {
    await rm(folder, { recursive: true, force: true })
  }
})
