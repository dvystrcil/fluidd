// theme-guide writes its Fluidd target as a marked block in .fluidd-theme/custom.css
// (themeguide/targets/fluidd.py). An imported theme takes over the block's colour variables
// (apply.ts), but the block's glass and layout settings still apply, so Settings → Theme
// says so when one is there.

export const THEME_GUIDE_START = '/* theme-guide:start */'

/**
 * Whether the stylesheet holds a theme-guide block: a line that is the start marker alone,
 * as theme-guide matches it. The marker inside a rule does not count.
 */
export const hasThemeGuideBlock = (css: string): boolean =>
  css.split('\n').some(line => line.trim() === THEME_GUIDE_START)
