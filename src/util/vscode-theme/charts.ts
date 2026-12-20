import { TinyColor } from '@ctrl/tinycolor'
import type { ThemeConfig } from '@/store/config/types'

/** Chart colours that do not come from the Vuetify theme slots. */
export interface ChartColors {
  /** Axis labels and tooltip text */
  font: string
  /** Split lines (drawn at low opacity) */
  line: string
  /** Grid border */
  grid: string
  tooltipBackground: string
  tooltipBorder: string
  /** Axis-pointer label background (bed mesh) */
  labelBackground: string
}

const BUILTIN: Record<'dark' | 'light', ChartColors> = {
  dark: {
    font: 'rgba(255,255,255,0.65)',
    line: '#ffffff',
    grid: 'rgba(255,255,255,0.25)',
    tooltipBackground: 'rgba(15,15,15,0.75)',
    tooltipBorder: 'rgba(0,0,0,0.85)',
    labelBackground: 'rgba(10,10,10,0.90)'
  },
  light: {
    font: 'rgba(0,0,0,0.45)',
    line: '#000000',
    grid: 'rgba(0,0,0,0.15)',
    tooltipBackground: 'rgba(255,255,255,0.75)',
    tooltipBorder: 'rgba(255,255,255,0.85)',
    labelBackground: 'rgba(255,255,255,0.90)'
  }
}

/**
 * Fluidd's own dark or light chart colours, or, when a VS Code theme is imported, colours
 * from its roles. Every imported value is a colour the roles module wrote.
 */
export const chartColors = (theme: ThemeConfig): ChartColors => {
  const vscode = theme.vscode
  if (!vscode) return { ...BUILTIN[theme.isDark ? 'dark' : 'light'] }

  const { fg, muted, line, surface2 } = vscode.roles

  const tooltipBackground = new TinyColor(surface2).setAlpha(0.9).toRgbString()

  return {
    font: muted,
    line: fg,
    grid: line,
    tooltipBackground,
    tooltipBorder: line,
    labelBackground: tooltipBackground
  }
}
