// Windows version resources use four unsigned 16-bit fields. Reserve the
// highest revision for stable builds so every RC sorts before its release.
export function windowsVersion(version: string) {
  const match = /^(0|[1-9]\d{0,4})\.(0|[1-9]\d{0,4})\.(0|[1-9]\d{0,4})(?:-rc\.([1-9]\d{0,4}))?$/.exec(version)
  if (!match) throw new Error('Invalid release version')
  const fields = match.slice(1, 4).map(Number)
  const revision = match[4] ? Number(match[4]) : 65535
  if (fields.some(field => field > 65535) || (match[4] && revision >= 65535)) {
    throw new Error('Invalid release version')
  }
  return [...fields, revision]
}
