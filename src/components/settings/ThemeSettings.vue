<template>
  <div>
    <v-subheader id="theme">
      {{ $t('app.setting.title.theme') }}
    </v-subheader>
    <v-card
      :elevation="5"
      dense
      class="mb-4"
    >
      <app-setting>
        <template #title>
          <span>{{ $t('app.setting.label.theme_preset') }}</span>
          <app-inline-help
            bottom
            small
            :tooltip="$t('app.setting.tooltip.theme_disclaimer')"
          />
        </template>
        <v-select
          v-model="themePreset"
          :disabled="!!vscodeTheme"
          filled
          dense
          single-line
          hide-details="auto"
          :items="themePresets"
          item-value="icon.src"
          item-text="name"
          return-object
        />
      </app-setting>

      <v-divider />

      <app-setting :title="$t('app.setting.label.primary_color')">
        <app-btn
          outlined
          small
          color="primary"
          class="mr-2"
          :disabled="!!vscodeTheme"
          @click="handleReset"
        >
          {{ $t('app.setting.btn.reset') }}
        </app-btn>

        <app-color-picker
          v-if="theme"
          v-model="themeColor"
          :title="$t('app.setting.btn.select_theme')"
          :disabled="!!vscodeTheme"
        />
      </app-setting>

      <v-divider />

      <app-setting :title="$t('app.setting.label.dark_mode')">
        <v-switch
          v-model="isDark"
          :disabled="!!vscodeTheme"
          hide-details
          @click.native.stop
        />
      </app-setting>

      <v-divider />

      <app-setting
        :title="$t('app.setting.vscode_theme.label')"
        :sub-title="vscodeTheme ? vscodeTheme.name : $t('app.setting.vscode_theme.hint')"
      >
        <app-btn
          v-if="vscodeTheme"
          outlined
          small
          color="primary"
          class="mr-2"
          @click="handleRemoveVscodeTheme"
        >
          {{ $t('app.setting.vscode_theme.remove') }}
        </app-btn>

        <app-btn
          outlined
          small
          color="primary"
          @click="importDialogOpen = true"
        >
          {{ $t('app.setting.vscode_theme.import') }}
        </app-btn>
      </app-setting>

      <v-alert
        v-if="vscodeTheme && customCssHasThemeGuideBlock"
        type="info"
        text
        class="mx-4"
      >
        {{ $t('app.setting.vscode_theme.custom_css_note') }}
      </v-alert>

      <v-divider />

      <app-setting :title="$t('app.setting.label.show_logo_on_background')">
        <v-switch
          v-model="backgroundLogo"
          hide-details
          @click.native.stop
        />
      </app-setting>
    </v-card>

    <vscode-theme-import-dialog
      v-if="importDialogOpen"
      v-model="importDialogOpen"
      :accept="isIOS ? undefined : '.json,.jsonc,.vsix'"
      @save="handleImportVscodeTheme"
    />
  </div>
</template>

<script lang="ts">
import { consola } from 'consola'
import { Component, Mixins, Watch } from 'vue-property-decorator'
import BrowserMixin from '@/mixins/browser'
import FilesMixin from '@/mixins/files'
import StateMixin from '@/mixins/state'
import type {
  ImportedVscodeTheme,
  ThemePreset,
  ThemeConfig,
  VscodeThemeConfig
} from '@/store/config/types'
import { themeWithImport, themeWithoutImport } from '@/util/vscode-theme'
import { hasThemeGuideBlock } from '@/util/vscode-theme/custom-css'
import ThemePicker from '../ui/AppColorPicker.vue'
import VscodeThemeImportDialog from './VscodeThemeImportDialog.vue'

@Component({
  components: {
    ThemePicker,
    VscodeThemeImportDialog
  }
})
export default class ThemeSettings extends Mixins(StateMixin, FilesMixin, BrowserMixin) {
  importDialogOpen = false

  customCssHasThemeGuideBlock = false

  get vscodeTheme(): VscodeThemeConfig | null {
    return this.theme.vscode
  }

  get customStyleSheet(): string | undefined {
    return this.$typedGetters['config/getCustomThemeFile']('custom', ['.css'])
  }

  // An imported theme takes over a theme-guide block's colours, not its glass or layout
  @Watch('customStyleSheet', { immediate: true })
  async onCustomStyleSheet(value: string | undefined) {
    this.customCssHasThemeGuideBlock = false
    if (!value) return

    try {
      const response = await fetch(await this.createFileUrlWithToken(value, 'config'), {
        cache: 'no-store'
      })

      if (response.ok) this.customCssHasThemeGuideBlock = hasThemeGuideBlock(await response.text())
    } catch (e) {
      consola.debug('[ThemeSettings] reading custom.css failed', e)
    }
  }

  handleImportVscodeTheme(imported: ImportedVscodeTheme) {
    this.updateTheme(themeWithImport(this.theme, imported))
  }

  handleRemoveVscodeTheme() {
    this.updateTheme(themeWithoutImport(this.theme))
  }

  get theme(): ThemeConfig {
    return this.$typedState.config.uiSettings.theme
  }

  get themePresets(): ThemePreset[] {
    return this.$typedState.config.hostConfig.themePresets
  }

  get themePreset(): ThemePreset | undefined {
    return this.themePresets.find(themePreset => themePreset.logo.src === this.theme.logo.src)
  }

  set themePreset(value: ThemePreset) {
    const { color, isDark, logo } = value

    this.updateTheme({
      color,
      isDark,
      logo
    })
  }

  get themeColor() {
    return this.theme.color
  }

  set themeColor(value: string) {
    if (this.theme.color.toLowerCase() !== value.toLowerCase()) {
      this.updateTheme({
        color: value
      })
    }
  }

  get isDark() {
    return this.theme.isDark
  }

  set isDark(value: boolean) {
    this.updateTheme({
      isDark: value
    })
  }

  get backgroundLogo() {
    return this.theme.backgroundLogo
  }

  set backgroundLogo(value: boolean) {
    this.updateTheme({
      backgroundLogo: value
    })
  }

  updateTheme(updatedTheme: Partial<ThemeConfig>) {
    this.$typedDispatch('config/updateTheme', updatedTheme)
  }

  handleReset() {
    const themePreset = this.themePreset

    if (themePreset) {
      this.themePreset = themePreset
    }
  }
}
</script>
