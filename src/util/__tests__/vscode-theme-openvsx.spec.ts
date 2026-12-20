import {
  importFromOpenVsx,
  MAX_API_JSON,
  parseRef,
  preselect,
  slugify,
  VsixError
} from '../vscode-theme/vsix'
import type { FetchLike, VsixThemeEntry } from '../vscode-theme/vsix'
import { makeZip, pkg } from './zip-fixture'

const two = () =>
  makeZip([
    [
      'extension/package.json',
      pkg([
        { label: 'Ember Night', uiTheme: 'vs-dark', path: './night.json' },
        { label: 'Ember Day', uiTheme: 'vs', path: './day.json' }
      ])
    ],
    ['extension/night.json', '{ "name": "Ember Night" }'],
    ['extension/day.json', '{ "name": "Ember Day" }']
  ])

interface Route {
  body?: string | Uint8Array | null
  status?: number
  finalUrl?: string
}

// The parts of a fetch Response that vsix.ts uses: ok, status, url (after redirects), body
const fakeFetch = (routes: Record<string, Route>) => {
  const calls: string[] = []
  const fn: FetchLike = async url => {
    calls.push(url)
    const r = routes[url]
    if (!r) throw new Error(`unexpected fetch ${url}`)
    const bytes = typeof r.body === 'string' ? new TextEncoder().encode(r.body) : r.body
    const status = r.status ?? 200
    return {
      ok: status < 400,
      status,
      url: r.finalUrl ?? url,
      body: bytes == null ? null : new Response(bytes.slice()).body
    }
  }
  return { fn, calls }
}

const META = 'https://open-vsx.org/api/acme/ember-theme/latest'
const DL = 'https://open-vsx.org/api/acme/ember-theme/1.0.0/file/acme.ember-theme-1.0.0.vsix'

describe('parseRef', () => {
  it('reads every accepted form', () => {
    expect(parseRef('acme.ember-theme')).toEqual({ pub: 'acme', ext: 'ember-theme', slug: null })
    expect(parseRef('  https://open-vsx.org/extension/acme/ember-theme  ')).toEqual({
      pub: 'acme',
      ext: 'ember-theme',
      slug: null
    })
    expect(parseRef('https://www.open-vsx.org/extension/acme/ember-theme/1.2.3')).toEqual({
      pub: 'acme',
      ext: 'ember-theme',
      slug: null
    })
    expect(parseRef('https://vscodethemes.com/e/acme.ember-theme/ember-night')).toEqual({
      pub: 'acme',
      ext: 'ember-theme',
      slug: 'ember-night'
    })
    expect(
      parseRef('https://marketplace.visualstudio.com/items?itemName=acme.ember-theme')
    ).toEqual({ pub: 'acme', ext: 'ember-theme', slug: null })
  })

  it('refuses http, other hosts and other paths', () => {
    expect(() => parseRef('http://open-vsx.org/extension/acme/x')).toThrow(/https/)
    expect(() => parseRef('https://evil.example/extension/acme/x')).toThrow(/not a/)
    expect(() => parseRef('https://open-vsx.org/api/acme/x/latest')).toThrow(/not a/)
    expect(() => parseRef('https://open-vsx.org/extension/ac%2Fme/x')).toThrow(/not a/)
    expect(() => parseRef('')).toThrow(VsixError)
    expect(() => parseRef('_acme.ember-theme')).toThrow(VsixError)
    expect(() => parseRef('acme.ember theme')).toThrow(VsixError)
  })
})

describe('preselect', () => {
  const themes: VsixThemeEntry[] = [
    { index: 0, label: 'Ember Night', uiTheme: 'vs-dark', path: 'a' },
    { index: 1, label: 'Ember Day', uiTheme: 'vs', path: 'b' }
  ]

  it('takes the only theme, an exact slug or a unique prefix', () => {
    expect(slugify('  Ember  Night! ')).toBe('ember-night')
    expect(preselect([themes[0]], null)).toBe(0)
    expect(preselect(themes, 'ember-day')).toBe(1)
    expect(preselect(themes, 'ember-n')).toBe(0)
    expect(preselect(themes, 'ember')).toBeNull()
    expect(preselect(themes, null)).toBeNull()
  })
})

describe('importFromOpenVsx', () => {
  it('asks the API, then downloads; returns the themes, version, licence and page', async () => {
    const { fn, calls } = fakeFetch({
      [META]: {
        body: JSON.stringify({ version: '1.0.0', license: 'MIT', files: { download: DL } })
      },
      [DL]: {
        body: two(),
        finalUrl: 'https://openvsx.eclipsecontent.org/acme/ember-theme/1.0.0/x.vsix'
      }
    })

    const r = await importFromOpenVsx('acme', 'ember-theme', fn)

    expect(calls).toEqual([META, DL])
    expect(r.version).toBe('1.0.0')
    expect(r.license).toBe('MIT')
    expect(r.page).toBe('https://open-vsx.org/extension/acme/ember-theme')
    expect(r.themes.map(t => t.label)).toEqual(['Ember Night', 'Ember Day'])
    expect(r.vsix).toEqual(two())
  })

  it('refuses a download that ends on another host', async () => {
    const { fn } = fakeFetch({
      [META]: { body: JSON.stringify({ files: { download: DL } }) },
      [DL]: { body: two(), finalUrl: 'https://evil.example/x.vsix' }
    })

    await expect(importFromOpenVsx('acme', 'ember-theme', fn)).rejects.toThrow(/not allowed/)
  })

  it('refuses a download URL on another host, or over http, before fetching it', async () => {
    for (const download of ['https://evil.example/x.vsix', 'http://open-vsx.org/x.vsix']) {
      const { fn, calls } = fakeFetch({
        [META]: { body: JSON.stringify({ files: { download } }) }
      })

      await expect(importFromOpenVsx('acme', 'ember-theme', fn)).rejects.toThrow(/not allowed/)
      expect(calls).toEqual([META])
    }
  })

  it('refuses an API answer larger than the cap', async () => {
    const { fn } = fakeFetch({
      [META]: { body: JSON.stringify({ pad: 'x'.repeat(MAX_API_JSON) }) }
    })

    await expect(importFromOpenVsx('acme', 'ember-theme', fn)).rejects.toThrow(/too large/)
  })

  it('says when the extension is not on Open VSX', async () => {
    const notFound = fakeFetch({ [META]: { body: '{}', status: 404 } })
    const noDownload = fakeFetch({ [META]: { body: '{}' } })

    await expect(importFromOpenVsx('acme', 'ember-theme', notFound.fn)).rejects.toThrow(
      /acme\.ember-theme is not on Open VSX/
    )
    await expect(importFromOpenVsx('acme', 'ember-theme', noDownload.fn)).rejects.toThrow(
      /not on Open VSX/
    )
  })

  it('reports HTTP errors and empty answers', async () => {
    const down = fakeFetch({ [META]: { body: '', status: 503 } })
    const empty = fakeFetch({ [META]: { body: null } })
    const badJson = fakeFetch({ [META]: { body: '<html>' } })

    await expect(importFromOpenVsx('acme', 'ember-theme', down.fn)).rejects.toThrow(/HTTP 503/)
    await expect(importFromOpenVsx('acme', 'ember-theme', empty.fn)).rejects.toThrow(/empty/)
    await expect(importFromOpenVsx('acme', 'ember-theme', badJson.fn)).rejects.toThrow(/not JSON/)
  })
})
