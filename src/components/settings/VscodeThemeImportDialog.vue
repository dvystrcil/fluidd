<template>
  <app-dialog
    v-model="open"
    :title="$t('app.setting.vscode_theme.dialog_title')"
    :save-button-text="$t('app.setting.vscode_theme.import')"
    :save-button-disabled="!imported"
    max-width="600"
    @save="handleSave"
  >
    <v-card-text class="pa-0">
      <app-setting
        :title="$t('app.setting.vscode_theme.file')"
        :sub-title="fileName || $t('app.setting.vscode_theme.file_hint')"
      >
        <app-btn
          outlined
          small
          color="primary"
          :loading="loading"
          @click="fileInput.click()"
        >
          {{ $t('app.setting.vscode_theme.choose_file') }}
        </app-btn>
      </app-setting>

      <v-divider />

      <app-setting :title="$t('app.setting.vscode_theme.openvsx')">
        <template #sub-title>
          <i18n
            path="app.setting.vscode_theme.openvsx_hint"
            tag="span"
          >
            <template #site>
              <a
                href="https://vscodethemes.com/"
                target="_blank"
                rel="noopener noreferrer"
                >vscodethemes.com</a
              >
            </template>
          </i18n>
        </template>
      </app-setting>

      <div class="vscode-theme-import__link d-flex align-center px-4 pb-4">
        <v-text-field
          v-model="link"
          filled
          dense
          single-line
          hide-details
          spellcheck="false"
          :label="$t('app.setting.vscode_theme.openvsx_label')"
          @keydown.enter.prevent="handleLink"
        />
        <app-btn
          outlined
          small
          color="primary"
          class="ml-2"
          :loading="linkLoading"
          :disabled="!link.trim()"
          @click="handleLink"
        >
          {{ $t('app.setting.vscode_theme.load') }}
        </app-btn>
      </div>

      <app-setting
        v-if="openVsx"
        :title="$t('app.setting.vscode_theme.openvsx_source')"
      >
        <a
          :href="openVsx.page"
          target="_blank"
          rel="noopener noreferrer"
        >
          <span class="text-pre-wrap">{{ openVsxSummary }}</span>
        </a>
      </app-setting>

      <template v-if="vsixThemes.length > 1">
        <v-divider />

        <app-setting :title="$t('app.setting.vscode_theme.vsix_theme')">
          <v-select
            :value="vsixIndex"
            filled
            dense
            single-line
            hide-details="auto"
            :items="vsixThemes"
            item-value="index"
            item-text="label"
            @change="handleVsixTheme"
          />
        </app-setting>
      </template>

      <v-divider />

      <div class="pa-4">
        <v-textarea
          v-model="pasted"
          filled
          dense
          rows="4"
          spellcheck="false"
          hide-details
          class="vscode-theme-import__paste"
          :label="$t('app.setting.vscode_theme.paste')"
          @input="handlePaste"
        />
      </div>

      <v-alert
        v-if="error"
        type="error"
        text
        class="mx-4"
      >
        <span class="text-pre-wrap">{{
          $t('app.setting.vscode_theme.read_failed', { error })
        }}</span>
      </v-alert>

      <template v-if="imported">
        <v-divider />

        <app-setting
          :title="$t('app.setting.vscode_theme.preview')"
          :sub-title="imported.name"
        >
          <span>{{ $t(`app.setting.vscode_theme.type_${imported.type}`) }}</span>
        </app-setting>

        <div
          class="vscode-theme-import__sample mx-4 mb-4 pa-3"
          :style="{
            backgroundColor: imported.roles.bg,
            color: imported.roles.fg,
            borderColor: imported.roles.line
          }"
        >
          <div
            class="vscode-theme-import__bar px-2 py-1 mb-2"
            :style="{ backgroundColor: imported.roles.chrome }"
          >
            {{ imported.name }}
          </div>
          <span :style="{ color: imported.roles.muted }">{{
            $t('app.setting.vscode_theme.sample_text')
          }}</span>
          <span
            class="vscode-theme-import__accent ml-2 px-2"
            :style="{ backgroundColor: imported.roles.accent, color: imported.roles.on_accent }"
          >
            {{ $t('app.setting.vscode_theme.sample_button') }}
          </span>
          <a
            class="ml-2"
            :style="{ color: imported.roles.link }"
            >{{ $t('app.setting.vscode_theme.sample_link') }}</a
          >
        </div>

        <div class="vscode-theme-import__swatches mx-4 mb-4">
          <div
            v-for="role in roleNames"
            :key="`role:${role}`"
            class="vscode-theme-import__swatch"
          >
            <span
              class="vscode-theme-import__chip"
              :style="{ backgroundColor: imported.roles[role] }"
            />
            <span class="text-caption">{{ role }}</span>
          </div>
        </div>
      </template>
    </v-card-text>

    <input
      ref="fileInput"
      type="file"
      :accept="accept"
      style="display: none"
      @change="handleFile"
    />
  </app-dialog>
</template>

