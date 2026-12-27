const INTERNAL_MEDIA_PREFIX = '/api/commands/media/file?'

/** Checks whether a URL points to the platform's internal media file endpoint. */
export function isInternalMediaUrl(url?: string): url is string {
  return Boolean(url && url.startsWith(INTERNAL_MEDIA_PREFIX))
}

/** Appends `variant=preview` for internal media URLs when no variant is explicitly specified. */
export function toMediaPreviewUrl(url: string): string {
  if (!isInternalMediaUrl(url)) return url
  const [path, query = ''] = url.split('?', 2)
  const params = new URLSearchParams(query)
  if (!params.has('variant')) {
    params.set('variant', 'preview')
  }
  return `${path}?${params.toString()}`
}

/** Strips any `variant` query parameter so internal media URLs resolve to the original asset. */
export function toMediaOriginalUrl(url: string): string {
  if (!isInternalMediaUrl(url)) return url
  const [path, query = ''] = url.split('?', 2)
  const params = new URLSearchParams(query)
  params.delete('variant')
  const qs = params.toString()
  return qs ? `${path}?${qs}` : path
}
