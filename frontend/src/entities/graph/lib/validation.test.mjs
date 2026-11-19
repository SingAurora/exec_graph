import { describe, expect, test } from 'bun:test'
import { validateGraphDescription, validateGraphTitle } from './validation.ts'

describe('graph text validation', () => {
  test('requires a non-empty title and counts trimmed Unicode code points', () => {
    expect(validateGraphTitle('   ')).toBe('请输入图标题')
    expect(validateGraphTitle('a'.repeat(64))).toBeUndefined()
    expect(validateGraphTitle('a'.repeat(65))).toBe('图标题最多 64 个字符')
    expect(validateGraphTitle('  ' + 'a'.repeat(64) + '  ')).toBeUndefined()
  })

  test('allows an empty description but rejects more than 256 code points', () => {
    expect(validateGraphDescription('')).toBeUndefined()
    expect(validateGraphDescription('a'.repeat(256))).toBeUndefined()
    expect(validateGraphDescription('a'.repeat(257))).toBe('图简介最多 256 个字符')
  })
})
