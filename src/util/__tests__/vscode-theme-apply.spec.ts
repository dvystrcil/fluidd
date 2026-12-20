import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import type { ThemeConfig, VscodeThemeConfig } from '@/store/config/types'
import { importVscodeTheme } from '../vscode-theme'
import {
  THEME_STYLE_ID,
  VUETIFY_SLOTS,
  runtimeTheme,
  setThemeStyle,
  themeStyle
} from '../vscode-theme/apply'
import { ROLES } from '../vscode-theme/roles'

const fixture = (name: string) =>
  readFileSync(fileURLToPath(new URL(`./fixtures/vscode-theme/${name}`, import.meta.url)), 'utf8')

// An import as saved, with the values to restore on removal
const imported = (src: string): VscodeThemeConfig => ({
  ...importVscodeTheme(src),
  restore: { color: '#2196F3', isDark: true }
})

const fluidd: ThemeConfig = {
  color: '#2196F3',
  isDark: true,
  logo: { src: 'logo_fluidd.svg' },
  backgroundLogo: true,
  vscode: null
}

// Fluidd's own slots (src/plugins/vuetify.ts) plus Vuetify's status presets
const defaults = {
  dark: {
    primary: '#2196F3',
    'primary-offset': '#2E75AE',
    anchor: '#2196F3',
    secondary: '#888888',
    'card-heading': '#333337',
    btncolor: '#4A4A4F',
    drawer: '#28282B',
    appbar: '#1E1E20',
    info: '#2196F3',
    success: '#4CAF50',
    warning: '#FB8C00',
    error: '#FF5252'
  },
  light: {
    primary: '#2196F3',
    'primary-offset': '#2E75AE',
    anchor: '#2196F3',
    secondary: '#BDBDBD',
    'card-heading': '#E9E9E9',
    btncolor: '#E9E9E9',
    drawer: '#F4F4F4',
    appbar: '#FFFFFF',
    info: '#2196F3',
    success: '#4CAF50',
    warning: '#FB8C00',
    error: '#FF5252'
  }
}

describe('VUETIFY_SLOTS', () => {
  it("is theme-guide's table (themeguide/targets/fluidd.py), so both give the same colours", () => {
    expect(VUETIFY_SLOTS).toStrictEqual({
      primary: 'accent',
      anchor: 'link',
      secondary: 'line',
      info: 'info',
      success: 'success',
      warning: 'warning',
      error: 'error',
      'card-heading': 'surface2',
      btncolor: 'control',
      drawer: 'surface2',
      appbar: 'chrome'
    })
  })
})

describe('runtimeTheme', () => {
  it("keeps Fluidd's slots, with the chosen colour, when nothing is imported", () => {
    const out = runtimeTheme({ ...fluidd, color: '#ff0000', isDark: false }, defaults)

    expect(out.dark).toBe(false)
    expect(out.slots).toStrictEqual({
      ...defaults.light,
      primary: '#ff0000',
      'primary-offset': out.slots['primary-offset']
    })
    expect(out.slots['primary-offset']).not.toBe('#ff0000')
  })

  it.each(['full-dark.jsonc', 'sparse-light.json'])(
    'sets every slot from the roles of %s, on the theme of its type',
    name => {
      const vscode = imported(fixture(name))
      const out = runtimeTheme({ ...fluidd, isDark: vscode.type !== 'dark', vscode }, defaults)

      expect(out.dark).toBe(vscode.type === 'dark')
      for (const [slot, role] of Object.entries(VUETIFY_SLOTS)) {
        expect(out.slots[slot], slot).toBe(vscode.roles[role])
      }
      expect(Object.keys(out.slots).sort()).toEqual(Object.keys(defaults[vscode.type]).sort())
    }
  )

  it('leaves the defaults it is given unchanged, so removing the import restores them', () => {
    const before = JSON.parse(JSON.stringify(defaults))
    const vscode = imported(fixture('full-dark.jsonc'))

    runtimeTheme({ ...fluidd, vscode }, defaults).slots.primary = '#000000'

    expect(defaults).toStrictEqual(before)
    expect(runtimeTheme(fluidd, defaults).slots['card-heading']).toBe('#333337')
  })
})

