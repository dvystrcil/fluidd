import { TinyColor } from '@ctrl/tinycolor'
import type { ThemeConfig, VscodeThemeConfig } from '@/store/config/types'
import { ROLES } from './roles'
import type { Role, ThemeType } from './roles'

/** Vuetify theme slot -> theme-guide role. theme-guide's table (themeguide/targets/fluidd.py). */
export const VUETIFY_SLOTS: Record<string, Role> = {
  primary: 'accent',
  anchor: 'link',
  secondary: 'line',
  info: 'info',
  success: 'success',
  warning: 'warning',
  error: 'error',
  'card-heading': 'surface2',
  btncolor: 'control',
  drawer: 'surface2',
  appbar: 'chrome'
}

export type ThemeSlots = Record<string, string>

export const primaryOffset = (color: string) =>
  new TinyColor(color).desaturate(5).darken(10).toHexString()

/**
 * The Vuetify dark flag and the slots of the current Vuetify theme: Fluidd's own
 * (`defaults`, a snapshot taken before any import) with the chosen primary colour, or,
 * when a VS Code theme is imported, every slot from its roles.
 */
export const runtimeTheme = (
  theme: ThemeConfig,
  defaults: Record<ThemeType, ThemeSlots>
): { dark: boolean; slots: ThemeSlots } => {
  const vscode = theme.vscode
  const type: ThemeType = vscode ? vscode.type : theme.isDark ? 'dark' : 'light'
  const slots: ThemeSlots = { ...defaults[type] }

  if (vscode) {
    for (const [slot, role] of Object.entries(VUETIFY_SLOTS)) slots[slot] = vscode.roles[role]
  } else {
    slots.primary = theme.color
  }
  slots['primary-offset'] = primaryOffset(slots.primary)

  return { dark: type === 'dark', slots }
}

/**
 * CSS for what Vuetify 2 has no theme slots for: background, card surface, text and row
 * hover. Theme-guide's colour rules, without its glass. Every value is a colour the roles
 * module wrote, never text from the theme.
 */
export const themeStyle = (vscode: VscodeThemeConfig | null): string => {
  if (!vscode) return ''
  const { bg, fg, hover } = vscode.roles
  const scope = `.theme--${vscode.type}`

  return [
    themeGuideVariables(vscode.roles),
    `${scope}.v-application { color: ${fg}; }`,
    // :where() makes these less specific than theme-guide's glass rules, so the block's glass
    // wins whichever stylesheet loads last; !important still beats Vuetify's own colours
    `:where(${scope}.v-application) .v-main { background-color: ${bg} !important; }`,
    `:where(${scope}).v-card { background-color: ${bg} !important; color: ${fg}; }`,
    `${scope}.v-data-table > .v-data-table__wrapper > table > tbody > tr:hover:not(.v-data-table__expanded__content) { background: ${hover} !important; }`
  ].join('\n')
}

const rgb = (hex: string) => {
  const { r, g, b } = new TinyColor(hex).toRgb()
  return `${r} ${g} ${b}`
}

/**
 * theme-guide's block in .fluidd-theme/custom.css sets its colours as variables on :root,
 * with !important: its --tg-<role> variables, --tg-bg-rgb/--tg-chrome-rgb for the glass,
 * and the Vuetify slots. The import wins (owner, 2026-12-19): the same variables, from the
 * imported roles, on html:root, which is more specific than :root. The block's rules then
 * draw in the imported colours, and its glass and layout settings still work.
 */
const themeGuideVariables = (roles: VscodeThemeConfig['roles']): string => {
  const decls = [
    ...ROLES.map(role => `--tg-${role.replace('_', '-')}: ${roles[role]}`),
    `--tg-bg-rgb: ${rgb(roles.bg)}`,
    `--tg-chrome-rgb: ${rgb(roles.chrome)}`,
    ...Object.entries(VUETIFY_SLOTS).map(([slot, role]) => `--v-${slot}-base: ${roles[role]}`)
  ]
  return `html:root { ${decls.map(d => `${d} !important;`).join(' ')} }`
}

export const THEME_STYLE_ID = 'fluidd-vscode-theme'

/** Puts `css` in Fluidd's own style element, or removes the element when `css` is empty. */
export const setThemeStyle = (css: string, doc: Document = document) => {
  let el = doc.getElementById(THEME_STYLE_ID)
  if (!css) {
    el?.remove()
    return
  }
  if (!el) {
    el = doc.createElement('style')
    el.id = THEME_STYLE_ID
    doc.head.appendChild(el)
  }
  el.textContent = css
}

/** The colour slots of a Vuetify theme (string values; the logo is set separately). */
export const stringSlots = (theme: Record<string, unknown>): ThemeSlots => {
  const out: ThemeSlots = {}
  for (const [k, v] of Object.entries(theme)) if (typeof v === 'string' && k !== 'logo') out[k] = v
  return out
}
