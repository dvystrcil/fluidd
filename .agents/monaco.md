# Monaco editor

Read before touching `src/monaco/`, `src/components/widgets/filesystem/setupMonaco.ts`, or the `monaco*` workers.

- `setupMonaco.ts` registers languages, themes, workers and providers. Monarch tokenizers live in
  `src/monaco/language/*.monarch.ts`
- `gcode-rules.ts` is the shared G-code tokenizer factory: `'standalone'` backs `gcode`,
  `'embedded'` is spliced into `klipper-config` values (Jinja caveats are commented there)
- `klipper-config` treats options whose name **ends in** `gcode` as G-code templates —
  `gcode_id`, `gcode_x_offset` merely start with it and stay plain
- Any new token type needs VS Code scopes in `EDITOR_SCOPES` (`src/util/vscode-theme/editor.ts`)
  so an imported VS Code theme can colour it: a spec walks every tokenizer and fails on a token
  no key covers (Monaco matches by dot prefix). A token with no rule in the built-in themes
  (`src/monaco/editor-themes.ts`) takes Monaco's base colour, e.g. klipper-config's
  `type.identifier` section names and `keyword` option names
- `FileEditor.vue` picks the editor theme with `monacoTheme()` (`util/vscode-theme/editor.ts`): an
  imported VS Code theme is defined as `vscode-imported`, else `dark-converted` / `light-converted`
- CodeLens, document symbol and folding providers each run in their own Web Worker
- Tokenizer specs live in `src/monaco/language/__tests__/` and use `tokenize-helper.ts`
  (`registerLanguage`, `tokenizeLines`, `tokenBuilder`)