describe('themeStyle', () => {
  it('is empty when nothing is imported', () => {
    expect(themeStyle(null)).toBe('')
  })

  it('colours background, cards and text from the roles, scoped to the theme type', () => {
    const vscode = imported(fixture('full-dark.jsonc'))
    const css = themeStyle(vscode)
    const { bg, fg, hover } = vscode.roles

    expect(css).toContain(`.theme--dark.v-application { color: ${fg}; }`)
    expect(css).toContain(
      `:where(.theme--dark.v-application) .v-main { background-color: ${bg} !important; }`
    )
    expect(css).toContain(
      `:where(.theme--dark).v-card { background-color: ${bg} !important; color: ${fg}; }`
    )
    expect(css).toContain(`background: ${hover} !important;`)
    expect(css).not.toContain('.theme--light')
  })

  // theme-guide's block in custom.css sets these on :root with !important (decision 4,
  // reversed by the owner 2026-12-19: the import wins). html:root is more specific.
  it('redefines every theme-guide variable on html:root, so the import beats its block', () => {
    const vscode = imported(fixture('full-dark.jsonc'))
    const css = themeStyle(vscode)
    const rule = /html:root \{([^}]*)\}/.exec(css)?.[1] ?? ''
    const decl = (name: string) => new RegExp(`${name}: ([^;]+) !important;`).exec(rule)?.[1]

    for (const role of ROLES) {
      expect(decl(`--tg-${role.replace('_', '-')}`)).toBe(vscode.roles[role])
    }
    for (const [slot, role] of Object.entries(VUETIFY_SLOTS)) {
      expect(decl(`--v-${slot}-base`)).toBe(vscode.roles[role])
    }
    const rgb = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)).join(' ')
    expect(decl('--tg-bg-rgb')).toBe(rgb(vscode.roles.bg))
    expect(decl('--tg-chrome-rgb')).toBe(rgb(vscode.roles.chrome))
  })

  it('takes over every variable a theme-guide block sets, and no others', () => {
    const block = fixture('theme-guide-block.css')
    const set = (css: string) => new Set([...css.matchAll(/(--(?:tg|v)-[\w-]+):/g)].map(m => m[1]))
    const knobs = new Set(['--tg-glass-alpha', '--tg-blur', '--tg-radius'])

    const fromBlock = [...set(block)].filter(v => !knobs.has(v)).sort()
    expect([...set(themeStyle(imported(fixture('full-dark.jsonc'))))].sort()).toEqual(fromBlock)
  })

  it('writes only colours the roles module made, so a theme cannot inject CSS', () => {
    const vscode = imported(fixture('hostile.json'))
    const css = themeStyle(vscode)

    for (const m of css.matchAll(/: ([^;{}\s]+)(?: !important)?;/g)) {
      expect(m[1]).toMatch(/^#[0-9a-f]{6}$/)
    }
    for (const m of css.matchAll(/-rgb: ([^;]+) !important;/g)) {
      expect(m[1]).toMatch(/^\d{1,3} \d{1,3} \d{1,3}$/)
    }
    expect(css).not.toMatch(/url\(|@import|<\/style/i)
    expect(css).not.toContain('Hostile')
  })
})

describe('setThemeStyle', () => {
  // The unit tests run in node: a stand-in for the few document calls it makes
  const fakeDocument = () => {
    const nodes: { id: string; textContent: string; remove: () => void }[] = []
    const doc = {
      getElementById: (id: string) => nodes.find(n => n.id === id) ?? null,
      createElement: () => {
        const node = {
          id: '',
          textContent: '',
          remove: () => nodes.splice(nodes.indexOf(node), 1)
        }
        return node
      },
      head: { appendChild: (n: (typeof nodes)[number]) => nodes.push(n) }
    }
    return { doc: doc as unknown as Document, nodes }
  }

  it('adds one style element, replaces its text, and removes it for an empty style', () => {
    const { doc, nodes } = fakeDocument()

    setThemeStyle('a {}', doc)
    setThemeStyle('b {}', doc)
    expect(nodes.map(n => [n.id, n.textContent])).toEqual([[THEME_STYLE_ID, 'b {}']])

    setThemeStyle('', doc)
    expect(nodes).toEqual([])
  })
})
