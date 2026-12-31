import assert from 'node:assert/strict'
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { ClipboardFiles, downloadPhoto, savePhotoFile, validatePhotoFile } from './photo-file.js'

test('validates a received photo filename before using it in Windows Save As', () => {
  const bytes = Uint8Array.of(1)
  assert.equal(validatePhotoFile('IMG_4429.HEIC', bytes).ok, true)
  for (const name of ['../photo.png', 'C:\\photo.png', 'AUX.png', 'COM1.test.jpg', 'photo.exe', 'photo.png.']) {
    assert.equal(validatePhotoFile(name, bytes).ok, false, name)
  }
  assert.equal(validatePhotoFile('photo.png', new Uint8Array()).ok, false)
})

test('clipboard files survive a failed replacement and downloads never overwrite existing files', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'copyrade-receive-'))
  const files = new ClipboardFiles(folder)
  try {
    const original = Buffer.from([1, 2, 3])
    const replacement = Buffer.from([4, 5])
    let first = ''
    await files.publish('a.heic', original, async (path) => { first = path })
    await assert.rejects(files.publish('b.png', replacement, async () => { throw new Error('busy') }))
    assert.deepEqual(await readFile(first), original)
    await files.publish('b.png', replacement, async (path) => {
      assert.deepEqual(await readFile(path), replacement)
    })
    await downloadPhoto(folder, 'a.heic', original)
    await downloadPhoto(folder, 'a.heic', replacement)
    await files.sweep()
    assert.deepEqual(await readFile(join(folder, 'a.heic')), original)
    assert.deepEqual(await readFile(join(folder, 'a (1).heic')), replacement)
    assert.equal((await readdir(folder)).length, 2)
  } finally {
    files.clear()
    await rm(folder, { recursive: true, force: true })
  }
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
