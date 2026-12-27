// VS Code colour theme -> theme-guide roles. A port of dvystrcil/theme-guide web/roles.js
// (itself parity-tested against the Python spec, themeguide/roles.py); the rules are
// theme-guide's docs/roles.md. Every role is a #rrggbb this module wrote.

export const ROLES = [
  'bg',
  'fg',
  'muted',
  'line',
  'surface2',
  'chrome',
  'accent',
  'on_accent',
  'link',
  'hover',
  'control',
  'info',
  'success',
  'warning',
  'error'
] as const

export type Role = (typeof ROLES)[number]

export type Roles = Record<Role, string>

export type ThemeType = 'dark' | 'light'

export interface ThemeRoles {
  name: string
  type: ThemeType
  roles: Roles
}

/** A parsed VS Code theme. Only the fields theme-guide reads are typed. */
export interface VscodeTheme {
  name?: unknown
  type?: unknown
  colors?: unknown
  tokenColors?: unknown
  [key: string]: unknown
}

type Rgba = [number, number, number, number]

type BaseRoles = Pick<
  Roles,
  'bg' | 'fg' | 'muted' | 'line' | 'accent' | 'info' | 'success' | 'warning' | 'error'
>

// Status colours differ per palette: each must reach 3:1 on its bg and stay apart from the other
// three for colour-blind users (theme-guide's docs/roles.md, "Status colours").
const STATUS = {
  dark: { info: '#3c89e5', success: '#00c894', warning: '#ff950b', error: '#f44933' },
  light: { info: '#1989e9', success: '#186a02', warning: '#c27400', error: '#ce0b45' }
} satisfies Record<ThemeType, Pick<Roles, 'info' | 'success' | 'warning' | 'error'>>

export const BUILTIN: Record<ThemeType, BaseRoles> = {
  dark: {
    bg: '#161614',
    fg: '#ecebe6',
    muted: '#9c9a92',
    line: '#33322e',
    accent: '#4fc39a',
    ...STATUS.dark
  },
  light: {
    bg: '#fbfaf7',
    fg: '#1d1d1b',
    muted: '#6b6a65',
    line: '#e4e1d8',
    accent: '#0b6e4f',
    ...STATUS.light
  }
}

export const MIN_CONTRAST = 3.0

const HEX = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i
const NAME_BAD = /[^\w .,()+&'-]/g

// ---- JSONC ----------------------------------------------------------------------------

const stringEnd = (s: string, i: number) => {
  let j = i + 1
  while (j < s.length && s[j] !== '"') j += s[j] === '\\' ? 2 : 1
  return j + 1
}

/** Removes comments and trailing commas, leaving string contents untouched. */
export const stripJsonc = (src: string): string => {
  const out: string[] = []
  let i = 0
  const n = src.length
  while (i < n) {
    if (src[i] === '"') {
      const j = stringEnd(src, i)
      out.push(src.slice(i, j))
      i = j
    } else if (src.startsWith('//', i)) {
      while (i < n && src[i] !== '\n') i += 1
    } else if (src.startsWith('/*', i)) {
      const e = src.indexOf('*/', i + 2)
      i = e < 0 ? n : e + 2
    } else {
      out.push(src[i])
      i += 1
    }
  }
  const s = out.join('')
  const res: string[] = []
  let k = 0
  while (k < s.length) {
    const c = s[k]
    if (c === '"') {
      const j = stringEnd(s, k)
      res.push(s.slice(k, j))
      k = j
      continue
    }
    if (c === ',') {
      let j = k + 1
      while (j < s.length && /\s/.test(s[j])) j += 1
      if (j < s.length && (s[j] === '}' || s[j] === ']')) {
        k += 1
        continue
      }
    }
    res.push(c)
    k += 1
  }
  return res.join('')
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v)

export const loadTheme = (src: string): VscodeTheme => {
  const t: unknown = JSON.parse(stripJsonc(src))
  if (!isObject(t)) throw new Error('a VS Code theme is a JSON object')
  return t
}

// ---- colours --------------------------------------------------------------------------

export const parseColor = (s: unknown): Rgba | null => {
  if (typeof s !== 'string') return null
  const m = HEX.exec(s.replace(/^ +| +$/g, ''))
  if (!m) return null
  let h = m[1]
  if (h.length <= 4) h = [...h].map(c => c + c).join('')
  const [r, g, b] = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16))
  return [r, g, b, h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1.0]
}

const hex = (rgb: number[]) =>
  '#' +
  rgb
    .map(x =>
      Math.floor(Math.max(0, Math.min(255, x)) + 0.5)
        .toString(16)
        .padStart(2, '0')
    )
    .join('')

