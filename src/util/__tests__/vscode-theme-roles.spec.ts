import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import {
  BUILTIN,
  contrast,
  loadTheme,
  MIN_CONTRAST,
  stripJsonc,
  vscodeToRoles
} from '../vscode-theme/roles'

// Fixtures and expected values are copied from dvystrcil/theme-guide
// (tests/fixtures, tests/test_roles.py), so both implementations prove the same thing.
// The values are worked by hand from theme-guide's docs/roles.md.
const fixture = (name: string) =>
  loadTheme(
    readFileSync(fileURLToPath(new URL(`./fixtures/vscode-theme/${name}`, import.meta.url)), 'utf8')
  )

// A formatter run once rewrote these fixtures to plain JSON, and every test still passed.
describe('fixtures', () => {
  const raw = (name: string) =>
    readFileSync(fileURLToPath(new URL(`./fixtures/vscode-theme/${name}`, import.meta.url)), 'utf8')

  it('keep the CRLF line endings of the edge fixture', () => {
    expect(raw('edge-hc-light.jsonc')).toContain('\r\n')
  })

  it.each(['full-dark.jsonc', 'edge-hc-light.jsonc'])(
    'keep the comments and trailing commas of %s',
    name => {
      const src = raw(name)

      expect(src).toMatch(/^\s*\/\//m)
      expect(src).toMatch(/,\s*[}\]]/)
    }
  )
})

describe('stripJsonc', () => {
  it('removes comments and trailing commas', () => {
    expect(JSON.parse(stripJsonc('{ // c\n "a": [1, 2, ], /* b */ }'))).toEqual({ a: [1, 2] })
  })

  it('keeps a // inside a string', () => {
    expect(fixture('full-dark.jsonc').colors).toMatchObject({
      note: 'a // inside a string is not a comment'
    })
  })
})

describe('loadTheme', () => {
  it.each(['[]', 'null', '"x"'])('refuses %s, which is not a JSON object', src => {
    expect(() => loadTheme(src)).toThrow()
  })
})

