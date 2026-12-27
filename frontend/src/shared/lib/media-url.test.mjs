import { describe, expect, test } from 'bun:test'
import { isInternalMediaUrl, toMediaOriginalUrl, toMediaPreviewUrl } from './media-url.ts'

describe('media-url', () => {
  const raw = '/api/commands/media/file?assetUuid=11111111-1111-4111-8111-111111111111'

  test('appends preview variant for internal media URLs without touching external URLs', () => {
    expect(isInternalMediaUrl(raw)).toBe(true)
    expect(toMediaPreviewUrl(raw)).toBe(`${raw}&variant=preview`)
    expect(toMediaPreviewUrl(`${raw}&variant=preview`)).toBe(`${raw}&variant=preview`)
    expect(toMediaPreviewUrl('https://example.com/a.png')).toBe('https://example.com/a.png')
    expect(toMediaPreviewUrl('blob:http://localhost/123')).toBe('blob:http://localhost/123')
  })

  test('strips variant parameter when resolving original URL', () => {
    expect(toMediaOriginalUrl(`${raw}&variant=preview`)).toBe(raw)
    expect(toMediaOriginalUrl(`${raw}&variant=original`)).toBe(raw)
    expect(toMediaOriginalUrl(raw)).toBe(raw)
    expect(toMediaOriginalUrl('https://example.com/a.png?variant=preview')).toBe('https://example.com/a.png?variant=preview')
  })
})