/** `fg` flattened over `bg` as #rrggbb, or null when `fg` is not a hex colour. */
export const over = (fg: unknown, bg: unknown): string | null => {
  const f = parseColor(fg)
  const b = parseColor(bg)
  if (!f) return null
  if (!b || f[3] >= 1) return hex(f.slice(0, 3))
  const a = f[3]
  return hex([0, 1, 2].map(i => f[i] * a + b[i] * (1 - a)))
}

/** Mixes two #rrggbb colours: t = 0 gives `a`, t = 1 gives `b`. */
export const mix = (a: string, b: string, t: number): string => {
  const x = parseColor(a)
  const y = parseColor(b)
  if (!x || !y) throw new Error(`mix needs two hex colours, got ${a} and ${b}`)
  return hex([0, 1, 2].map(i => x[i] + (y[i] - x[i]) * t))
}

const luminance = (c: Rgba) => {
  const lin = c
    .slice(0, 3)
    .map(v => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2]
}

/** WCAG contrast ratio of two hex colours. */
export const contrast = (a: string, b: string): number => {
  const x = parseColor(a)
  const y = parseColor(b)
  if (!x || !y) throw new Error(`contrast needs two hex colours, got ${a} and ${b}`)
  const [la, lb] = [luminance(x), luminance(y)].sort((p, q) => q - p)
  return (la + 0.05) / (lb + 0.05)
}

// Python's max() keeps the first of equal keys; so does this.
export const bestTextOn = (color: string): string =>
  contrast('#ffffff', color) > contrast('#000000', color) ? '#ffffff' : '#000000'

// ---- mapping --------------------------------------------------------------------------

const colorsOf = (t: VscodeTheme): Record<string, unknown> => (isObject(t.colors) ? t.colors : {})

export const themeType = (t: VscodeTheme): ThemeType => {
  const ty = String(t.type || '').toLowerCase()
  if (ty === 'light' || ty === 'hc-light') return 'light'
  if (ty === 'dark' || ty === 'hc-black' || ty === 'hc') return 'dark'
  const bg = parseColor(colorsOf(t)['editor.background'])
  if (bg && (0.2126 * bg[0] + 0.7152 * bg[1] + 0.0722 * bg[2]) / 255 > 0.5) return 'light'
  return 'dark'
}

export const safeName = (t: VscodeTheme): string =>
  String(t.name || 'Imported theme')
    .replace(NAME_BAD, '')
    .slice(0, 100)
    .trim() || 'Imported theme'

export const vscodeToRoles = (t: VscodeTheme): ThemeRoles => {
  const ty = themeType(t)
  const base = BUILTIN[ty]
  const c = colorsOf(t)

  const bg = over(c['editor.background'], base.bg) || base.bg
  const on = (...keys: string[]) => {
    for (const k of keys) {
      const v = over(c[k], bg)
      if (v) return v
    }
    return null
  }
  const readable = (...keys: string[]): [string | null, string | null] => {
    for (const k of keys) {
      const v = on(k)
      if (v && contrast(v, bg) >= MIN_CONTRAST) return [k, v]
    }
    return [null, null]
  }

  const fgGiven = on('editor.foreground', 'foreground')
  const fg = fgGiven || base.fg
  const surface2 =
    on('editorGroupHeader.tabsBackground', 'sideBar.background', 'activityBar.background') ||
    mix(bg, fg, 0.05)
  const [accentKey, accentGiven] = readable(
    'button.background',
    'focusBorder',
    'textLink.foreground'
  )
  const accent = accentGiven || base.accent
  const onAccent =
    (accentKey === 'button.background' ? on('button.foreground') : null) || bestTextOn(accent)

  const roles: Roles = {
    bg,
    fg,
    muted: on('descriptionForeground') || (fgGiven ? mix(fg, bg, 0.3) : base.muted),
    line: on('panel.border', 'editorGroup.border') || (fgGiven ? mix(fg, bg, 0.8) : base.line),
    surface2,
    chrome: on('titleBar.activeBackground', 'activityBar.background') || surface2,
    accent,
    on_accent: onAccent,
    link: readable('textLink.foreground')[1] || accent,
    hover: on('list.hoverBackground') || mix(bg, accent, 0.2),
    control: on('button.secondaryBackground') || mix(bg, fg, 0.15),
    info: on('terminal.ansiBlue') || base.info,
    success: on('terminal.ansiGreen') || base.success,
    warning: on('terminal.ansiYellow') || base.warning,
    error: on('errorForeground', 'terminal.ansiRed') || base.error
  }
  return { name: safeName(t), type: ty, roles }
}