describe('vscodeToRoles', () => {
  it('maps every role of a full dark theme', () => {
    const r = vscodeToRoles(fixture('full-dark.jsonc'))

    expect(r.name).toBe('Fixture Full Dark')
    expect(r.type).toBe('dark')
    expect(r.roles).toEqual({
      bg: '#202020',
      fg: '#e0e0e0',
      muted: '#a0a0a0',
      line: '#404040',
      surface2: '#181818',
      chrome: '#101010',
      accent: '#e0a040',
      on_accent: '#101010',
      link: '#60a0e0',
      hover: '#504028', // #e0a04040 flattened over #202020
      control: '#3c3c3c', // #ffffff20 flattened over #202020
      info: '#6090f0',
      success: '#60c060',
      warning: '#e0c040',
      error: '#f06060'
    })
  })

  it('derives the missing roles of a sparse light theme', () => {
    const r = vscodeToRoles(fixture('sparse-light.json'))

    expect(r.type).toBe('light')
    expect(r.roles.muted).toBe('#4d4d4d') // mix(fg, bg, 0.3)
    expect(r.roles.line).toBe('#cccccc') // mix(fg, bg, 0.8)
    expect(r.roles.surface2).toBe('#f2f2f2') // mix(bg, fg, 0.05)
    expect(r.roles.chrome).toBe('#f2f2f2') // = surface2
    expect(r.roles.accent).toBe(BUILTIN.light.accent)
    expect(r.roles.on_accent).toBe('#ffffff') // best contrast on #0b6e4f
    expect(r.roles.link).toBe(r.roles.accent)
    expect(r.roles.hover).toBe('#cee2dc') // mix(bg, accent, 0.2)
    expect(r.roles.control).toBe('#d9d9d9') // mix(bg, fg, 0.15)
    expect(r.roles.error).toBe(BUILTIN.light.error)
  })

  it('infers the type from the background and skips an accent below 3:1', () => {
    const r = vscodeToRoles(fixture('low-contrast-accent.json'))

    expect(r.type).toBe('dark')
    expect(r.roles.accent).toBe('#40c0a0') // focusBorder, not #252525
    expect(r.roles.on_accent).toBe('#000000')
    expect(r.roles.link).toBe('#40c0a0')
  })

  // The declared type wins over the background, so each case uses a background that
  // points the other way.
  it.each([
    ['hc-light', '#000000', 'light'],
    ['light', '#000000', 'light'],
    ['hc-black', '#ffffff', 'dark'],
    ['hc', '#ffffff', 'dark'],
    ['dark', '#ffffff', 'dark'],
    [undefined, '#ffffff', 'light'],
    [undefined, '#000000', 'dark'],
    [undefined, '#999999', 'light'], // luminance 0.6
    [undefined, '#666666', 'dark'] // luminance 0.4
  ])('reads type %s with background %s as %s', (type, background, expected) => {
    expect(vscodeToRoles({ type, colors: { 'editor.background': background } }).type).toBe(expected)
  })

  it('falls back to the built-in roles for non-hex values', () => {
    const r = vscodeToRoles(fixture('hostile.json')).roles
    const d = BUILTIN.dark

    expect([r.bg, r.fg, r.accent]).toEqual([d.bg, d.fg, d.accent])
  })

  it('keeps the theme name safe for CSS and HTML', () => {
    const { name } = vscodeToRoles(fixture('hostile.json'))

    expect(name).not.toContain('*/')
    expect(name).not.toContain('<')
  })

  // Output of theme-guide web/roles.js (parity-tested against the Python spec) at 4fbbd7a.
  it('matches the reference for an hc-light theme with short hex, CRLF and padding', () => {
    const r = vscodeToRoles(fixture('edge-hc-light.jsonc'))

    expect(r.type).toBe('light')
    expect(r.roles).toEqual({
      bg: '#ffffff',
      fg: '#112233',
      muted: '#586470',
      line: '#cfd3d6',
      surface2: '#f3f4f5',
      chrome: '#f3f4f5',
      accent: '#c0392b',
      on_accent: '#ffffff',
      link: '#c0392b',
      hover: '#efefef',
      control: '#dbdee0',
      info: '#1989e9',
      success: '#186a02',
      warning: '#c27400',
      error: '#bb0000'
    })
  })

  it('gives the built-in dark roles to a theme with no colours', () => {
    const r = vscodeToRoles(fixture('no-colors.json'))

    expect(r.type).toBe('dark')
    expect(r.roles.bg).toBe(BUILTIN.dark.bg)
    expect(r.roles.surface2).toBe('#21211f')
    expect(r.roles.hover).toBe('#21392f')
    expect(r.roles).toMatchObject({
      info: '#3c89e5',
      success: '#00c894',
      warning: '#ff950b',
      error: '#f44933'
    })
  })

  it('gives the built-in light status colours to a light theme without any', () => {
    expect(vscodeToRoles(fixture('sparse-light.json')).roles).toMatchObject({
      info: '#1989e9',
      success: '#186a02',
      warning: '#c27400',
      error: '#ce0b45'
    })
  })

  // WCAG 2.2 SC 1.4.11, non-text contrast
  it.each(['dark', 'light'] as const)('has %s status colours that reach 3:1 on bg', type => {
    const { bg, info, success, warning, error } = BUILTIN[type]

    for (const color of [info, success, warning, error]) {
      expect(contrast(color, bg)).toBeGreaterThanOrEqual(MIN_CONTRAST)
    }
  })

  it.each([
    'full-dark.jsonc',
    'sparse-light.json',
    'low-contrast-accent.json',
    'hostile.json',
    'edge-hc-light.jsonc',
    'no-colors.json'
  ])('writes every role of %s as plain #rrggbb', name => {
    for (const v of Object.values(vscodeToRoles(fixture(name)).roles)) {
      expect(v).toMatch(/^#[0-9a-f]{6}$/)
    }
  })
})
