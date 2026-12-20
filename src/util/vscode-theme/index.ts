import type { ImportedVscodeTheme, ThemeConfig } from '@/store/config/types'
import { vscodeToEditorTheme } from './editor'
import { loadTheme, vscodeToRoles } from './roles'
import type { VscodeTheme } from './roles'

/**
 * Converts a VS Code colour theme (JSON or JSONC text, or a theme already parsed, as a
 * .vsix gives it) into what Fluidd keeps: the theme-guide roles and the Monaco editor
 * theme. The raw theme is not kept, so a change to the roles spec needs a re-import.
 */
export const importVscodeTheme = (src: string | VscodeTheme): ImportedVscodeTheme => {
  const theme = typeof src === 'string' ? loadTheme(src) : src
  const { name, type, roles } = vscodeToRoles(theme)
  const { rules, colors } = vscodeToEditorTheme(theme, type)

  return { name, type, roles, editorRules: rules, editorColors: colors }
}

/**
 * The theme settings to save for an import: the theme, dark mode from its type and the
 * primary colour from its accent. The colour and dark mode from before the first import
 * are kept, so replacing one imported theme with another still restores Fluidd's own.
 */
export const themeWithImport = (
  theme: ThemeConfig,
  imported: ImportedVscodeTheme
): Partial<ThemeConfig> => ({
  vscode: {
    ...imported,
    restore: theme.vscode?.restore ?? { color: theme.color, isDark: theme.isDark }
  },
  color: imported.roles.accent,
  isDark: imported.type === 'dark'
})

/** The theme settings to save to remove the imported theme: the values from before it. */
export const themeWithoutImport = (theme: ThemeConfig): Partial<ThemeConfig> =>
  theme.vscode ? { vscode: null, ...theme.vscode.restore } : {}
