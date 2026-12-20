import type { editor } from 'monaco-editor/editor/editor.api'

// Fluidd's built-in editor themes. A theme imported from VS Code starts from these
// rules (see util/vscode-theme/editor.ts), so every token keeps a colour.

export const lightRules: editor.ITokenThemeRule[] = [
  { token: 'comment.control.save-config', foreground: '7b2fbe', fontStyle: 'italic' },
  { token: 'entity.name.section', foreground: '267f99', fontStyle: 'bold' },
  { token: 'variable.name', foreground: '0070c1' },
  { token: 'delimiter', foreground: '666666' },
  { token: 'constant.language', foreground: '0000ff' },
  { token: 'string', foreground: 'a31515' },
  { token: 'comment', foreground: '008000', fontStyle: 'italic' },
  { token: 'tag', foreground: '767676' },
  { token: 'keyword.command.g', foreground: '267f99', fontStyle: 'bold' },
  { token: 'keyword.command.m', foreground: '267f99', fontStyle: 'bold' },
  { token: 'keyword.command.n', foreground: '767676' },
  { token: 'keyword.command', foreground: '0070c1', fontStyle: 'bold' },
  { token: 'keyword.macro', foreground: '0070c1', fontStyle: 'bold' },
  { token: 'keyword.param.e', foreground: '267f99' },
  { token: 'keyword.param.i', foreground: '267f99' },
  { token: 'keyword.param.j', foreground: '267f99' },
  { token: 'keyword.param.k', foreground: '267f99' },
  { token: 'keyword.param.x', foreground: '267f99' },
  { token: 'keyword.param.y', foreground: '267f99' },
  { token: 'keyword.param.z', foreground: '267f99' },
  { token: 'keyword.param.f', foreground: 'a31515' },
  { token: 'keyword.param.p', foreground: '7b2fbe' },
  { token: 'keyword.param.s', foreground: '7b2fbe' },
  { token: 'keyword.param.t', foreground: '7b2fbe' },
  { token: 'keyword.param', foreground: '0070c1' },
  { token: 'operator', foreground: '767676' },
  { token: 'string.quote', foreground: 'a31515' },
  { token: 'delimiter.jinja', foreground: 'af00db' },
  { token: 'keyword.control.jinja', foreground: 'af00db' },
  { token: 'variable.jinja', foreground: '001080' },
  { token: 'number.jinja', foreground: '098658' }
]

export const lightColors: editor.IColors = {}

export const darkRules: editor.ITokenThemeRule[] = [
  { token: 'comment.control.save-config', foreground: 'c586c0', fontStyle: 'italic' },
  { token: 'entity.name.section', foreground: '4ec9b0', fontStyle: 'bold' },
  { token: 'variable.name', foreground: '9cdcfe' },
  { token: 'delimiter', foreground: '808080' },
  { token: 'constant.language', foreground: '569cd6' },
  { token: 'string', foreground: 'ce9178' },
  { token: 'comment', foreground: '6a9955', fontStyle: 'italic' },
  { token: 'tag', foreground: '808080' },
  { token: 'keyword.command.g', foreground: '4ec9b0', fontStyle: 'bold' },
  { token: 'keyword.command.m', foreground: '4ec9b0', fontStyle: 'bold' },
  { token: 'keyword.command.n', foreground: '808080' },
  { token: 'keyword.command', foreground: '9cdcfe', fontStyle: 'bold' },
  { token: 'keyword.macro', foreground: '9cdcfe', fontStyle: 'bold' },
  { token: 'keyword.param.e', foreground: '4ec9b0' },
  { token: 'keyword.param.i', foreground: '4ec9b0' },
  { token: 'keyword.param.j', foreground: '4ec9b0' },
  { token: 'keyword.param.k', foreground: '4ec9b0' },
  { token: 'keyword.param.x', foreground: '4ec9b0' },
  { token: 'keyword.param.y', foreground: '4ec9b0' },
  { token: 'keyword.param.z', foreground: '4ec9b0' },
  { token: 'keyword.param.f', foreground: 'ce9178' },
  { token: 'keyword.param.p', foreground: 'c586c0' },
  { token: 'keyword.param.s', foreground: 'c586c0' },
  { token: 'keyword.param.t', foreground: 'c586c0' },
  { token: 'keyword.param', foreground: '9cdcfe' },
  { token: 'operator', foreground: 'd4d4d4' },
  { token: 'string.quote', foreground: 'ce9178' },
  { token: 'delimiter.jinja', foreground: 'c586c0' },
  { token: 'keyword.control.jinja', foreground: 'c586c0' },
  { token: 'variable.jinja', foreground: '9cdcfe' },
  { token: 'number.jinja', foreground: 'b5cea8' }
]

export const darkColors: editor.IColors = {
  'editor.background': '#28282b',
  'editor.lineHighlightBackground': '#3a3a3e',
  'minimap.background': '#28282b'
}
