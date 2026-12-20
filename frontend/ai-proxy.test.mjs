import { describe, expect, test } from 'bun:test'
import viteConfig from './vite.config.ts'

describe('AI proxy credential isolation', () => {
  test('only forwards business API requests without holding model credentials', () => {
    const { server } = viteConfig
    const proxies = server.proxy
    const expectedKeys = ['/api', '/mcp', '/robots.txt', '/sitemap.xml', '/g/', '/e/', '/p/', '/u/']
    expect(Object.keys(proxies)).toEqual(expectedKeys)
    for (const key of expectedKeys) {
      const proxy = proxies[key]
      expect(proxy.headers).toBeUndefined()
      expect(proxy.target).toBe('http://127.0.0.1:8080')
    }
  })
})
