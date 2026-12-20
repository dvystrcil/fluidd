// All editor features (find, folding, hover, quick access, iPad keyboard, …).
// Full list of features on 'monaco-editor/esm/metadata.js'
import 'monaco-editor/features/register.all.js'

import 'monaco-editor/language/css/monaco.contribution'
import 'monaco-editor/language/json/monaco.contribution'
import 'monaco-editor/languages/definitions/css/register.js'
import 'monaco-editor/languages/definitions/markdown/register.js'

import EditorWorker from 'monaco-editor/editor/editor.worker?worker'
import CssWorker from 'monaco-editor/language/css/css.worker?worker'
import JsonWorker from 'monaco-editor/language/json/json.worker?worker'

import * as monaco from 'monaco-editor/editor/editor.api'

import getVueApp from '@/util/get-vue-app'

import type { KlippyApp } from '@/store/printer/types'

import { darkColors, darkRules, lightColors, lightRules } from '@/monaco/editor-themes'
import * as gcodeMonarchLanguage from '@/monaco/language/gcode.monarch'
import * as klipperConfigMonarchLanguage from '@/monaco/language/klipper-config.monarch'
import logMonarchLanguage from '@/monaco/language/log.monarch'
import * as moonrakerConfigMonarchLanguage from '@/monaco/language/moonraker-config.monarch'
import {
  type CodeLensSupportedService,
  MonacoCodeLensProvider,
  MonacoDocumentSymbolProvider,
  MonacoFoldingRangeProvider
} from './monacoProviders'

self.MonacoEnvironment = {
  getWorker(_: string, label: string) {
    switch (label) {
      case 'json':
        return new JsonWorker()
      case 'css':
      case 'scss':
      case 'less':
        return new CssWorker()
      default:
        return new EditorWorker()
    }
  }
}

async function setupMonaco() {
  monaco.languages.register({ id: 'gcode', extensions: ['gcode', 'g', 'gc', 'gco', 'ufp', 'nc'] })
  monaco.languages.register({ id: 'klipper-config', extensions: ['cfg'] })
  monaco.languages.register({ id: 'moonraker-config', extensions: ['conf'] })
  monaco.languages.register({ id: 'log', extensions: ['log'] })

  monaco.languages.setLanguageConfiguration('gcode', gcodeMonarchLanguage.conf)
  monaco.languages.setLanguageConfiguration('klipper-config', klipperConfigMonarchLanguage.conf)
  monaco.languages.setLanguageConfiguration('moonraker-config', moonrakerConfigMonarchLanguage.conf)

  monaco.languages.setMonarchTokensProvider('gcode', gcodeMonarchLanguage.language)
  monaco.languages.setMonarchTokensProvider('klipper-config', klipperConfigMonarchLanguage.language)
  monaco.languages.setMonarchTokensProvider(
    'moonraker-config',
    moonrakerConfigMonarchLanguage.language
  )
  monaco.languages.setMonarchTokensProvider('log', logMonarchLanguage)

  const app = getVueApp()
  const klippyApp: KlippyApp = app.$typedGetters['printer/getKlippyApp']

  monaco.editor.registerCommand(
    'fluidd_open_docs',
    (_, service: CodeLensSupportedService, hash: string) => {
      const serviceKey = service.replace(/-/g, '_')

      const url = app
        .$t(`app.file_system.url.${serviceKey}_config`, {
          hash,
          klipperDomain: klippyApp.domain
        })
        .toString()

      window.open(url)
    }
  )

  monaco.languages.registerDocumentSymbolProvider(
    ['klipper-config', 'moonraker-config'],
    new MonacoDocumentSymbolProvider()
  )

  monaco.languages.registerCodeLensProvider(
    ['klipper-config', 'moonraker-config'],
    new MonacoCodeLensProvider()
  )

  monaco.languages.registerFoldingRangeProvider(
    ['klipper-config', 'moonraker-config', 'gcode'],
    new MonacoFoldingRangeProvider()
  )

  monaco.editor.defineTheme('light-converted', {
    base: 'vs',
    inherit: true,
    rules: lightRules,
    colors: lightColors
  })
  monaco.editor.defineTheme('dark-converted', {
    base: 'vs-dark',
    inherit: true,
    rules: darkRules,
    colors: darkColors
  })

  return monaco
}

// Exporting a promise ensures that setupMonaco is run only once
const promise = setupMonaco()
export default promise
