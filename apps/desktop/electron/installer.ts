import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, open, rm } from 'node:fs/promises'
import { join } from 'node:path'

export interface Installer {
  path: string
  digest: string
  size: number
}

export function validAsset(asset: { digest?: string; size?: number }): asset is { digest: string; size: number } {
  return typeof asset.digest === 'string' && /^sha256:[a-f0-9]{64}$/.test(asset.digest)
    && typeof asset.size === 'number' && Number.isSafeInteger(asset.size) && asset.size > 0 && asset.size <= 512 * 1024 * 1024
}

export async function downloadInstaller(root: string, asset: Installer, request = fetch) {
  if (!validAsset(asset) || !/^\/releases\/download\/v?(\d+\.\d+\.\d+)\/Copyrade-\1\.Setup\.exe$/.test(asset.path)) {
    throw Error('Unexpected release asset')
  }
  const response = await request('https://github.com/abdullah-mi/Copyrade' + asset.path, {
    signal: AbortSignal.timeout(300_000),
  })
  if (!response.ok || !response.body) throw Error('Download failed')
  await mkdir(root, { recursive: true })
  const folder = await mkdtemp(join(root, 'setup-'))
  const file = join(folder, 'Copyrade.Setup.exe')
  const hash = createHash('sha256')
  let bytes = 0
  try {
    const output = await open(file, 'wx')
    try {
      const reader = response.body.getReader()
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        bytes += value.length
        if (bytes > asset.size) {
          await reader.cancel()
          throw Error('Oversized installer')
        }
        await output.writeFile(value)
        hash.update(value)
      }
    } finally {
      await output.close()
    }
    if (bytes !== asset.size || 'sha256:' + hash.digest('hex') !== asset.digest) throw Error('Installer verification failed')
    return file
  } catch (error) {
    await rm(folder, { recursive: true, force: true })
    throw error
  }
}
