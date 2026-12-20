import { readFileSync, readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { ThemeConfig, VscodeThemeConfig } from '@/store/config/types'
import { importVscodeTheme } from '../vscode-theme'
import { chartColors } from '../vscode-theme/charts'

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

describe('chartColors', () => {
  it("keeps Fluidd's dark chart colours when nothing is imported", () => {
    expect(chartColors(fluidd)).toStrictEqual({
      font: 'rgba(255,255,255,0.65)',
      line: '#ffffff',
      grid: 'rgba(255,255,255,0.25)',
      tooltipBackground: 'rgba(15,15,15,0.75)',
      tooltipBorder: 'rgba(0,0,0,0.85)',
      labelBackground: 'rgba(10,10,10,0.90)'
    })
  })

  it("keeps Fluidd's light chart colours when nothing is imported", () => {
    expect(chartColors({ ...fluidd, isDark: false })).toStrictEqual({
      font: 'rgba(0,0,0,0.45)',
      line: '#000000',
      grid: 'rgba(0,0,0,0.15)',
      tooltipBackground: 'rgba(255,255,255,0.75)',
      tooltipBorder: 'rgba(255,255,255,0.85)',
      labelBackground: 'rgba(255,255,255,0.90)'
    })
  })

  it.each(['full-dark.jsonc', 'sparse-light.json', 'edge-hc-light.jsonc', 'no-colors.json'])(
    'takes every colour from the roles of %s, not from dark/light',
    name => {
      const vscode = imported(fixture(name))
      const { roles } = vscode
      // isDark set the other way: the imported theme, not the flag, decides
      const out = chartColors({ ...fluidd, isDark: vscode.type !== 'dark', vscode })

      expect(out).toStrictEqual({
        font: roles.muted,
        line: roles.fg,
        grid: roles.line,
        tooltipBackground: expect.stringMatching(/^rgba\(\d+, \d+, \d+, 0\.9\)$/),
        tooltipBorder: roles.line,
        labelBackground: out.tooltipBackground
      })
      // the tooltip is the surface2 role, a little see-through
      const [r, g, b] = out.tooltipBackground.match(/\d+/g)!.map(Number)
      const hex = '#' + [r, g, b].map(n => n.toString(16).padStart(2, '0')).join('')
      expect(hex).toBe(roles.surface2)
    }
  )

  it('holds only colours the roles module wrote, for a hostile theme', () => {
    const vscode = imported(fixture('hostile.json'))
    const out = chartColors({ ...fluidd, vscode })

    for (const v of Object.values(out)) {
      expect(v).toMatch(/^(#[0-9a-f]{6}|rgba\(\d+, \d+, \d+, 0\.9\))$/)
    }
  })
})

describe('chart colour sources', () => {
  // Every chart takes its grid, label, line and tooltip colours from charts/getChartColors,
  // so an imported theme reaches all of them. A copied dark/light block would not.
  const src = fileURLToPath(new URL('../../', import.meta.url))
  const own = fileURLToPath(new URL('../vscode-theme/charts.ts', import.meta.url))
  const builtin = /rgba\((?:255,255,255,0\.65|0,0,0,0\.45|15,15,15,0\.75|10,10,10,0\.90)\)/

  const files = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap(e => {
      const p = join(dir, e.name)
      if (e.isDirectory()) return e.name === '__tests__' ? [] : files(p)
      return /\.(?:ts|vue)$/.test(e.name) ? [p] : []
    })

  it("has Fluidd's built-in chart colours only in chartColors", () => {
    const all = files(src)
    expect(all.length).toBeGreaterThan(100)
    expect(all).toContain(own)

    const copies = all.filter(f => f !== own && builtin.test(readFileSync(f, 'utf8')))
    expect(copies.map(f => relative(src, f))).toEqual([])
  })
})
