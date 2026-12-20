import type { editor } from 'monaco-editor/editor/editor.api'
import { darkColors, darkRules, lightColors, lightRules } from '@/monaco/editor-themes'
import type { VscodeThemeConfig } from '@/store/config/types'
import { over, parseColor } from './roles'
import type { ThemeType, VscodeTheme } from './roles'

export interface EditorTheme {
  rules: editor.ITokenThemeRule[]
  colors: editor.IColors
}

/**
 * The VS Code (TextMate) scopes to colour each of Fluidd's editor tokens with, tried in
 * order: the first scope the theme colours wins. Fluidd's Monarch tokenizers use their
 * own token names, so the scopes are picked to match what VS Code grammars use for the
 * same thing (ini sections and keys, function calls, parameters, Jinja).
 */
export const EDITOR_SCOPES: Record<string, string[]> = {
  comment: ['comment'],
  'comment.control.save-config': ['keyword.control', 'keyword'],
  'entity.name.section': ['entity.name.section', 'entity.name.tag', 'entity.name.type'],
  'variable.name': ['support.type.property-name', 'variable.other.property', 'variable'],
  delimiter: ['punctuation.separator', 'punctuation'],
  'constant.language': ['constant.language'],
  string: ['string'],
  'string.quote': ['string'],
  tag: ['entity.name.tag'],
  'keyword.command.g': ['entity.name.function', 'support.function'],
  'keyword.command.m': ['entity.name.function', 'support.function'],
  'keyword.command.n': ['comment'],
  'keyword.command': ['support.function', 'entity.name.function'],
  'keyword.macro': ['support.function', 'entity.name.function'],
  'keyword.param.e': ['variable.parameter', 'variable'],
  'keyword.param.i': ['variable.parameter', 'variable'],
  'keyword.param.j': ['variable.parameter', 'variable'],
  'keyword.param.k': ['variable.parameter', 'variable'],
  'keyword.param.x': ['variable.parameter', 'variable'],
  'keyword.param.y': ['variable.parameter', 'variable'],
  'keyword.param.z': ['variable.parameter', 'variable'],
  'keyword.param.f': ['constant.numeric'],
  'keyword.param.p': ['keyword.other', 'keyword'],
  'keyword.param.s': ['keyword.other', 'keyword'],
  'keyword.param.t': ['keyword.other', 'keyword'],
  'keyword.param': ['variable.parameter', 'variable'],
  operator: ['keyword.operator'],
  'delimiter.jinja': ['punctuation.section.embedded', 'keyword.control'],
  'keyword.control.jinja': ['keyword.control', 'keyword'],
  'variable.jinja': ['variable.other', 'variable'],
  'number.jinja': ['constant.numeric']
}

/** The VS Code `colors` keys the editor takes, when they hold a hex colour. */
const EDITOR_COLOR_KEYS = [
  'editor.background',
  'editor.foreground',
  'editor.lineHighlightBackground',
  'editor.selectionBackground',
  'editorCursor.foreground',
  'editorLineNumber.foreground',
  'editorLineNumber.activeForeground'
]

const FONT_STYLE = /^(?:(?:italic|bold|underline|strikethrough)(?: |$))*$/

interface Setting {
  selector: string
  foreground?: string
  fontStyle?: string
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v)

const hexOf = (s: unknown): string | null => {
  const c = parseColor(s)
  if (!c) return null
  const [r, g, b, a] = c
  const hh = (x: number) => x.toString(16).padStart(2, '0')
  return '#' + hh(r) + hh(g) + hh(b) + (a < 1 ? hh(Math.round(a * 255)) : '')
}

/**
 * A rule's selectors. Descendant (`meta.tag string`) and exclusion
 * (`string - string.quoted`) selectors have no Monaco equivalent; they never equal or
 * prefix a token's scope, so `match` passes over them.
 */
const selectorsOf = (scope: unknown): string[] => {
  const parts = Array.isArray(scope)
    ? scope.filter((s): s is string => typeof s === 'string')
    : typeof scope === 'string'
      ? scope.split(',')
      : []
  return parts.map(s => s.trim())
}

const settingsOf = (tokenColors: unknown, background: string): Setting[] => {
  if (!Array.isArray(tokenColors)) return []
  const out: Setting[] = []
  for (const entry of tokenColors) {
    if (!isObject(entry) || !isObject(entry.settings)) continue
    const fg = over(entry.settings.foreground, background)
    const fs = entry.settings.fontStyle
    const fontStyle = typeof fs === 'string' && FONT_STYLE.test(fs.trim()) ? fs.trim() : undefined
    if (!fg && fontStyle === undefined) continue
    for (const selector of selectorsOf(entry.scope)) {
      out.push({ selector, foreground: fg?.slice(1), fontStyle })
    }
  }
  return out
}

/** The most specific setting for a scope; the later of two equally specific ones. */
const match = (settings: Setting[], scope: string): Setting | null => {
  let best: Setting | null = null
  let bestDepth = 0
  for (const s of settings) {
    if (scope !== s.selector && !scope.startsWith(s.selector + '.')) continue
    const depth = s.selector.split('.').length
    if (depth >= bestDepth) {
      best = s
      bestDepth = depth
    }
  }
  return best
}

/**
 * A Monaco theme from a VS Code theme: Fluidd's built-in rules for the theme's type,
 * recoloured from the theme's `tokenColors` where they match, with the editor colours
 * from its `colors`.
 */
export const vscodeToEditorTheme = (t: VscodeTheme, type: ThemeType): EditorTheme => {
  const builtinRules = type === 'dark' ? darkRules : lightRules
  const builtinColors = type === 'dark' ? darkColors : lightColors
  const themeColors = isObject(t.colors) ? t.colors : {}

  const colors: editor.IColors = {}
  for (const key of EDITOR_COLOR_KEYS) {
    const v = hexOf(themeColors[key])
    if (v) colors[key] = v
  }
  if (colors['editor.background']) colors['minimap.background'] = colors['editor.background']

  const background =
    colors['editor.background'] ??
    builtinColors['editor.background'] ??
    (type === 'dark' ? '#1e1e1e' : '#ffffff')
  const settings = settingsOf(t.tokenColors, background)

  const rules = builtinRules.map(builtin => {
    const scopes = EDITOR_SCOPES[builtin.token] ?? []
    for (const scope of scopes) {
      const s = match(settings, scope)
      if (!s) continue
      const ruleOut: editor.ITokenThemeRule = { ...builtin }
      if (s.foreground) ruleOut.foreground = s.foreground
      if (s.fontStyle !== undefined) ruleOut.fontStyle = s.fontStyle
      return ruleOut
    }
    return builtin
  })

  return {
    rules,
    colors: Object.keys(colors).length > 0 ? colors : { ...builtinColors }
  }
}

/** The Monaco theme name an imported VS Code theme is defined under. */
export const IMPORTED_EDITOR_THEME = 'vscode-imported'

/**
 * The Monaco theme for the editor: the imported VS Code theme when there is one, with the
 * data to define it under, else the built-in theme for dark or light (defined in
 * setupMonaco.ts). The imported rules already start from the built-in ones.
 */
export const monacoTheme = (
  vscode: VscodeThemeConfig | null,
  isDark: boolean
): { name: string; data: editor.IStandaloneThemeData | null } => {
  if (!vscode) return { name: isDark ? 'dark-converted' : 'light-converted', data: null }

  return {
    name: IMPORTED_EDITOR_THEME,
    data: {
      base: vscode.type === 'dark' ? 'vs-dark' : 'vs',
      inherit: true,
      rules: vscode.editorRules,
      colors: vscode.editorColors
    }
  }
}
