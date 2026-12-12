import { describe, expect, test } from 'bun:test'
import { validateGraphDescription, validateGraphTitle } from './validation.ts'

describe('graph text validation', () => {
  test('requires a non-empty title and counts trimmed Unicode code points', () => {
    expect(validateGraphTitle('   ')).toBe('请输入引文图标题')
    expect(validateGraphTitle('a'.repeat(32))).toBeUndefined()
    expect(validateGraphTitle('a'.repeat(33))).toBe('引文图标题最多 32 个字符')
    expect(validateGraphTitle('  ' + 'a'.repeat(32) + '  ')).toBeUndefined()
  })

  test('allows an empty description but rejects more than 512 code points', () => {
    expect(validateGraphDescription('')).toBeUndefined()
    expect(validateGraphDescription('a'.repeat(512))).toBeUndefined()
    expect(validateGraphDescription('a'.repeat(513))).toBe('引文图简介最多 512 个字符')
  })
})
