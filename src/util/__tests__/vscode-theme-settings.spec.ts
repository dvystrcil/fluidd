import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createState } from '@/store/config/state'
import type { ThemeConfig } from '@/store/config/types'
import { importVscodeTheme, themeWithImport, themeWithoutImport } from '../vscode-theme'
import { loadTheme } from '../vscode-theme/roles'

const fixture = (name: string) =>
  readFileSync(fileURLToPath(new URL(`./fixtures/vscode-theme/${name}`, import.meta.url)), 'utf8')

const fluidd = (): ThemeConfig => ({ ...createState().uiSettings.theme, color: '#ff0000' })

describe('importVscodeTheme', () => {
  it('takes a parsed theme as well as its text, as a .vsix gives it', () => {
    const src = fixture('full-dark.jsonc')

    expect(importVscodeTheme(loadTheme(src))).toStrictEqual(importVscodeTheme(src))
  })
})

describe('themeWithImport', () => {
  it('sets the imported theme, dark mode from its type and the colour from its accent', () => {
    const theme = fluidd()
    const imported = importVscodeTheme(fixture('sparse-light.json'))

    expect(themeWithImport(theme, imported)).toStrictEqual({
      vscode: { ...imported, restore: { color: '#ff0000', isDark: true } },
      color: imported.roles.accent,
      isDark: false
    })
  })

  it('keeps the values from before the first import when another theme replaces it', () => {
    const first = {
      ...fluidd(),
      ...themeWithImport(fluidd(), importVscodeTheme(fixture('sparse-light.json')))
    }
    const second = importVscodeTheme(fixture('full-dark.jsonc'))

    expect(themeWithImport(first, second).vscode?.restore).toStrictEqual({
      color: '#ff0000',
      isDark: true
    })
  })
})

describe('themeWithoutImport', () => {
  it('removes the imported theme and restores the values from before it', () => {
    const theme = fluidd()
    const withTheme = {
      ...theme,
      ...themeWithImport(theme, importVscodeTheme(fixture('sparse-light.json')))
    }

    expect(themeWithoutImport(withTheme)).toStrictEqual({
      vscode: null,
      color: '#ff0000',
      isDark: true
    })
  })

  it('changes nothing with no imported theme', () => {
    expect(themeWithoutImport(fluidd())).toStrictEqual({})
  })
})
