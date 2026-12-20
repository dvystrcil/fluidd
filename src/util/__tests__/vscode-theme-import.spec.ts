import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { importVscodeTheme } from '../vscode-theme'
import { vscodeToEditorTheme } from '../vscode-theme/editor'
import { loadTheme, vscodeToRoles } from '../vscode-theme/roles'

const fixture = (name: string) =>
  readFileSync(fileURLToPath(new URL(`./fixtures/vscode-theme/${name}`, import.meta.url)), 'utf8')

describe('importVscodeTheme', () => {
  it.each(['full-dark.jsonc', 'sparse-light.json', 'edge-hc-light.jsonc', 'no-colors.json'])(
    'keeps only the result for %s: name, type, roles and the editor theme',
    name => {
      const src = fixture(name)
      const theme = loadTheme(src)
      const { name: themeName, type, roles } = vscodeToRoles(theme)
      const editor = vscodeToEditorTheme(theme, type)

      expect(importVscodeTheme(src)).toStrictEqual({
        name: themeName,
        type,
        roles,
        editorRules: editor.rules,
        editorColors: editor.colors
      })
    }
  )

  it('survives a JSON round trip, as Moonraker stores it', () => {
    const result = importVscodeTheme(fixture('full-dark.jsonc'))

    expect(JSON.parse(JSON.stringify(result))).toStrictEqual(result)
  })

  it('throws on text that is not a theme', () => {
    expect(() => importVscodeTheme('not json')).toThrow()
    expect(() => importVscodeTheme('[1, 2]')).toThrow()
  })
})
