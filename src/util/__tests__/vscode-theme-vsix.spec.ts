import { listVsixThemes, loadVsixTheme, MAX_MEMBER, VsixError } from '../vscode-theme/vsix'
import { makeZip, pkg } from './zip-fixture'

const two = () =>
  makeZip([
    [
      'extension/package.json',
      pkg([
        { label: 'Ember Night', uiTheme: 'vs-dark', path: './themes/night.json' },
        { label: 'Ember Day', uiTheme: 'vs', path: './themes/day.json' }
      ])
    ],
    [
      'extension/themes/base.json',
      '{ "colors": { "editor.background": "#111111", "editor.foreground": "#eeeeee" },' +
        ' "tokenColors": [{ "scope": "comment", "settings": { "foreground": "#00ff00" } }] }',
      { store: true }
    ],
    [
      'extension/themes/night.json',
      '// night\n{ "name": "Ember Night", "include": "./base.json",' +
        ' "colors": { "editor.background": "#222222", },' +
        ' "tokenColors": [{ "scope": "string", "settings": { "foreground": "#ff0000" } }], }'
    ],
    [
      'extension/themes/day.json',
      '{ "name": "Ember Day", "colors": { "editor.background": "#fafafa" } }'
    ]
  ])

describe('listVsixThemes', () => {
  it('reads contributes.themes', async () => {
    const themes = await listVsixThemes(two())

    expect(themes.map(t => [t.index, t.label, t.uiTheme])).toEqual([
      [0, 'Ember Night', 'vs-dark'],
      [1, 'Ember Day', 'vs']
    ])
  })

  it('refuses an extension with no colour themes', async () => {
    const z = makeZip([['extension/package.json', pkg([])]])

    await expect(listVsixThemes(z)).rejects.toThrow(/no colour themes/)
  })

  it('refuses what is not a zip', async () => {
    await expect(listVsixThemes(new Uint8Array([1, 2, 3]))).rejects.toThrow(VsixError)
    await expect(listVsixThemes(new Uint8Array([1, 2, 3]))).rejects.toThrow(/not a \.vsix/)
  })
})

describe('loadVsixTheme', () => {
  it('merges colours through the include chain; the including file wins', async () => {
    const t = await loadVsixTheme(two(), 0)

    expect(t.name).toBe('Ember Night')
    expect(t.type).toBe('dark')
    expect(t.colors).toEqual({ 'editor.background': '#222222', 'editor.foreground': '#eeeeee' })
  })

  it('puts the included tokenColors first, so the including file wins a tie', async () => {
    const t = await loadVsixTheme(two(), 0)

    expect(t.tokenColors).toEqual([
      { scope: 'comment', settings: { foreground: '#00ff00' } },
      { scope: 'string', settings: { foreground: '#ff0000' } }
    ])
  })

  it('takes the type from uiTheme when the theme file has none', async () => {
    expect((await loadVsixTheme(two(), 1)).type).toBe('light')
  })

  it('ignores tokenColors given as a path to a .tmTheme file', async () => {
    const z = makeZip([
      ['extension/package.json', pkg([{ label: 'x', path: 'a.json' }])],
      ['extension/a.json', '{ "tokenColors": "./a.tmTheme" }']
    ])

    expect((await loadVsixTheme(z, 0)).tokenColors).toEqual([])
  })

  it('refuses a path outside extension/', async () => {
    const z = makeZip([['extension/package.json', pkg([{ label: 'x', path: '../../etc/passwd' }])]])

    await expect(loadVsixTheme(z, 0)).rejects.toThrow(/outside the extension/)
  })

  it('refuses an include loop', async () => {
    const z = makeZip([
      ['extension/package.json', pkg([{ label: 'x', path: 'a.json' }])],
      ['extension/a.json', '{ "include": "b.json" }'],
      ['extension/b.json', '{ "include": "a.json" }']
    ])

    await expect(loadVsixTheme(z, 0)).rejects.toThrow(/loops or is too long/)
  })

  it('refuses an include chain longer than 8 files, even without a loop', async () => {
    const files = Array.from({ length: 9 }, (_, i): [string, string] => [
      `extension/t${i}.json`,
      i < 8 ? `{ "include": "t${i + 1}.json" }` : '{}'
    ])
    const z = makeZip([
      ['extension/package.json', pkg([{ label: 'x', path: 't0.json' }])],
      ...files
    ])
    const ok = makeZip([
      ['extension/package.json', pkg([{ label: 'x', path: 't1.json' }])],
      ...files
    ])

    await expect(loadVsixTheme(z, 0)).rejects.toThrow(/loops or is too long/)
    expect((await loadVsixTheme(ok, 0)).name).toBe('x')
  })

  it('refuses a member that inflates past the cap, even when its header lies', async () => {
    const big = '{ "colors": { "x": "' + 'a'.repeat(MAX_MEMBER + 10) + '" } }'
    const z = makeZip([
      ['extension/package.json', pkg([{ label: 'x', path: 'big.json' }])],
      ['extension/big.json', big, { lieSize: 100 }]
    ])

    await expect(loadVsixTheme(z, 0)).rejects.toThrow(/too large/)
  })

  it('refuses a theme index the extension does not have', async () => {
    await expect(loadVsixTheme(two(), 5)).rejects.toThrow(/no such theme/)
  })
})
