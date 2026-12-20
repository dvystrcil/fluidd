import { mutations } from '../mutations'
import { createState } from '../state'
import type { VscodeThemeConfig } from '../types'

const imported: VscodeThemeConfig = {
  name: 'Example',
  type: 'dark',
  roles: {
    bg: '#101010',
    fg: '#eeeeee',
    muted: '#999999',
    line: '#333333',
    surface2: '#181818',
    chrome: '#181818',
    accent: '#4fc39a',
    on_accent: '#000000',
    link: '#4fc39a',
    hover: '#1d3a30',
    control: '#2c2c2c',
    info: '#2196f3',
    success: '#4caf50',
    warning: '#fb8c00',
    error: '#ff5252'
  },
  editorRules: [{ token: 'comment', foreground: '808080' }],
  editorColors: { 'editor.background': '#101010' },
  restore: { color: '#2196F3', isDark: true }
}

describe('setInitUiSettings: theme.vscode', () => {
  it('defaults to no imported theme', () => {
    expect(createState().uiSettings.theme.vscode).toBeNull()
  })

  it('keeps no imported theme when saved settings predate the field', () => {
    const state = createState()

    mutations.setInitUiSettings(state, {
      theme: {
        color: '#ff0000',
        isDark: false,
        logo: { src: 'logo_fluidd.svg' },
        backgroundLogo: true
      }
    } as never)

    expect(state.uiSettings.theme.vscode).toBeNull()
    expect(state.uiSettings.theme.color).toBe('#ff0000')
  })

  it('restores a saved imported theme', () => {
    const state = createState()

    mutations.setInitUiSettings(state, { theme: { ...state.uiSettings.theme, vscode: imported } })

    expect(state.uiSettings.theme.vscode).toStrictEqual(imported)
  })

  it('restores a removed imported theme as none', () => {
    const state = createState()
    state.uiSettings.theme.vscode = imported

    mutations.setInitUiSettings(state, { theme: { ...state.uiSettings.theme, vscode: null } })

    expect(state.uiSettings.theme.vscode).toBeNull()
  })
})
