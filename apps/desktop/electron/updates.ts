function parts(version: string) {
  if (!/^v?\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(version)) return null
  return version.replace(/^v/, '').split('.').map(Number)
}

export function newerRelease(current: string, tag: string) {
  const installed = parts(current)
  const candidate = parts(tag)
  if (!installed || !candidate) throw new Error('Invalid release version')
  for (let i = 0; i < candidate.length; i++) {
    if (candidate[i] !== installed[i]) return candidate[i] > installed[i]
  }
  return false
}

export async function checkWindowsRelease(current: string, request = fetch) {
  const response = await request('https://api.github.com/repos/abdullah-mi/Copyrade/releases/latest', {
    headers: { 'User-Agent': 'Copyrade', Accept: 'application/vnd.github+json' },
    signal: AbortSignal.timeout(8000),
    redirect: 'error',
  })
  if (response.status === 404) return 'No stable release found'
  if (!response.ok) throw new Error('Could not check releases')
  const release = await response.json() as { tag_name: string; assets: { name: string }[] }
  if (!newerRelease(current, release.tag_name)) return 'Copyrade is up to date'
  const version = release.tag_name.replace(/^v/, '')
  const name = 'Copyrade-' + version + '.Setup.exe'
  if (!release.assets.some(asset => asset.name === name)) return 'Windows installer not available yet'
  return {
    message: 'Copyrade v' + version + ' is available',
    path: '/releases/download/' + release.tag_name + '/' + name,
  }
}
