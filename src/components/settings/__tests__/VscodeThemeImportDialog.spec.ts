/**
 * @vitest-environment jsdom
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { mount } from '@vue/test-utils'
import type { Wrapper } from '@vue/test-utils'
import Vue from 'vue'
import i18n from '@/plugins/i18n'
import vuetify from '@/plugins/vuetify'
import { makeZip, pkg } from '@/util/__tests__/zip-fixture'
import { importVscodeTheme } from '@/util/vscode-theme'
import { loadVsixTheme } from '@/util/vscode-theme/vsix'
import VscodeThemeImportDialog from '../VscodeThemeImportDialog.vue'

// jsdom's import.meta.url is not a file URL, so read from the repo root
const fixture = (name: string) =>
  readFileSync(join(process.cwd(), 'src/util/__tests__/fixtures/vscode-theme', name), 'utf8')

// Stored members only: jsdom's Blob has no stream() for the inflate path
const twoThemes = () =>
  makeZip([
    [
      'extension/package.json',
      pkg([
        { label: 'Full Dark', uiTheme: 'vs-dark', path: './dark.json' },
        { label: 'Sparse Light', uiTheme: 'vs', path: './light.json' }
      ]),
      { store: true }
    ],
    ['extension/dark.json', fixture('full-dark.jsonc'), { store: true }],
    ['extension/light.json', fixture('sparse-light.json'), { store: true }]
  ])

const tick = () =>
  new Promise(resolve => {
    setTimeout(resolve)
  })

const settle = async () => {
  for (let i = 0; i < 10; i += 1) {
    await tick()
  }
  await Vue.nextTick()
}

describe('VscodeThemeImportDialog', () => {
  let wrapper: Wrapper<Vue>

  const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]')
  const text = () => dialog()?.textContent ?? ''
  const importButton = () =>
    [...(dialog()?.querySelectorAll<HTMLButtonElement>('.v-card__actions button') ?? [])].find(
      b => b.textContent?.trim() === 'Import'
    )

  const paste = async (value: string) => {
    const textarea = dialog()?.querySelector('textarea')
    if (!textarea) throw new Error('no textarea')
    textarea.value = value
    textarea.dispatchEvent(new Event('input'))
    await settle()
  }

  const choose = async (name: string, content: Uint8Array | string) => {
    const input =
      dialog()?.parentElement?.querySelector<HTMLInputElement>('input[type="file"]') ??
      document.querySelector<HTMLInputElement>('input[type="file"]')
    if (!input) throw new Error('no file input')
    const bytes = typeof content === 'string' ? new TextEncoder().encode(content) : content
    const file = new File([bytes.slice()], name)
    Object.defineProperty(input, 'files', { value: [file], configurable: true })
    input.dispatchEvent(new Event('change'))
    await settle()
  }

  beforeEach(async () => {
    document.body.innerHTML = '<div data-app="true"><div id="root"></div></div>'
    wrapper = mount(VscodeThemeImportDialog, {
      vuetify,
      i18n,
      propsData: { value: true },
      attachTo: '#root'
    })
    await settle()
  })

  afterEach(() => {
    wrapper.destroy()
  })

  it('cannot import before a theme is read', () => {
    expect(importButton()?.disabled).toBe(true)
  })

  it('previews pasted theme JSON and emits what it read', async () => {
    const src = fixture('full-dark.jsonc')
    const expected = importVscodeTheme(src)

    await paste(src)

    expect(text()).toContain(expected.name)
    expect(text()).toContain('Dark theme')
    expect(importButton()?.disabled).toBe(false)

    importButton()?.closest('form')?.dispatchEvent(new Event('submit'))
    await settle()

    expect(wrapper.emitted('save')).toEqual([[expected]])
    expect(wrapper.emitted('input')).toEqual([[false]])
  })

  it('shows why pasted text is not a theme, and cannot import it', async () => {
    await paste('[1, 2]')

    expect(text()).toContain('Cannot read this theme: a VS Code theme is a JSON object')
    expect(importButton()?.disabled).toBe(true)
  })

  it('reads a theme .json file', async () => {
    await choose('light.json', fixture('sparse-light.json'))

    expect(text()).toContain('light.json')
    expect(text()).toContain(importVscodeTheme(fixture('sparse-light.json')).name)
    expect(text()).toContain('Light theme')
  })

  it('lets the user pick one of the themes in a .vsix', async () => {
    const vsix = twoThemes()

    await choose('themes.vsix', vsix)

    expect(text()).toContain('Theme in this extension')
    expect(importButton()?.disabled).toBe(true)

    const select = wrapper.findComponent({ name: 'v-select' })
    select.vm.$emit('change', 1)
    await settle()

    const expected = importVscodeTheme(await loadVsixTheme(vsix, 1))
    expect(text()).toContain(expected.name)
    expect(importButton()?.disabled).toBe(false)
  })

  it('takes the only theme of a .vsix without asking', async () => {
    const vsix = makeZip([
      ['extension/package.json', pkg([{ label: 'Only', path: 'a.json' }]), { store: true }],
      ['extension/a.json', fixture('full-dark.jsonc'), { store: true }]
    ])

    await choose('one.vsix', vsix)

    expect(text()).not.toContain('Theme in this extension')
    expect(importButton()?.disabled).toBe(false)
  })

  it('shows why a .vsix cannot be read', async () => {
    await choose('broken.vsix', new Uint8Array([1, 2, 3]))

    expect(text()).toContain('not a .vsix')
    expect(importButton()?.disabled).toBe(true)
  })
})
