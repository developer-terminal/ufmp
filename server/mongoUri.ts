/**
 * MongoDB connection strings treat `@` as userinfo/host separator.
 * A password like `p@ss` must be percent-encoded (`p%40ss`) or the driver
 * parses the wrong host and authentication fails.
 */
export function sanitizeMongoUri(uri: string): string {
  const raw = String(uri || '').trim()
  const match = raw.match(/^(mongodb(?:\+srv)?:\/\/)([^/?]+)(\/[^?]*)?(\?.*)?$/i)
  if (!match) return raw

  const protocol = match[1]
  const userHost = match[2]
  const pathPart = match[3] || ''
  const query = match[4] || ''
  const at = userHost.lastIndexOf('@')
  if (at < 0) return raw

  const userinfo = userHost.slice(0, at)
  const host = userHost.slice(at + 1)
  const colon = userinfo.indexOf(':')
  if (colon < 0) return raw

  const username = userinfo.slice(0, colon)
  const passwordRaw = userinfo.slice(colon + 1)
  let password = passwordRaw
  try {
    password = decodeURIComponent(passwordRaw)
  } catch {
    password = passwordRaw
  }

  return `${protocol}${encodeURIComponent(username)}:${encodeURIComponent(password)}@${host}${pathPart}${query}`
}

/** Atlas URIs without a path connect to the `test` database. Default this app to `feeflow`. */
export function ensureMongoDatabase(uri: string, fallback = 'feeflow'): string {
  const sanitized = sanitizeMongoUri(uri)
  const match = sanitized.match(/^(mongodb(?:\+srv)?:\/\/[^/?]+)(\/[^?]*)?(\?.*)?$/i)
  if (!match) return sanitized
  const protocolHost = match[1]
  const pathPart = match[2] || ''
  const query = match[3] || ''
  const db = pathPart.replace(/^\//, '').trim()
  if (db) return sanitized
  return `${protocolHost}/${fallback}${query}`
}
