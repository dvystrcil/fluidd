import { hasThemeGuideBlock, THEME_GUIDE_START } from '../vscode-theme/custom-css'

describe('hasThemeGuideBlock', () => {
  it('finds the start marker on a line of its own, as theme-guide writes it', () => {
    expect(THEME_GUIDE_START).toBe('/* theme-guide:start */')
    expect(
      hasThemeGuideBlock(
        'a { color: red; }\n\n/* theme-guide:start */\n:root {}\n/* theme-guide:end */\n'
      )
    ).toBe(true)
  })

  it('allows space around the marker and CRLF line ends', () => {
    expect(hasThemeGuideBlock('a {}\r\n  /* theme-guide:start */  \r\n')).toBe(true)
  })

  it.each([
    ['no block', 'a { color: red; }\n'],
    ['an empty file', ''],
    ['the marker inside a rule', 'a { color: red; /* theme-guide:start */ }\n'],
    ['the end marker alone', '/* theme-guide:end */\n']
  ])('finds none in %s', (_, css) => {
    expect(hasThemeGuideBlock(css)).toBe(false)
  })
})
