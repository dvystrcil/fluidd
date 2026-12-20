import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import type { editor } from 'monaco-editor/editor/editor.api'
import { darkColors, darkRules, lightRules } from '@/monaco/editor-themes'
import * as gcode from '@/monaco/language/gcode.monarch'
import * as klipper from '@/monaco/language/klipper-config.monarch'
import log from '@/monaco/language/log.monarch'
import * as moonraker from '@/monaco/language/moonraker-config.monarch'
import type { VscodeThemeConfig } from '@/store/config/types'
import {
  EDITOR_SCOPES,
  IMPORTED_EDITOR_THEME,
  monacoTheme,
  vscodeToEditorTheme
} from '../vscode-theme/editor'

const rule = (rules: editor.ITokenThemeRule[], token: string) => rules.find(r => r.token === token)

const withTokens = (tokenColors: unknown, colors: Record<string, string> = {}) => ({
  type: 'dark',
  colors: { 'editor.background': '#000000', ...colors },
  tokenColors
})

// Every token type a Monarch tokenizer can emit: rule actions, groups and `cases`
const emittedTokens = (): string[] => {
  const out = new Set<string>()
  const walk = (action: unknown): void => {
    if (typeof action === 'string') out.add(action)
    else if (Array.isArray(action)) action.forEach(walk)
    else if (action !== null && typeof action === 'object') {
      if ('token' in action) walk(action.token)
      if ('cases' in action && action.cases !== null && typeof action.cases === 'object') {
        Object.values(action.cases).forEach(walk)
      }
    }
  }
  for (const lang of [gcode.language, klipper.language, moonraker.language, log]) {
    for (const rules of Object.values(lang.tokenizer)) {
      for (const rule of rules) if (Array.isArray(rule)) walk(rule[1])
    }
  }
  return [...out].sort()
}

// Monaco matches a theme rule to a token by dot-separated prefix
const covers = (key: string, token: string) => token === key || token.startsWith(key + '.')

describe('EDITOR_SCOPES', () => {
  it('has VS Code scopes for every token the built-in themes colour', () => {
    const tokens = [...new Set([...darkRules, ...lightRules].map(r => r.token))]

    expect(tokens.filter(t => !(t in EDITOR_SCOPES))).toEqual([])
  })

  it('covers every token the tokenizers emit, so an import can colour it', () => {
    // `$1` is filled in at runtime; whitespace, invalid text and actions need no colour
    const tokens = emittedTokens()
      .map(t => t.replace(/\.\$\d+$/, ''))
      .filter(t => !['', 'white', 'invalid'].includes(t) && !t.startsWith('@'))

    expect(tokens.filter(t => !Object.keys(EDITOR_SCOPES).some(k => covers(k, t)))).toEqual([])
  })
})