<script lang="ts">
import { consola } from 'consola'
import { Component, Prop, Ref, VModel, Vue } from 'vue-property-decorator'
import type { ImportedVscodeTheme } from '@/store/config/types'
import { importVscodeTheme } from '@/util/vscode-theme'
import { ROLES } from '@/util/vscode-theme/roles'
import type { Role } from '@/util/vscode-theme/roles'
import {
  importFromOpenVsx,
  listVsixThemes,
  loadVsixTheme,
  MAX_FILE,
  parseRef,
  preselect,
  VsixError
} from '@/util/vscode-theme/vsix'
import type { VsixThemeEntry } from '@/util/vscode-theme/vsix'

interface OpenVsxSource {
  id: string
  version: string
  license: string
  page: string
}

@Component({})
export default class VscodeThemeImportDialog extends Vue {
  @VModel({ type: Boolean })
  open?: boolean

  // The file types to offer; none on iOS, which greys out files it has no type for
  @Prop({ type: String })
  readonly accept?: string

  @Ref('fileInput')
  readonly fileInput!: HTMLInputElement

  fileName = ''
  pasted = ''
  vsix: Uint8Array | null = null
  vsixThemes: VsixThemeEntry[] = []
  vsixIndex: number | null = null
  imported: ImportedVscodeTheme | null = null
  error = ''
  loading = false
  link = ''
  linkLoading = false
  openVsx: OpenVsxSource | null = null

  get roleNames(): readonly Role[] {
    return ROLES
  }

  get openVsxSummary(): string {
    if (!this.openVsx) return ''
    const { id, version, license } = this.openVsx
    const name = version ? `${id} ${version}` : id
    return license
      ? this.$t('app.setting.vscode_theme.openvsx_licence', { name, license }).toString()
      : name
  }

  reset() {
    this.vsix = null
    this.vsixThemes = []
    this.vsixIndex = null
    this.imported = null
    this.error = ''
    this.openVsx = null
  }

  fail(e: unknown) {
    consola.debug('[VS Code theme] import failed', e)
    this.imported = null
    this.error = e instanceof Error ? e.message : String(e)
  }

  async handleFile() {
    const file = this.fileInput.files?.[0]
    this.fileInput.value = ''
    if (!file) return

    this.reset()
    this.pasted = ''
    this.link = ''
    this.fileName = file.name
    this.loading = true

    try {
      if (file.size > MAX_FILE) throw new VsixError(`${file.name} is too large`)

      if (/\.vsix$/i.test(file.name)) {
        this.vsix = new Uint8Array(await file.arrayBuffer())
        this.vsixThemes = await listVsixThemes(this.vsix)
        if (this.vsixThemes.length === 1) await this.handleVsixTheme(this.vsixThemes[0].index)
      } else {
        this.imported = importVscodeTheme(await file.text())
      }
    } catch (e) {
      this.fail(e)
    } finally {
      this.loading = false
    }
  }

  async handleLink() {
    if (!this.link.trim() || this.linkLoading) return

    this.reset()
    this.pasted = ''
    this.fileName = ''
    this.linkLoading = true

    try {
      const ref = parseRef(this.link)
      const got = await importFromOpenVsx(ref.pub, ref.ext)
      this.vsix = got.vsix
      this.vsixThemes = got.themes
      this.openVsx = {
        id: `${ref.pub}.${ref.ext}`,
        version: got.version,
        license: got.license,
        page: got.page
      }
      const chosen = preselect(got.themes, ref.slug)
      if (chosen !== null) await this.handleVsixTheme(chosen)
    } catch (e) {
      this.fail(e)
    } finally {
      this.linkLoading = false
    }
  }

  async handleVsixTheme(index: number) {
    if (!this.vsix) return
    this.vsixIndex = index
    this.error = ''

    try {
      this.imported = importVscodeTheme(await loadVsixTheme(this.vsix, index))
    } catch (e) {
      this.fail(e)
    }
  }

  handlePaste(text: string) {
    this.reset()
    this.fileName = ''
    this.link = ''
    if (!text.trim()) return

    try {
      this.imported = importVscodeTheme(text)
    } catch (e) {
      this.fail(e)
    }
  }

  handleSave() {
    if (!this.imported) return

    this.$emit('save', this.imported)
    this.open = false
  }
}
</script>

<style lang="scss" scoped>
.vscode-theme-import__paste :deep(textarea) {
  font-family: monospace;
  font-size: 12px;
}

.vscode-theme-import__sample {
  border: 1px solid;
  border-radius: 4px;
}

.vscode-theme-import__bar {
  border-radius: 2px;
}

.vscode-theme-import__accent {
  border-radius: 2px;
}

.vscode-theme-import__swatches {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(110px, 1fr));
  gap: 4px 8px;
}

.vscode-theme-import__swatch {
  display: flex;
  align-items: center;
  gap: 6px;
}

.vscode-theme-import__chip {
  width: 16px;
  height: 16px;
  border-radius: 2px;
  border: 1px solid rgba(127, 127, 127, 0.5);
  flex-shrink: 0;
}
</style>
