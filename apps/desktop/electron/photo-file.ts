import { link, mkdir, mkdtemp, readdir, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, join, parse } from 'node:path'
import { clipboardWriteFailure } from './clipboard-request.js'

const MAX_FILE_BYTES = 16 * 1024 * 1024

export function validatePhotoFile(filename: unknown, bytes: unknown) {
  if (
    typeof filename !== 'string' ||
    filename.length > 255 ||
    filename !== filename.trim() ||
    /[<>:"/\\|?*\p{Cc}\p{Cf}]/u.test(filename) ||
    /^(?:con|conin\$|conout\$|prn|aux|nul|com[0-9\u00b9\u00b2\u00b3]|lpt[0-9\u00b9\u00b2\u00b3])\s*\./i.test(filename) ||
    !/^.+\.(?:jpe?g|png|heic|heif)$/i.test(filename)
  ) {
    return clipboardWriteFailure('INVALID_PAYLOAD', 'Windows rejected the photo filename.')
  }
  if (!(bytes instanceof Uint8Array) || bytes.byteLength === 0) {
    return clipboardWriteFailure('INVALID_PAYLOAD', 'The photo file is empty or invalid.')
  }
  if (bytes.byteLength > MAX_FILE_BYTES) {
    return clipboardWriteFailure('PAYLOAD_TOO_LARGE', 'Choose a photo file up to 16 MiB.')
  }
  return { ok: true as const, filename, bytes }
}

export async function downloadPhoto(folder: string, filename: string, bytes: Uint8Array) {
  const staging = await mkdtemp(join(folder, '.copyrade-'))
  const partial = join(staging, 'photo.partial')
  try {
    await writeFile(partial, bytes, { flag: 'wx' })
    const { name, ext } = parse(filename)
    for (let index = 0; index < 1000; index++) {
      const candidate = index ? name + ' (' + index + ')' + ext : filename
      try {
        await link(partial, join(folder, candidate))
        return
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
      }
    }
    throw new Error('No available filename')
  } finally {
    await rm(staging, { recursive: true, force: true }).catch(() => undefined)
  }
}

export class ClipboardFiles {
  private current?: string
  private expiry?: ReturnType<typeof setTimeout>

  constructor(private readonly root: string) {}

  async sweep() {
    await mkdir(this.root, { recursive: true })
    for (const entry of await readdir(this.root, { withFileTypes: true })) {
      if (entry.isDirectory() && /^photo-[a-zA-Z0-9]{6}$/.test(entry.name)) {
        await rm(join(this.root, entry.name), { recursive: true, force: true })
      }
    }
  }

  clear() {
    clearTimeout(this.expiry)
    const folder = this.current
    this.current = undefined
    if (folder) void rm(folder, { recursive: true, force: true }).catch(() => undefined)
  }

  async publish(filename: string, bytes: Uint8Array, copy: (path: string) => Promise<void>) {
    const folder = await mkdtemp(join(this.root, 'photo-'))
    try {
      const path = join(folder, filename)
      await writeFile(path, bytes, { flag: 'wx' })
      await copy(path)
    } catch (error) {
      await rm(folder, { recursive: true, force: true }).catch(() => undefined)
      throw error
    }
    this.clear()
    this.current = folder
    this.expiry = setTimeout(() => this.clear(), 60 * 60 * 1000)
    this.expiry.unref()
  }
}

export async function savePhotoFile(destination: string, bytes: Uint8Array): Promise<void> {
  const folder = await mkdtemp(join(dirname(destination), '.copyrade-'))
  const partial = join(folder, 'photo.partial')
  try {
    await writeFile(partial, bytes, { flag: 'wx' })
    await rename(partial, destination)
  } finally {
    await rm(folder, { recursive: true, force: true }).catch(() => undefined)
  }
}