describe('vscodeToEditorTheme', () => {
  it('gives the built-in rules to a theme with no tokenColors', () => {
    expect(vscodeToEditorTheme({ type: 'dark' }, 'dark').rules).toEqual(darkRules)
    expect(vscodeToEditorTheme({ type: 'light' }, 'light').rules).toEqual(lightRules)
  })

  it.each([null, 'comment', {}, [null, 7, 'x', { scope: 'comment' }, { settings: 'x' }]])(
    'ignores tokenColors it cannot read: %j',
    tokenColors => {
      expect(vscodeToEditorTheme(withTokens(tokenColors), 'dark').rules).toEqual(darkRules)
    }
  )

  it('takes the colour and keeps the built-in font style when the theme sets none', () => {
    const { rules } = vscodeToEditorTheme(
      withTokens([{ scope: 'comment', settings: { foreground: '#FF0000' } }]),
      'dark'
    )

    expect(rule(rules, 'comment')).toEqual({
      token: 'comment',
      foreground: 'ff0000',
      fontStyle: 'italic'
    })
  })

  it('takes the font style the theme sets, including none', () => {
    const { rules } = vscodeToEditorTheme(
      withTokens([
        { scope: 'comment', settings: { fontStyle: '' } },
        { scope: 'string', settings: { fontStyle: 'bold underline' } }
      ]),
      'dark'
    )

    expect(rule(rules, 'comment')).toMatchObject({ foreground: '6a9955', fontStyle: '' })
    expect(rule(rules, 'string')).toMatchObject({ fontStyle: 'bold underline' })
  })

  it('reads scopes given as a comma list or an array', () => {
    const { rules } = vscodeToEditorTheme(
      withTokens([
        { scope: 'comment, string', settings: { foreground: '#111111' } },
        { scope: ['constant.language', 'invalid'], settings: { foreground: '#222222' } }
      ]),
      'dark'
    )

    expect(rule(rules, 'comment')?.foreground).toBe('111111')
    expect(rule(rules, 'string')?.foreground).toBe('111111')
    expect(rule(rules, 'constant.language')?.foreground).toBe('222222')
  })

  it('picks the most specific selector, and the later of two equal ones', () => {
    const { rules } = vscodeToEditorTheme(
      withTokens([
        { scope: 'keyword.control', settings: { foreground: '#222222' } },
        { scope: 'keyword', settings: { foreground: '#111111' } },
        { scope: 'keyword.operator', settings: { foreground: '#333333' } },
        { scope: 'keyword.operator', settings: { foreground: '#444444' } }
      ]),
      'dark'
    )

    expect(rule(rules, 'keyword.control.jinja')?.foreground).toBe('222222')
    expect(rule(rules, 'operator')?.foreground).toBe('444444')
  })

  it('does not let a selector match a scope that only starts with the same letters', () => {
    const { rules } = vscodeToEditorTheme(
      withTokens([{ scope: 'str', settings: { foreground: '#111111' } }]),
      'dark'
    )

    expect(rule(rules, 'string')).toEqual(rule(darkRules, 'string'))
  })

  it('tries the scopes of a token in order', () => {
    const both = vscodeToEditorTheme(
      withTokens([
        { scope: 'variable', settings: { foreground: '#444444' } },
        { scope: 'support.type.property-name', settings: { foreground: '#333333' } }
      ]),
      'dark'
    )
    const onlyLast = vscodeToEditorTheme(
      withTokens([{ scope: 'variable', settings: { foreground: '#444444' } }]),
      'dark'
    )

    expect(EDITOR_SCOPES['variable.name'][0]).toBe('support.type.property-name')
    expect(rule(both.rules, 'variable.name')?.foreground).toBe('333333')
    expect(rule(onlyLast.rules, 'variable.name')?.foreground).toBe('444444')
  })

  it('adds a rule for a token with no built-in rule when the theme colours it', () => {
    const { rules } = vscodeToEditorTheme(
      withTokens([
        { scope: 'entity.name.section', settings: { foreground: '#ffff00', fontStyle: 'bold' } },
        { scope: 'support.type.property-name', settings: { foreground: '#00ffff' } },
        { scope: 'comment', settings: { foreground: '#ff00ff' } }
      ]),
      'dark'
    )
    const tokens = rules.map(r => r.token)

    expect(new Set(tokens).size).toBe(tokens.length)

    expect(rule(rules, 'type.identifier')).toEqual({
      token: 'type.identifier',
      foreground: 'ffff00',
      fontStyle: 'bold'
    })
    expect(rule(rules, 'keyword')).toEqual({ token: 'keyword', foreground: '00ffff' })
    expect(rule(rules, 'separator')).toBeUndefined()
    expect(rules.slice(0, darkRules.length).map(r => r.token)).toEqual(darkRules.map(r => r.token))
  })

  it('keeps the built-in rule of a token the theme does not colour', () => {
    const { rules } = vscodeToEditorTheme(
      withTokens([{ scope: 'comment', settings: { foreground: '#ff0000' } }]),
      'dark'
    )

    expect(rule(rules, 'string')).toEqual(rule(darkRules, 'string'))
  })

  it.each(['meta.tag string', 'string - string.quoted', 'source.css string', 'text.html string'])(
    'ignores the selector %s, which Monaco cannot express',
    scope => {
      const { rules } = vscodeToEditorTheme(
        withTokens([{ scope, settings: { foreground: '#ff0000' } }]),
        'dark'
      )

      expect(rule(rules, 'string')).toEqual(rule(darkRules, 'string'))
    }
  )

  it('ignores a rule with no scope', () => {
    const { rules } = vscodeToEditorTheme(
      withTokens([{ settings: { foreground: '#ff0000', background: '#00ff00' } }]),
      'dark'
    )

    expect(rules).toEqual(darkRules)
  })

  it('flattens a translucent colour over the editor background', () => {
    const { rules } = vscodeToEditorTheme(
      withTokens([{ scope: 'comment', settings: { foreground: '#ff000080' } }]),
      'dark'
    )

    expect(rule(rules, 'comment')?.foreground).toBe('800000')
  })

  it.each(['red', '#ff000', '#ff0000; } body { x', 'url(x)', 12])(
    'ignores the foreground %j, which is not a hex colour',
    foreground => {
      const { rules } = vscodeToEditorTheme(
        withTokens([{ scope: 'comment', settings: { foreground } }]),
        'dark'
      )

      expect(rule(rules, 'comment')).toEqual(rule(darkRules, 'comment'))
    }
  )

  it.each(['italic; color: red', 'blink', 12])('ignores the font style %j', fontStyle => {
    const { rules } = vscodeToEditorTheme(
      withTokens([{ scope: 'comment', settings: { fontStyle } }]),
      'dark'
    )

    expect(rule(rules, 'comment')).toEqual(rule(darkRules, 'comment'))
  })

  it('takes the editor colours it knows, as lowercase hex, and drops the rest', () => {
    const { colors } = vscodeToEditorTheme(
      withTokens([], {
        'editor.background': '#1E1E1E',
        'editor.foreground': '#ddd',
        'editor.selectionBackground': '#264f7880',
        'editorCursor.foreground': 'red',
        'sideBar.background': '#000000'
      }),
      'dark'
    )

    expect(colors).toEqual({
      'editor.background': '#1e1e1e',
      'editor.foreground': '#dddddd',
      'editor.selectionBackground': '#264f7880',
      'minimap.background': '#1e1e1e'
    })
  })

  it('keeps the built-in editor colours when the theme sets none', () => {
    expect(vscodeToEditorTheme({ type: 'dark' }, 'dark').colors).toEqual(darkColors)
  })
})

