import type { VscodeThemeConfig } from '@/store/config/types'
import { vscodeToEditorTheme } from './editor'
import { loadTheme, vscodeToRoles } from './roles'

/**
 * Converts a VS Code colour theme (JSON or JSONC text) into what Fluidd keeps: the
 * theme-guide roles and the Monaco editor theme. The raw theme is not kept, so a change
 * to the roles spec needs a re-import.
 */
export const importVscodeTheme = (src: string): VscodeThemeConfig => {
  const theme = loadTheme(src)
  const { name, type, roles } = vscodeToRoles(theme)
  const { rules, colors } = vscodeToEditorTheme(theme, type)

  return { name, type, roles, editorRules: rules, editorColors: colors }
}
