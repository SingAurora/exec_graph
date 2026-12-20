import { afterEach, describe, expect, test } from 'bun:test'
import {
  BACKEND_ORIGIN_STORAGE_KEY,
  normalizeBackendOrigin,
  readCustomBackendOrigin,
  resolveBackendOrigin,
  resolveBackendUrl,
  resolveMcpEndpointUrl,
  writeCustomBackendOrigin,
} from './backend-origin.ts'

function installMemoryStorage() {
  const store = new Map()
  const prev = globalThis.localStorage
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key) => store.get(key) ?? null,
      setItem: (key, value) => { store.set(key, String(value)) },
      removeItem: (key) => { store.delete(key) },
    },
  })
  return () => {
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: prev })
  }
}

describe('backend origin configuration', () => {
  let restoreStorage = null

  afterEach(() => {
    if (restoreStorage) {
      restoreStorage()
      restoreStorage = null
    }
  })

  test('normalizes valid http/https URLs to origin and strips paths', () => {
    expect(normalizeBackendOrigin('')).toBe('')
    expect(normalizeBackendOrigin('   ')).toBe('')
    expect(normalizeBackendOrigin('http://127.0.0.1:8080/')).toBe('http://127.0.0.1:8080')
    expect(normalizeBackendOrigin('https://api.execgraph.example.com/mcp?foo=1')).toBe('https://api.execgraph.example.com')
    expect(() => normalizeBackendOrigin('ftp://example.com')).toThrow()
    expect(() => normalizeBackendOrigin('not-a-url')).toThrow()
  })

  test('derives MCP endpoint and backend URLs from configured origin or same-origin fallback', () => {
    restoreStorage = installMemoryStorage()

    expect(readCustomBackendOrigin()).toBe('')
    expect(resolveBackendOrigin('https://execgraph.example.com')).toBe('https://execgraph.example.com')
    expect(resolveMcpEndpointUrl('https://execgraph.example.com')).toBe('https://execgraph.example.com/mcp')
    expect(resolveBackendUrl('/api/commands/media/file?assetUuid=abc')).toBe('/api/commands/media/file?assetUuid=abc')

    writeCustomBackendOrigin('http://127.0.0.1:8080/api')
    expect(globalThis.localStorage.getItem(BACKEND_ORIGIN_STORAGE_KEY)).toBe('http://127.0.0.1:8080')
    expect(resolveBackendOrigin('http://localhost:5173')).toBe('http://127.0.0.1:8080')
    expect(resolveMcpEndpointUrl('http://localhost:5173')).toBe('http://127.0.0.1:8080/mcp')
    expect(resolveBackendUrl('/api/commands/media/file?assetUuid=abc')).toBe('http://127.0.0.1:8080/api/commands/media/file?assetUuid=abc')
    expect(resolveBackendUrl('/assets/profile-cover.jpg')).toBe('/assets/profile-cover.jpg')
    expect(resolveBackendUrl('https://cdn.example.com/a.png')).toBe('https://cdn.example.com/a.png')
    expect(resolveBackendUrl('blob:http://localhost:5173/123')).toBe('blob:http://localhost:5173/123')

    writeCustomBackendOrigin('')
    expect(readCustomBackendOrigin()).toBe('')
    expect(resolveMcpEndpointUrl('http://localhost:5173')).toBe('http://localhost:5173/mcp')
  })
})