describe('monacoTheme', () => {
  const imported = {
    name: 'Test',
    type: 'light' as const,
    roles: {} as VscodeThemeConfig['roles'],
    editorRules: [{ token: 'comment', foreground: 'ff0000' }],
    editorColors: { 'editor.background': '#fafafa' },
    restore: { color: '#2196F3', isDark: true }
  }

  it.each([
    [true, 'dark-converted'],
    [false, 'light-converted']
  ])('picks the built-in theme with no import (dark: %s)', (isDark, name) => {
    expect(monacoTheme(null, isDark)).toEqual({ name, data: null })
  })

  it('defines a theme from the imported rules and colours, on the base of its type', () => {
    expect(monacoTheme(imported, true)).toEqual({
      name: IMPORTED_EDITOR_THEME,
      data: {
        base: 'vs',
        inherit: true,
        rules: imported.editorRules,
        colors: imported.editorColors
      }
    })
    expect(monacoTheme({ ...imported, type: 'dark' }, false).data?.base).toBe('vs-dark')
  })

  it('is what FileEditor sets, with no theme names of its own', () => {
    const src = readFileSync(
      fileURLToPath(new URL('../../components/widgets/filesystem/FileEditor.vue', import.meta.url)),
      'utf8'
    )

    expect(src).toContain('monacoTheme(')
    expect(src).not.toMatch(/['"](?:dark|light)-converted['"]/)
  })
})
